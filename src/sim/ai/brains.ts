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
  isMiniBoss: boolean;
  elite: boolean;
  /** True for Boss-summoned minions (drop zero loot to prevent farming exploits!) */
  isSummoned: boolean;
  roomId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  kbX: number;
  kbY: number;
  shock?: { x: number; y: number; progress: number };
  radius: number;
  scale: number;
  color: number;
  hp: number;
  maxHp: number;
  /** Boss Arcane Ward (stagger bar) */
  ward: number;
  wardMax: number;
  staggerTimer: number;
  speed: number;
  damage: number;
  skillDamage: number;
  xp: number;
  brain: EnemyBrainType;
  fireRate: number;
  projSpeed: number;
  aiTimer: number;
  aiState: string;
  aiSubTimer: number;
  summonTimer: number;
  aimAngle: number;
  phase: number;
  hitFlash: number;
  squash: number;
  orbHitCd: number;
  contactCd: number;
  animTimer: number;
  facingLeft: boolean;
  statuses: StatusContainer;
  lab?: {
    buff: number; drink: number; enraged: boolean; cycle: number; trail: number;
    small?: boolean; detonated?: boolean; targetX: number; targetY: number;
  };
  _queryStamp?: number;
}

export interface AIHost {
  readonly simTime: number;
  readonly rng: SeededRNG;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerRadius: number;
  getRoomById(id: number): DungeonRoom | undefined;
  countEnemiesByDefId(defId: string): number;
  spawnEnemyProj(x: number, y: number, angle: number, speed: number, damage: number, radius: number, color: number, source: string): void;
  spawnEnemyBombZone(x: number, y: number, radius: number, delaySec: number, damage: number, source: string): void;
  spawnBossTelegraphZone(
    x: number,
    y: number,
    radius: number,
    delaySec: number,
    style?: 'impact' | 'summon' | 'whirlwind' | 'aim_burst' | 'ink_wave',
    angle?: number
  ): void;
  spawnMinionNear(roomId: number, defId: string, anchorX: number, anchorY: number): void;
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

/**
 * Chapter 1 Old Library Enemy & Boss AI Brains:
 * - paper_imp: Melee swarm chaser (HP 60, ATK 20)
 * - ink_spitter: Ranged shooter behind bookshelves (HP 45, Ink Bolt 35 every 2.0s)
 * - bookshelf_guard: Elite bruiser (HP 300, Slam 50 with 0.95s red-circle telegraph)
 * - mini_boss_catalog: Floor 4 Mini-Boss (HP 1200, ATK 15, summons 3 imps/15s max 6, <=50% unlocks Paper Whirlwind dmg 12)
 * - boss_grimoire: Floor 8 Final Boss (HP 2500, 3 phases, ALL skills >= 0.8s windup + red-circle telegraph)
 */
export function stepEnemyBrain(e: EnemyEntity, dt: number, host: AIHost): void {
  if (e.staggerTimer > 0) return;

  const angToP = angleBetween(e.x, e.y, host.playerX, host.playerY);
  const distToP = dist(e.x, e.y, host.playerX, host.playerY);
  e.facingLeft = Math.cos(angToP) < 0;

  switch (e.brain) {
    case 'paper_imp': {
      e.x += Math.cos(angToP) * e.speed * dt;
      e.y += Math.sin(angToP) * e.speed * dt;
      break;
    }

    case 'ink_spitter': {
      // Maintains comfortable ranged position behind bookshelves and fires every 2.0s
      if (distToP > 340) {
        e.x += Math.cos(angToP) * e.speed * dt;
        e.y += Math.sin(angToP) * e.speed * dt;
      } else if (distToP < 150) {
        e.x -= Math.cos(angToP) * e.speed * 0.65 * dt;
        e.y -= Math.sin(angToP) * e.speed * 0.65 * dt;
      }
      e.aiTimer -= dt;
      if (e.aiTimer <= 0.35 && e.aiState !== 'aiming') {
        e.aiState = 'aiming';
        e.aimAngle = angToP;
      }
      if (e.aiTimer <= 1e-8) {
        e.aiState = 'idle';
        e.aiTimer += e.fireRate; // Exact 2-second firing cadence per directive
        host.spawnEnemyProj(e.x, e.y, e.aimAngle, e.projSpeed, e.damage, 7.5, e.color, '墨水喷吐者 · 墨弹');
      }
      break;
    }

    case 'bookshelf_guard': {
      if (e.aiState === 'slam_windup') {
        e.aiSubTimer -= dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'recover';
          e.aiSubTimer = 1.15;
          host.playSfx('explosion');
        }
        return;
      }
      if (e.aiState === 'recover') {
        e.aiSubTimer -= dt;
        if (e.aiSubTimer <= 0) {
          e.aiState = 'idle';
        }
        return;
      }
      // Approach player and wind up heavy red-circle ground slam (50 dmg)
      e.x += Math.cos(angToP) * e.speed * dt;
      e.y += Math.sin(angToP) * e.speed * dt;
      e.aiTimer -= dt;
      if (distToP < 126 && e.aiTimer <= 0) {
        e.aiState = 'slam_windup';
        e.aiSubTimer = 0.95;
        e.aiTimer = 2.1;
        const slamX = e.x + Math.cos(angToP) * Math.min(distToP, 54);
        const slamY = e.y + Math.sin(angToP) * Math.min(distToP, 54);
        host.spawnEnemyBombZone(slamX, slamY, 96, 0.95, e.skillDamage, '书架守卫 · 砸地');
      }
      break;
    }

    case 'mini_boss_catalog':
      stepMiniBossCatalog(e, dt, angToP, distToP, host);
      break;

    case 'boss_grimoire':
      stepBossGrimoire(e, dt, angToP, host);
      break;
  }
}

/**
 * Floor 4 Mini-Boss: 目录管理员 (HP 1200)
 * - Basic ATK: 15 (telegraphed catalog slam / contact)
 * - Every 15s: summons 3 paper_imp (max 6 alive paper_imp on field)
 * - <= 50% HP (phase >= 2): unlocks Paper Whirlwind circular barrage (dmg 12)
 */
function stepMiniBossCatalog(
  e: EnemyEntity,
  dt: number,
  angToP: number,
  distToP: number,
  host: AIHost
): void {
  // Independent 15-second summon timer
  e.summonTimer -= dt;
  if (e.summonTimer <= 1e-8) {
    e.summonTimer += 15.0;
    const aliveImps = host.countEnemiesByDefId('paper_imp');
    const toSpawn = Math.min(3, Math.max(0, 6 - aliveImps));
    if (toSpawn > 0) {
      host.spawnBossTelegraphZone(e.x, e.y, 92, 0.85, 'summon');
      for (let i = 0; i < toSpawn; i++) {
        host.spawnMinionNear(e.roomId, 'paper_imp', e.x, e.y);
      }
      host.playSfx('warp');
    }
  }

  if (e.aiState === 'catalog_ink_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      host.spawnEnemyProj(e.x, e.y, e.aimAngle, 300, e.damage, 8, 0x38bdf8, '目录管理员 · 墨弹');
      e.aiState = 'idle';
      e.aiTimer = 1.8;
    }
    return;
  }

  if (e.aiState === 'whirlwind_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      // Paper Whirlwind circular ring barrage (14 projectiles, dmg 12)
      const count = 14;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + host.simTime * 0.7;
        host.spawnEnemyProj(e.x, e.y, a, 265, e.skillDamage, 8, 0xf6dc8d, '目录管理员 · 纸页旋风');
      }
      host.playSfx('explosion');
      e.aiState = 'idle';
      e.aiTimer = 2.6;
    }
    return;
  }

  if (e.aiState === 'strike_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'idle';
      e.aiTimer = 1.75;
      host.playSfx('hit');
    }
    return;
  }

  // Chase player steadily
  e.x += Math.cos(angToP) * e.speed * dt;
  e.y += Math.sin(angToP) * e.speed * dt;
  e.aiTimer -= dt;

  if (e.aiTimer <= 0) {
    if (e.phase >= 2 && host.rng.chance(0.55)) {
      e.aiState = 'whirlwind_windup';
      e.aiSubTimer = 0.85;
      host.spawnBossTelegraphZone(e.x, e.y, 138, 0.85, 'whirlwind');
    } else if (distToP < 160) {
      e.aiState = 'strike_windup';
      e.aiSubTimer = 0.85;
      const hitX = e.x + Math.cos(angToP) * Math.min(distToP, 68);
      const hitY = e.y + Math.sin(angToP) * Math.min(distToP, 68);
      host.spawnEnemyBombZone(hitX, hitY, 84, 0.85, e.damage, '目录管理员 · 重击');
    } else {
      // Short ink burst to prevent endless safe kiting
      e.aiState = 'catalog_ink_windup';
      e.aiSubTimer = 0.85;
      e.aimAngle = angToP;
      host.spawnBossTelegraphZone(e.x, e.y, 84, 0.85, 'aim_burst', e.aimAngle);
    }
  }
}

/**
 * Floor 8 Final Boss: 未完结古籍魔导书 (HP 2500, 3 Phases)
 * - Phase 1 (>66.7%): Summon paper_imp + Ink Bolt 3-shot burst
 * - Phase 2 (33.3%~66.7%): Page-Blade red-circle drops + Summon ink_spitter + Ink 3-shot
 * - Phase 3 (<=33.3%): Berserk 2x attack speed + Full-screen Ink Wave with safe gaps + Page-Blade drops
 * - STRICT RULE: ALL skills feature >= 0.85s windup + visible red-circle ground telegraph!
 */
function stepBossGrimoire(e: EnemyEntity, dt: number, angToP: number, host: AIHost): void {
  const room = host.getRoomById(e.roomId);
  const cdMult = e.phase >= 3 ? 0.5 : 1.0; // Phase 3 berserk: 2x attack speed!

  // 1. Ink 3-shot burst (after >= 0.85s windup; locks aim 0.28s before firing so players can cleanly sidestep)
  if (e.aiState === 'ink_burst_windup') {
    if (e.aiSubTimer > 0.28) e.aimAngle = angToP;
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'ink_burst_1';
      e.aiSubTimer = 0.24;
      fireInkTriple(e, e.aimAngle, host);
    }
    return;
  }
  if (e.aiState === 'ink_burst_1') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      e.aiState = 'ink_burst_2';
      e.aiSubTimer = 0.24;
      fireInkTriple(e, angToP, host);
    }
    return;
  }
  if (e.aiState === 'ink_burst_2') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      fireInkTriple(e, angToP, host);
      e.aiState = 'idle';
      e.aiTimer = 2.0 * cdMult;
    }
    return;
  }

  // 2. Summon windup (>= 0.85s telegraph)
  if (e.aiState === 'summon_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      if (e.phase >= 2) {
        const aliveSpitters = host.countEnemiesByDefId('ink_spitter');
        const cnt = Math.min(2, Math.max(0, 3 - aliveSpitters));
        for (let i = 0; i < cnt; i++) {
          host.spawnMinionNear(e.roomId, 'ink_spitter', e.x, e.y);
        }
      } else {
        const aliveImps = host.countEnemiesByDefId('paper_imp');
        const cnt = Math.min(2, Math.max(0, 4 - aliveImps));
        for (let i = 0; i < cnt; i++) {
          host.spawnMinionNear(e.roomId, 'paper_imp', e.x, e.y);
        }
      }
      host.playSfx('warp');
      e.aiState = 'idle';
      e.aiTimer = 2.2 * cdMult;
    }
    return;
  }

  // 3. Phase 3 Full-Screen Ink Wave with guaranteed Safe Gaps (>= 1.05s telegraph!)
  if (e.aiState === 'ink_wave_windup') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      fireInkWaveWithSafeGap(e, e.aimAngle, host);
      e.aiState = 'ink_wave_second';
      e.aiSubTimer = 0.55;
    }
    return;
  }
  if (e.aiState === 'ink_wave_second') {
    e.aiSubTimer -= dt;
    if (e.aiSubTimer <= 0) {
      fireInkWaveWithSafeGap(e, e.aimAngle, host, true);
      e.aiState = 'idle';
      e.aiTimer = 1.9 * cdMult;
    }
    return;
  }

  // Gentle hover pursuit while idle
  e.x += Math.cos(angToP) * e.speed * 0.72 * dt;
  e.y += Math.sin(angToP) * e.speed * 0.72 * dt;
  e.aiTimer -= dt;

  if (e.aiTimer <= 0) {
    if (e.phase === 1) {
      const pick = host.rng.int(0, 2);
      if (pick === 0 && host.countEnemiesByDefId('paper_imp') < 4) {
        e.aiState = 'summon_windup';
        e.aiSubTimer = 0.9;
        host.spawnBossTelegraphZone(e.x, e.y, 108, 0.9, 'summon');
      } else {
        e.aiState = 'ink_burst_windup';
        e.aiSubTimer = 0.85;
        e.aimAngle = angToP;
        host.spawnBossTelegraphZone(e.x, e.y, 96, 0.85, 'aim_burst', e.aimAngle);
      }
    } else if (e.phase === 2) {
      const pick = host.rng.int(0, 2);
      if (pick === 0 && room) {
        // Page-blade red-circle drops (0.95s telegraph >= 0.8s!)
        spawnPageBladeDrops(e, room, 4, 0.95, host);
        e.aiTimer = 2.1 * cdMult;
      } else if (pick === 1 && host.countEnemiesByDefId('ink_spitter') < 3) {
        e.aiState = 'summon_windup';
        e.aiSubTimer = 0.9;
        host.spawnBossTelegraphZone(e.x, e.y, 112, 0.9, 'summon');
      } else {
        e.aiState = 'ink_burst_windup';
        e.aiSubTimer = 0.85;
        e.aimAngle = angToP;
        host.spawnBossTelegraphZone(e.x, e.y, 96, 0.85, 'aim_burst', e.aimAngle);
      }
    } else {
      // Phase 3 Berserk (2x attack speed): Full-Screen Ink Wave w/ Safe Gap + Rapid Page Blades + Ink Triple
      const pick = host.rng.int(0, 2);
      if (pick === 0) {
        e.aiState = 'ink_wave_windup';
        e.aimAngle = angToP; // Safe gap opens near player's flanking angle!
        e.aiSubTimer = 1.05;
        host.spawnBossTelegraphZone(e.x, e.y, 155, 1.05, 'ink_wave', e.aimAngle);
      } else if (pick === 1 && room) {
        spawnPageBladeDrops(e, room, 5, 0.85, host);
        e.aiTimer = 1.75 * cdMult;
      } else {
        e.aiState = 'ink_burst_windup';
        e.aiSubTimer = 0.85;
        e.aimAngle = angToP;
        host.spawnBossTelegraphZone(e.x, e.y, 96, 0.85, 'aim_burst', e.aimAngle);
      }
    }
  }
}

function fireInkTriple(e: EnemyEntity, baseAng: number, host: AIHost): void {
  for (let k = -1; k <= 1; k++) {
    host.spawnEnemyProj(e.x, e.y, baseAng + k * 0.2, 310, e.damage, 8.5, 0x6366f1, '古籍魔导书 · 墨弹三连');
  }
  host.playSfx('shoot');
}

function spawnPageBladeDrops(
  e: EnemyEntity,
  room: DungeonRoom,
  count: number,
  delaySec: number,
  host: AIHost
): void {
  for (let i = 0; i < count; i++) {
    const mx =
      i === 0
        ? clamp(host.playerX, room.x0 + 60, room.x1 - 60)
        : clamp(host.playerX + host.rng.range(-190, 190), room.x0 + 60, room.x1 - 60);
    const my =
      i === 0
        ? clamp(host.playerY, room.y0 + 60, room.y1 - 60)
        : clamp(host.playerY + host.rng.range(-165, 165), room.y0 + 60, room.y1 - 60);
    host.spawnEnemyBombZone(mx, my, 74, delaySec + i * 0.12, e.skillDamage, '古籍魔导书 · 书页刀刃');
  }
  host.playSfx('warp');
}

/**
 * Full-screen dense ink wave radiating 360° while leaving TWO wide, fair safe gaps (±22°)
 * on opposite axes so players can read and step/dash safely through!
 */
export const INK_GAP_HALF_ANGLE = 0.36;
export const inkGapDirection = (anchor: number, second: boolean) => anchor + 0.45 + (second ? 0.35 : 0);

function fireInkWaveWithSafeGap(e: EnemyEntity, gapAnchorAngle: number, host: AIHost, second = false): void {
  const totalSlots = 28;
  const gap1 = inkGapDirection(gapAnchorAngle, second);
  const gap2 = gap1 + Math.PI;

  for (let i = 0; i < totalSlots; i++) {
    const ang = (i / totalSlots) * Math.PI * 2;
    const d1 = Math.abs(Math.atan2(Math.sin(ang - gap1), Math.cos(ang - gap1)));
    const d2 = Math.abs(Math.atan2(Math.sin(ang - gap2), Math.cos(ang - gap2)));
    if (d1 < INK_GAP_HALF_ANGLE || d2 < INK_GAP_HALF_ANGLE) continue;
    host.spawnEnemyProj(e.x, e.y, ang, 255, e.skillDamage, 9.5, 0x4f46e5, '古籍魔导书 · 全屏墨浪');
  }
  host.playSfx('explosion');
}
