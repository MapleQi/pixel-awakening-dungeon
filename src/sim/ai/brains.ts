import { EnemyBrainType } from '../../content/enemies';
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
  prevX: number;
  prevY: number;
  kbX: number;
  kbY: number;
  radius: number;
  scale: number;
  color: number;
  hp: number;
  maxHp: number;
  /** Boss Arcane Ward (stagger shield). Breaking it triggers 3.5s staggered vulnerability (+45% dmg)! */
  ward: number;
  wardMax: number;
  staggerTimer: number;
  speed: number;
  damage: number;
  xp: number;
  credits: number;
  brain: EnemyBrainType;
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
  if (e.staggerTimer > 0) {
    // Staggered Boss/enemy cannot act while broken!
    return;
  }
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
      if (distToP > 290) {
        e.x += Math.cos(angToP) * e.speed * dt;
        e.y += Math.sin(angToP) * e.speed * dt;
      } else if (distToP < 175) {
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
        e.aiTimer = e.fireRate + host.rng.range(0, 0.45);
        host.spawnEnemyProj(e.x, e.y, e.aimAngle, e.projSpeed, e.damage, 7.5, e.color);
      }
      break;
    }

    case 'mage': {
      const moveDir = distToP > 300 ? angToP : angToP + Math.PI / 2;
      e.x += Math.cos(moveDir) * e.speed * dt;
      e.y += Math.sin(moveDir) * e.speed * dt;
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) {
        e.aiTimer = e.fireRate + host.rng.range(0, 0.45);
        for (let k = -1; k <= 1; k++) {
          host.spawnEnemyProj(e.x, e.y, angToP + k * 0.24, e.projSpeed, e.damage, 7.5, e.color);
        }
      }
      break;
    }

    case 'charger': {
      if (e.aiState === 'charging') {
        e.aiSubTimer -= dt;
        e.x += Math.cos(e.aimAngle) * 470 * dt;
        e.y += Math.sin(e.aimAngle) * 470 * dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'idle';
          e.aiTimer = 2.0;
        }
      } else if (e.aiState === 'telegraph') {
        e.aiSubTimer -= dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'charging';
          e.aiSubTimer = 0.5;
        }
      } else {
        e.x += Math.cos(angToP) * e.speed * dt;
        e.y += Math.sin(angToP) * e.speed * dt;
        e.aiTimer -= dt;
        if (e.aiTimer <= 0 && distToP < 400) {
          e.aiState = 'telegraph';
          e.aimAngle = angToP;
          e.aiSubTimer = 0.62;
        }
      }
      break;
    }

    case 'boss_grimoire':
      stepBossGrimoire(e, dt, angToP, host);
      break;
    case 'boss_reactor':
      stepBossReactor(e, dt, angToP, host);
      break;
    case 'boss_coach':
      stepBossCoach(e, dt, angToP, host);
      break;
    case 'boss_clock':
      stepBossClock(e, dt, angToP, host);
      break;
  }
}

function stepBossGrimoire(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const enraged = e.phase >= 2;
  if (e.aiState === 'laser_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'laser_sweep';
      e.aiSubTimer = enraged ? 1.85 : 1.5;
      host.playSfx('ult');
    }
    return;
  }
  if (e.aiState === 'laser_sweep') {
    e.aiSubTimer -= dt;
    e.aimAngle += (enraged ? 0.95 : 0.78) * dt;
    const ex = e.x + Math.cos(e.aimAngle) * 860;
    const ey = e.y + Math.sin(e.aimAngle) * 860;
    host.spawnEnemyBeam(e.x, e.y, ex, ey, 22, 0x38bdf8, e.damage * 1.1);
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = 1.65;
    }
    return;
  }

  e.x += Math.cos(angToP) * e.speed * 0.75 * dt;
  e.y += Math.sin(angToP) * e.speed * 0.75 * dt;
  e.aiTimer -= dt;
  if (e.aiTimer <= 0) {
    const atk = host.rng.int(0, 2);
    if (atk === 0) {
      const cnt = enraged ? 7 : 5;
      for (let i = 0; i < cnt; i++) {
        const off = (i - (cnt - 1) / 2) * 0.2;
        host.spawnEnemyProj(e.x, e.y, angToP + off, 330, e.damage, 8.5, 0x38bdf8);
      }
      e.aiTimer = enraged ? 1.35 : 1.75;
    } else if (atk === 1) {
      e.aiState = 'laser_windup';
      e.aimAngle = angToP - 0.7;
      e.aiSubTimer = 0.78;
    } else {
      if (host.getRoomEnemyCount(e.roomId) < 7) {
        host.spawnMinionInRoom(e.roomId, 'origami');
        host.spawnMinionInRoom(e.roomId, 'origami');
      }
      for (let i = 0; i < 10; i++) {
        host.spawnEnemyProj(e.x, e.y, (i / 10) * Math.PI * 2 + host.simTime, 270, e.damage, 8, 0xfde047);
      }
      e.aiTimer = 1.9;
    }
  }
}

function stepBossReactor(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const enraged = e.phase >= 2;
  const room = host.getRoomById(e.roomId);
  if (e.aiState === 'charging') {
    e.aiSubTimer -= dt;
    e.x += Math.cos(e.aimAngle) * 430 * dt;
    e.y += Math.sin(e.aimAngle) * 430 * dt;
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
      e.aiSubTimer = 0.58;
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
      const count = enraged ? 16 : 12;
      for (let i = 0; i < count; i++) {
        host.spawnEnemyProj(e.x, e.y, (i / count) * Math.PI * 2 + host.simTime, 300, e.damage, 9, 0x34d399);
      }
      host.playSfx('explosion');
      e.aiTimer = enraged ? 1.35 : 1.7;
    } else if (atk === 1 && room) {
      const bombs = enraged ? 5 : 3;
      for (let i = 0; i < bombs; i++) {
        const mx = i === 0 ? host.playerX : clamp(host.playerX + host.rng.range(-190, 190), room.x0 + 60, room.x1 - 60);
        const my = i === 0 ? host.playerY : clamp(host.playerY + host.rng.range(-160, 160), room.y0 + 60, room.y1 - 60);
        host.spawnEnemyBombZone(mx, my, 78, 1.0 + i * 0.14, e.damage * 1.25);
      }
      e.aiTimer = 1.85;
    } else {
      e.aiState = 'telegraph';
      e.aimAngle = angToP;
      e.aiSubTimer = 0.65;
    }
  }
}

function stepBossCoach(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const enraged = e.phase >= 2;
  const room = host.getRoomById(e.roomId);
  if (e.aiState === 'charging') {
    e.aiSubTimer -= dt;
    e.x += Math.cos(e.aimAngle) * (enraged ? 560 : 480) * dt;
    e.y += Math.sin(e.aimAngle) * (enraged ? 560 : 480) * dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      for (let i = 0; i < 8; i++) {
        host.spawnEnemyProj(e.x, e.y, (i / 8) * Math.PI * 2, 330, e.damage, 9, 0xf97316);
      }
      e.aiTimer = enraged ? 1.15 : 1.5;
    }
    return;
  }
  if (e.aiState === 'telegraph') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'charging';
      e.aiSubTimer = 0.52;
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
      e.aiState = 'telegraph';
      e.aimAngle = angToP;
      e.aiSubTimer = 0.56;
    } else if (atk === 1) {
      const cnt = enraged ? 9 : 7;
      for (let i = 0; i < cnt; i++) {
        const off = (i - (cnt - 1) / 2) * 0.16;
        host.spawnEnemyProj(e.x, e.y, angToP + off, 385, e.damage, 9.5, 0xfacc15);
      }
      host.playSfx('explosion');
      e.aiTimer = enraged ? 1.25 : 1.65;
    } else if (room) {
      for (let i = 0; i < (enraged ? 5 : 3); i++) {
        const mx = clamp(host.playerX + host.rng.range(-170, 170), room.x0 + 60, room.x1 - 60);
        const my = clamp(host.playerY + host.rng.range(-150, 150), room.y0 + 60, room.y1 - 60);
        host.spawnEnemyBombZone(mx, my, 82, 0.95 + i * 0.12, e.damage * 1.2);
      }
      e.aiTimer = 1.75;
    }
  }
}

function stepBossClock(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const enraged = e.phase >= 2;
  const room = host.getRoomById(e.roomId);

  if (e.aiState === 'clock_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'clock_sweep';
      e.aiSubTimer = enraged ? 2.1 : 1.7;
      host.playSfx('ult');
    }
    return;
  }
  if (e.aiState === 'clock_sweep') {
    e.aiSubTimer -= dt;
    e.aimAngle += (enraged ? 1.05 : 0.82) * dt;
    const hands = enraged
      ? [e.aimAngle, e.aimAngle + (Math.PI * 2) / 3, e.aimAngle + (Math.PI * 4) / 3]
      : [e.aimAngle, e.aimAngle + Math.PI];
    for (const a of hands) {
      host.spawnEnemyBeam(e.x, e.y, e.x + Math.cos(a) * 960, e.y + Math.sin(a) * 960, 25, 0xfde047, e.damage * 1.15);
    }
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = enraged ? 1.25 : 1.6;
    }
    return;
  }

  e.x += Math.cos(angToP) * e.speed * dt;
  e.y += Math.sin(angToP) * e.speed * dt;
  e.aiTimer -= dt;
  if (e.aiTimer <= 0) {
    const atk = host.rng.int(0, 2);
    if (atk === 0) {
      const rays = enraged ? 18 : 14;
      for (let i = 0; i < rays; i++) {
        host.spawnEnemyProj(e.x, e.y, (i / rays) * Math.PI * 2 + host.simTime * 1.4, 340, e.damage, 9, 0xfde047);
      }
      e.aiTimer = enraged ? 1.3 : 1.65;
    } else if (atk === 1 && room) {
      const cnt = enraged ? 6 : 4;
      for (let i = 0; i < cnt; i++) {
        const mx = i === 0 ? host.playerX : host.rng.range(room.x0 + 70, room.x1 - 70);
        const my = i === 0 ? host.playerY : host.rng.range(room.y0 + 70, room.y1 - 70);
        host.spawnEnemyBombZone(mx, my, 84, 1.05 + i * 0.12, e.damage * 1.25);
      }
      e.aiTimer = 1.75;
    } else {
      e.aiState = 'clock_windup';
      e.aimAngle = angToP - 0.7;
      e.aiSubTimer = 0.75;
    }
  }
}
