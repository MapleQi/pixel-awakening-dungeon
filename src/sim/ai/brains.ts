import { EnemyBrainId } from '../../content/enemies';
import { SeededRNG } from '../core/rng';
import { StatusContainer } from '../stats/statusSystem';
import { DungeonRoom } from '../world/dungeonGen';

export interface EnemyEntity {
  id: number;
  defId: string;
  name: string;
  spriteKey: string;
  isBoss: boolean;
  elite: boolean;
  roomId: number;
  x: number;
  y: number;
  kbX: number;
  kbY: number;
  radius: number;
  scale: number;
  color: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  brain: EnemyBrainId;
  fireRate: number;
  projSpeed: number;
  aiTimer: number;
  aiState: string;
  aiSubTimer: number;
  aimAngle: number;
  phase: number;
  hitFlash: number;
  squash: number;
  orbHitCd: number;
  contactCd: number;
  animTimer: number;
  facingLeft: boolean;
  statuses: StatusContainer;
  _queryStamp?: number;
}

export interface AIHost {
  readonly simTime: number;
  readonly rng: SeededRNG;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerRadius: number;
  getRoomById(id: number): DungeonRoom | undefined;
  getRoomEnemyCount(roomId: number): number;
  spawnEnemyProj(x: number, y: number, angle: number, speed: number, damage: number, radius: number, color: number): void;
  spawnEnemyBombZone(x: number, y: number, radius: number, delaySec: number, damage: number): void;
  spawnEnemyBeam(x1: number, y1: number, x2: number, y2: number, width: number, color: number, damage: number): void;
  spawnMinionInRoom(roomId: number, defId: string): void;
  killBomber(e: EnemyEntity): void;
  playSfx(name: string): void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.atan2(by - ay, bx - ax);
}

export function stepEnemyBrain(e: EnemyEntity, dt: number, host: AIHost): void {
  const angToP = angleBetween(e.x, e.y, host.playerX, host.playerY);
  const distToP = dist(e.x, e.y, host.playerX, host.playerY);
  e.facingLeft = Math.cos(angToP) < 0;

  switch (e.brain) {
    case 'chaser':
    case 'bomber': {
      e.x += Math.cos(angToP) * e.speed * dt;
      e.y += Math.sin(angToP) * e.speed * dt;
      if (e.brain === 'bomber' && distToP < 56) {
        host.killBomber(e);
      }
      break;
    }

    case 'archer': {
      if (distToP > 300) {
        e.x += Math.cos(angToP) * e.speed * dt;
        e.y += Math.sin(angToP) * e.speed * dt;
      } else if (distToP < 180) {
        e.x -= Math.cos(angToP) * e.speed * 0.7 * dt;
        e.y -= Math.sin(angToP) * e.speed * 0.7 * dt;
      }
      e.aiTimer -= dt;
      if (e.aiTimer <= 0.45 && e.aiState !== 'aiming') {
        e.aiState = 'aiming';
        e.aimAngle = angToP;
      }
      if (e.aiTimer <= 0) {
        e.aiState = 'idle';
        e.aiTimer = e.fireRate + host.rng.range(0, 0.5);
        host.spawnEnemyProj(e.x, e.y, e.aimAngle, e.projSpeed, e.damage, 7, 0xff6b4a);
      }
      break;
    }

    case 'mage': {
      const moveDir = distToP > 310 ? angToP : angToP + Math.PI / 2;
      e.x += Math.cos(moveDir) * e.speed * dt;
      e.y += Math.sin(moveDir) * e.speed * dt;
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) {
        e.aiTimer = e.fireRate + host.rng.range(0, 0.5);
        for (let k = -1; k <= 1; k++) {
          host.spawnEnemyProj(e.x, e.y, angToP + k * 0.24, e.projSpeed, e.damage, 7.5, 0xd966ff);
        }
      }
      break;
    }

    case 'charger': {
      if (e.aiState === 'charging') {
        e.aiSubTimer -= dt;
        e.x += Math.cos(e.aimAngle) * 490 * dt;
        e.y += Math.sin(e.aimAngle) * 490 * dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'idle';
          e.aiTimer = 2.0;
        }
      } else if (e.aiState === 'telegraph') {
        e.aiSubTimer -= dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'charging';
          e.aiSubTimer = 0.52;
        }
      } else {
        e.x += Math.cos(angToP) * e.speed * dt;
        e.y += Math.sin(angToP) * e.speed * dt;
        e.aiTimer -= dt;
        if (e.aiTimer <= 0 && distToP < 420) {
          e.aiState = 'telegraph';
          e.aimAngle = angToP;
          e.aiSubTimer = 0.6;
        }
      }
      break;
    }

    case 'boss_cannon':
      stepBossCannon(e, dt, angToP, host);
      break;

    case 'boss_necro':
      stepBossNecro(e, dt, angToP, host);
      break;

    case 'boss_dragon':
      stepBossDragon(e, dt, angToP, host);
      break;
  }
}

function stepBossCannon(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const room = host.getRoomById(e.roomId);
  if (e.aiState === 'charging') {
    e.aiSubTimer -= dt;
    e.x += Math.cos(e.aimAngle) * 440 * dt;
    e.y += Math.sin(e.aimAngle) * 440 * dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = 1.5;
    }
    return;
  }
  if (e.aiState === 'telegraph') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'charging';
      e.aiSubTimer = 0.6;
      host.playSfx('explosion');
    }
    return;
  }

  e.x += Math.cos(angToP) * e.speed * dt;
  e.y += Math.sin(angToP) * e.speed * dt;
  e.aiTimer -= dt;
  if (e.aiTimer <= 0) {
    const atk = host.rng.int(0, 2);
    if (atk === 0) {
      for (let i = -3; i <= 3; i++) {
        host.spawnEnemyProj(e.x, e.y, angToP + i * 0.19, 345, e.damage, 9, 0xff9d2e);
      }
      host.playSfx('explosion');
      e.aiTimer = 1.65;
    } else if (atk === 1 && room) {
      for (let i = 0; i < 3; i++) {
        const mx = clamp(host.playerX + host.rng.range(-180, 180), room.x0 + 60, room.x1 - 60);
        const my = clamp(host.playerY + host.rng.range(-160, 160), room.y0 + 60, room.y1 - 60);
        host.spawnEnemyBombZone(mx, my, 76, 1.0 + i * 0.14, e.damage * 1.2);
      }
      e.aiTimer = 1.95;
    } else {
      e.aiState = 'telegraph';
      e.aimAngle = angToP;
      e.aiSubTimer = 0.65;
    }
  }
}

function stepBossNecro(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  if (e.aiState === 'laser_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'laser_sweep';
      e.aiSubTimer = 1.9;
      host.playSfx('ult');
    }
    return;
  }
  if (e.aiState === 'laser_sweep') {
    e.aiSubTimer -= dt;
    e.aimAngle += 0.92 * dt;
    const ex = e.x + Math.cos(e.aimAngle) * 900;
    const ey = e.y + Math.sin(e.aimAngle) * 900;
    host.spawnEnemyBeam(e.x, e.y, ex, ey, 24, 0xb84dff, e.damage);
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = 1.6;
    }
    return;
  }

  e.x += Math.cos(angToP) * e.speed * 0.7 * dt;
  e.y += Math.sin(angToP) * e.speed * 0.7 * dt;
  e.aiTimer -= dt;
  if (e.aiTimer <= 0) {
    const atk = host.rng.int(0, 2);
    if (atk === 0) {
      for (let i = 0; i < 14; i++) {
        host.spawnEnemyProj(e.x, e.y, (i / 14) * Math.PI * 2 + host.simTime, 285, e.damage, 8.5, 0xc77dff);
      }
      e.aiTimer = 1.65;
    } else if (atk === 1) {
      e.aiState = 'laser_windup';
      e.aimAngle = angToP - 0.75;
      e.aiSubTimer = 0.75;
    } else {
      if (host.getRoomEnemyCount(e.roomId) < 9) {
        for (let i = 0; i < 3; i++) host.spawnMinionInRoom(e.roomId, 'skeleton');
      }
      for (let i = -2; i <= 2; i++) {
        host.spawnEnemyProj(e.x, e.y, angToP + i * 0.2, 340, e.damage, 8.5, 0x48f5ff);
      }
      e.aiTimer = 1.95;
    }
  }
}

function stepBossDragon(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const enraged = e.phase >= 2;
  const room = host.getRoomById(e.roomId);

  if (e.aiState === 'breath_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'breath_sweep';
      e.aiSubTimer = enraged ? 2.0 : 1.6;
      host.playSfx('ult');
    }
    return;
  }
  if (e.aiState === 'breath_sweep') {
    e.aiSubTimer -= dt;
    e.aimAngle += (enraged ? 1.05 : 0.82) * dt;
    const angles = enraged ? [e.aimAngle, e.aimAngle + Math.PI * 0.55] : [e.aimAngle];
    for (const a of angles) {
      host.spawnEnemyBeam(e.x, e.y, e.x + Math.cos(a) * 980, e.y + Math.sin(a) * 980, 28, 0xff4229, e.damage * 1.15);
    }
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = enraged ? 1.3 : 1.65;
    }
    return;
  }

  e.x += Math.cos(angToP) * e.speed * dt;
  e.y += Math.sin(angToP) * e.speed * dt;
  e.aiTimer -= dt;
  if (e.aiTimer <= 0) {
    const atk = host.rng.int(0, 2);
    if (atk === 0) {
      const count = enraged ? 9 : 7;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 0.17;
        host.spawnEnemyProj(e.x, e.y, angToP + off, enraged ? 390 : 345, e.damage, 10, 0xff5722);
      }
      host.playSfx('explosion');
      e.aiTimer = enraged ? 1.3 : 1.7;
    } else if (atk === 1 && room) {
      const meteors = enraged ? 6 : 4;
      for (let i = 0; i < meteors; i++) {
        const mx = i === 0 ? host.playerX : host.rng.range(room.x0 + 70, room.x1 - 70);
        const my = i === 0 ? host.playerY : host.rng.range(room.y0 + 70, room.y1 - 70);
        host.spawnEnemyBombZone(mx, my, 82, 1.05 + i * 0.12, e.damage * 1.2);
      }
      e.aiTimer = enraged ? 1.65 : 2.0;
    } else {
      e.aiState = 'breath_windup';
      e.aimAngle = angToP - 0.82;
      e.aiSubTimer = 0.72;
    }
  }
}
