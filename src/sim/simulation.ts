import { BIOMES, BiomeDef } from '../content/biomes';
import {
  AWAKENINGS,
  AwakeningDef,
  CardDef,
  CardHost,
  getActiveAwakenings,
  rollDraftCards,
  rollStarterCards,
} from '../content/cards';
import { ENEMIES } from '../content/enemies';
import { BASE_HERO, SHRINE_OPTIONS } from '../content/hero';
import { AIHost, EnemyEntity, stepEnemyBrain } from './ai/brains';
import { ObjectPool, Poolable } from './core/pool';
import { SeededRNG } from './core/rng';
import { SpatialHash } from './core/spatialHash';
import {
  childEffectContext,
  createEffectContext,
  DraftMode,
  EffectContext,
  InputState,
  PickupKind,
  ProjectileShape,
  ShrineOption,
  SimPresentationEvent,
  SimState,
} from './core/types';
import { TriggerBus } from './rules/triggerBus';
import { StatPipeline } from './stats/statPipeline';
import { StatusContainer } from './stats/statusSystem';
import {
  DungeonRoom,
  findRoomContaining,
  GeneratedFloor,
  generateDungeonFloor,
  setRoomGatesLocked,
} from './world/dungeonGen';

export interface PlayerProjectile extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  shape: ProjectileShape;
  damage: number;
  color: number;
  life: number;
  pierce: number;
  ricochet: number;
  explosive: number;
  ctx: EffectContext;
  hitIds: Set<number>;
  trail: Array<{ x: number; y: number }>;
}

export interface EnemyProjectile extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: number;
  life: number;
}

export interface ZoneEntity {
  kind: 'vortex' | 'enemy_bomb';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tick: number;
  damage: number;
  ctx?: EffectContext;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  tier: 'cyan' | 'gold';
  life: number;
}

export interface CrateEntity {
  id: number;
  roomId: number;
  x: number;
  y: number;
  hp: number;
  radius: number;
  hitFlash: number;
}

export interface ChestEntity {
  id: number;
  roomId: number;
  x: number;
  y: number;
  opened: boolean;
  bob: number;
}

export interface ShrineEntity {
  roomId: number;
  x: number;
  y: number;
  used: boolean;
}

export interface PortalEntity {
  roomId: number;
  x: number;
  y: number;
  active: boolean;
}

export interface SpawnPortal {
  roomId: number;
  defId: string;
  x: number;
  y: number;
  elite: boolean;
  timer: number;
  maxTimer: number;
  isBoss: boolean;
  color: number;
}

export interface OrbPosition {
  x: number;
  y: number;
  angle: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  facingLeft: boolean;
  animTimer: number;
  recoil: number;
  muzzleFlash: number;

  hp: number;
  shield: number;
  invulnTimer: number;
  hurtFlash: number;
  attackCd: number;
  attackCount: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;

  rollBurstTimer: number;
  rollBurstShots: number;
  rollBurstDuration: number;
  gatlingEnabled: boolean;
  gatlingHeat: number;
  overhealShield: boolean;
  lowHpRage: boolean;
  hasClone: boolean;
  cloneX: number;
  cloneY: number;

  bonusProjectiles: number;
  ricochet: number;
  orbBaseCount: number;
  orbDouble: boolean;
  orbSpeedMult: number;
  orbCrit: boolean;
  orbAngle: number;
  orbPositions: OrbPosition[];
  drainAuraRadius: number;

  cards: CardDef[];
  cardStacks: Map<string, number>;
  awakenings: Set<string>;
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

function pointToSegDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * 100% Headless Pure-TypeScript Game Simulation.
 * Zero DOM / Pixi / Audio imports — runnable in Vitest at 10,000+ ticks/sec!
 */
export class GameSimulation {
  state: SimState = 'title';
  seed = 1337;
  rng = new SeededRNG(1337);
  simTime = 0;
  runTime = 0;

  floorIndex = 1;
  endless = false;
  floor!: GeneratedFloor;
  biome!: BiomeDef;
  activeRoomId = 0;

  stats!: StatPipeline;
  bus = new TriggerBus();
  player!: PlayerState;

  enemies: EnemyEntity[] = [];
  readonly enemySpatial = new SpatialHash<EnemyEntity>(96);
  private readonly queryScratch: EnemyEntity[] = [];

  readonly playerProjectiles: ObjectPool<PlayerProjectile>;
  readonly enemyProjectiles: ObjectPool<EnemyProjectile>;

  zones: ZoneEntity[] = [];
  pickups: PickupEntity[] = [];
  crates: CrateEntity[] = [];
  chests: ChestEntity[] = [];
  shrine: ShrineEntity | null = null;
  portal: PortalEntity | null = null;
  spawnPortals: SpawnPortal[] = [];

  level = 1;
  xp = 0;
  xpToNext = 125;
  totalKills = 0;
  totalDamage = 0;
  magnetBurstTimer = 0;
  nearInteractable: 'shrine' | 'portal' | null = null;

  draftMode: DraftMode = 'starter';
  draftRerollsLeft = 1;
  currentDraftChoices: CardDef[] = [];
  pendingDraftQueue: Array<{ mode: DraftMode; guaranteedHighTier: boolean }> = [];
  shrineOptions: ShrineOption[] = SHRINE_OPTIONS;

  private nextEntityId = 1;
  private events: SimPresentationEvent[] = [];
  private readonly cardHost: CardHost;
  private readonly aiHost: AIHost;

  constructor() {
    this.playerProjectiles = new ObjectPool<PlayerProjectile>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 6,
        shape: 'bullet',
        damage: 10,
        color: 0x5ceeff,
        life: 0,
        pierce: 0,
        ricochet: 0,
        explosive: 0,
        ctx: createEffectContext('pool', ['primary']),
        hitIds: new Set<number>(),
        trail: [],
      }),
      128,
      1024
    );

    this.enemyProjectiles = new ObjectPool<EnemyProjectile>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 7,
        damage: 10,
        color: 0xff6b4a,
        life: 0,
      }),
      128,
      1024
    );

    this.cardHost = this.buildCardHost();
    this.aiHost = this.buildAIHost();
    // Pre-generate Floor 1 preview for title background
    this.floor = generateDungeonFloor(1, this.seed);
    this.biome = BIOMES[this.floor.biome];
  }

  private emit(ev: SimPresentationEvent): void {
    this.events.push(ev);
  }

  drainEvents(): SimPresentationEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  // ==================== RUN & FLOOR LIFECYCLE ====================
  startRun(seed?: number): void {
    this.seed = (seed ?? Math.floor(Date.now() % 1000000007)) >>> 0;
    this.rng = new SeededRNG(this.seed);
    this.simTime = 0;
    this.runTime = 0;
    this.floorIndex = 1;
    this.endless = false;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 125;
    this.totalKills = 0;
    this.totalDamage = 0;
    this.magnetBurstTimer = 0;
    this.pendingDraftQueue = [];
    this.bus.clear();

    this.stats = new StatPipeline(BASE_HERO.baseStats);
    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 16,
      aimAngle: 0,
      facingLeft: false,
      animTimer: 0,
      recoil: 0,
      muzzleFlash: 0,
      hp: this.stats.get('maxHp'),
      shield: 0,
      invulnTimer: 0.6,
      hurtFlash: 0,
      attackCd: 0,
      attackCount: 0,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      rollBurstTimer: 0,
      rollBurstShots: 0,
      rollBurstDuration: 0,
      gatlingEnabled: false,
      gatlingHeat: 0,
      overhealShield: false,
      lowHpRage: false,
      hasClone: false,
      cloneX: 0,
      cloneY: 0,
      bonusProjectiles: 0,
      ricochet: 0,
      orbBaseCount: 0,
      orbDouble: false,
      orbSpeedMult: 1,
      orbCrit: false,
      orbAngle: 0,
      orbPositions: [],
      drainAuraRadius: 0,
      cards: [],
      cardStacks: new Map(),
      awakenings: new Set(),
    };

    this.loadFloor(1);
    this.openDraft('starter', true);
    this.emit({ type: 'bgm', mode: 'battle' });
    this.emit({ type: 'sfx', name: 'card' });
  }

  loadFloor(floorNum: number): void {
    this.floorIndex = floorNum;
    this.floor = generateDungeonFloor(floorNum, this.seed);
    this.biome = BIOMES[this.floor.biome];
    this.activeRoomId = this.floor.startRoomId;

    this.enemies = [];
    this.playerProjectiles.clear();
    this.enemyProjectiles.clear();
    this.zones = [];
    this.pickups = [];
    this.crates = [];
    this.chests = [];
    this.shrine = null;
    this.portal = null;
    this.spawnPortals = [];
    this.nearInteractable = null;

    const startRoom = this.floor.rooms[this.floor.startRoomId];
    this.player.x = startRoom.cx;
    this.player.y = startRoom.cy;
    this.player.cloneX = startRoom.cx - 56;
    this.player.cloneY = startRoom.cy + 14;
    this.player.dashTimer = 0;
    this.player.invulnTimer = 0.8;

    // Discover neighbors adjacent to start so minimap shows exits immediately!
    startRoom.discovered = true;
    for (const nbId of startRoom.neighbors) {
      this.floor.rooms[nbId].discovered = true;
    }

    // Populate Crates, Treasure Room Chest, and Shrine Room Altar
    for (const cs of this.floor.crateSpawns) {
      this.crates.push({
        id: this.nextEntityId++,
        roomId: cs.roomId,
        x: cs.x,
        y: cs.y,
        hp: 30,
        radius: 18,
        hitFlash: 0,
      });
    }

    for (const r of this.floor.rooms) {
      if (r.type === 'treasure') {
        this.chests.push({ id: this.nextEntityId++, roomId: r.id, x: r.cx, y: r.cy, opened: false, bob: 0 });
      } else if (r.type === 'shrine') {
        this.shrine = { roomId: r.id, x: r.cx, y: r.cy, used: false };
      }
    }

    const label = floorNum > 3 ? `🔥 无尽深渊第 ${floorNum} 层 · ${this.biome.name.split('·')[1] ?? ''}` : this.biome.name;
    this.emit({ type: 'notice', text: label, kind: 'room' });
    this.emit({ type: 'bgm', mode: 'battle' });
  }

  // ==================== MAIN FIXED 60Hz TICK ====================
  step(dt: number, input: InputState): void {
    if (this.state !== 'playing') return;

    this.simTime += dt;
    this.runTime += dt;
    this.bus.resetTickBudget(this.simTime);

    if (this.magnetBurstTimer > 0) this.magnetBurstTimer -= dt;

    // Rebuild enemy spatial hash for O(1) collision & targeting
    this.rebuildEnemySpatial();

    this.updatePlayer(dt, input);
    this.updateRoomTriggers(input);
    this.updateSpawnPortals(dt);
    this.updateOrbs(dt);

    // Emit periodic OnTick hooks (drain aura, titan quake, sky thunder, shield regen)
    this.bus.emit('OnTick', {
      dt,
      simTime: this.simTime,
      ctx: createEffectContext('tick', ['proc'], 0.25, 0),
    });

    this.updateEnemies(dt);
    this.updatePlayerProjectiles(dt);
    this.updateEnemyProjectiles(dt);
    this.updateZones(dt);
    this.updatePickupsAndProps(dt);
    this.checkActiveRoomClear();
  }

  private rebuildEnemySpatial(): void {
    this.enemySpatial.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].hp > 0) this.enemySpatial.insert(this.enemies[i]);
    }
  }

  // ==================== PLAYER & CONTROLS ====================
  getEffectiveDamage(): number {
    let dmg = this.stats.get('damage');
    if (this.player.lowHpRage) {
      const missing = clamp(1 - this.player.hp / this.stats.get('maxHp'), 0, 1);
      dmg *= 1 + missing * 1.4;
    }
    return dmg;
  }

  getEffectiveAttackSpeed(): number {
    let mult = this.stats.get('attackSpeed');
    if (this.player.rollBurstTimer > 0) mult += 0.35;
    if (this.player.lowHpRage) {
      const missing = clamp(1 - this.player.hp / this.stats.get('maxHp'), 0, 1);
      mult += missing * 2.0;
    }
    if (this.player.gatlingEnabled) {
      mult += this.player.gatlingHeat * 2.1;
    }
    return mult;
  }

  getEffectiveOrbCount(): number {
    let count = this.player.orbBaseCount;
    if (this.player.orbDouble) count *= 2;
    return Math.min(10, count);
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    p.aimAngle = angleBetween(p.x, p.y, input.aimWorldX, input.aimWorldY);
    p.facingLeft = Math.cos(p.aimAngle) < 0;

    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.rollBurstTimer > 0) p.rollBurstTimer -= dt;
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 7);
    if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);

    const firing = input.fireHeld || input.autoFire;
    if (p.gatlingEnabled) {
      if (firing) p.gatlingHeat = Math.min(1, p.gatlingHeat + dt * 0.55);
      else p.gatlingHeat = Math.max(0, p.gatlingHeat - dt * 0.55);
    }

    // Cheng Yaojin low-HP green regen!
    const maxHp = this.stats.get('maxHp');
    if (p.lowHpRage && p.hp < maxHp * 0.55) {
      this.healPlayer((maxHp - p.hp) * 0.11 * dt, false);
    }

    // Movement
    let ix = input.moveX;
    let iy = input.moveY;
    const ilen = Math.hypot(ix, iy);
    if (ilen > 0.001) {
      ix /= ilen;
      iy /= ilen;
    }

    if (input.dashPressed && p.dashCd <= 0) {
      this.triggerDash(ix, iy);
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.x += p.dashDirX * 780 * dt;
      p.y += p.dashDirY * 780 * dt;
      if (this.rng.chance(0.75)) {
        this.emit({ type: 'afterimage', x: p.x, y: p.y, scale: this.stats.get('scale'), flipX: p.facingLeft });
      }
    } else {
      const spd = this.stats.get('moveSpeed');
      p.vx = ix * spd;
      p.vy = iy * spd;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (ilen > 0.01 || p.dashTimer > 0) p.animTimer += dt * 10;

    // O(1) TileGrid collision (walls, pillars, locked gates)
    this.floor.grid.resolveCircle(p);

    // Clone smooth follow
    if (p.hasClone) {
      const tx = p.x + Math.cos(p.aimAngle + Math.PI * 0.72) * 58;
      const ty = p.y + Math.sin(p.aimAngle + Math.PI * 0.72) * 58;
      p.cloneX += (tx - p.cloneX) * Math.min(1, dt * 8.5);
      p.cloneY += (ty - p.cloneY) * Math.min(1, dt * 8.5);
    }

    if (firing && p.attackCd <= 0 && p.dashTimer <= 0) {
      this.performPrimaryAttack(input.aimWorldX, input.aimWorldY);
    }
  }

  private triggerDash(ix: number, iy: number): void {
    const p = this.player;
    const startX = p.x;
    const startY = p.y;
    p.dashCd = this.stats.get('dashCd');
    p.invulnTimer = Math.max(p.invulnTimer, 0.42);
    p.dashDirX = ix !== 0 || iy !== 0 ? ix : Math.cos(p.aimAngle);
    p.dashDirY = ix !== 0 || iy !== 0 ? iy : Math.sin(p.aimAngle);
    p.dashTimer = 0.21;
    if (p.rollBurstShots > 0) p.rollBurstTimer = p.rollBurstDuration;

    this.emit({ type: 'sfx', name: 'dash' });
    this.bus.emit('OnDash', {
      startX,
      startY,
      dirX: p.dashDirX,
      dirY: p.dashDirY,
      ctx: createEffectContext('dash', ['primary'], 0.8, 0),
    });
  }

  private performPrimaryAttack(aimX: number, aimY: number): void {
    const p = this.player;
    const aspd = this.getEffectiveAttackSpeed();
    p.attackCd = Math.max(0.052, BASE_HERO.baseAttackInterval / aspd);
    p.attackCount++;
    p.recoil = 1.0;
    p.muzzleFlash = 0.055;

    const dmg = this.getEffectiveDamage();
    const extra = p.bonusProjectiles + (p.rollBurstTimer > 0 ? p.rollBurstShots : 0);
    const primaryCtx = createEffectContext('primary', ['primary'], 1.0, 0);

    this.firePlayerVolley(p.x, p.y, p.aimAngle, dmg, extra, false, primaryCtx);
    if (p.hasClone) {
      const cAng = angleBetween(p.cloneX, p.cloneY, aimX, aimY);
      this.firePlayerVolley(p.cloneX, p.cloneY, cAng, dmg * 0.8, Math.min(2, extra), true, childEffectContext(primaryCtx, 'clone', ['primary'], 0.6));
    }

    this.bus.emit('OnAttack', {
      aimAngle: p.aimAngle,
      attackIndex: p.attackCount,
      ctx: primaryCtx,
    });
  }

  private firePlayerVolley(
    ox: number,
    oy: number,
    baseAngle: number,
    dmg: number,
    extraCount: number,
    isClone: boolean,
    ctx: EffectContext
  ): void {
    const p = this.player;
    const shots = 1 + extraCount;
    const spread = shots <= 3 ? 0.13 : Math.min(0.1, 0.8 / shots);
    const isGatling = p.gatlingEnabled || p.awakenings.has('awaken_rapid') || p.rollBurstTimer > 0;
    if (!isClone) this.emit({ type: 'sfx', name: isGatling ? 'gatling' : 'shoot' });

    const spd = this.stats.get('projectileSpeed');
    for (let i = 0; i < shots; i++) {
      const pr = this.playerProjectiles.acquire();
      if (!pr) break;
      const offset = (i - (shots - 1) / 2) * spread;
      const ang = baseAngle + offset + (isGatling ? this.rng.range(-0.025, 0.025) : 0);
      pr.x = ox + Math.cos(ang) * 20;
      pr.y = oy + Math.sin(ang) * 20;
      pr.vx = Math.cos(ang) * spd;
      pr.vy = Math.sin(ang) * spd;
      pr.radius = isGatling ? 6.5 : 6;
      pr.shape = 'bullet';
      pr.damage = dmg * (shots > 4 ? 0.85 : 1.0);
      pr.color = isClone ? 0x48f5ff : isGatling ? 0xffd452 : 0x5ceeff;
      pr.life = 1.35;
      pr.pierce = 0;
      pr.ricochet = p.ricochet;
      pr.explosive = 0;
      pr.ctx = ctx;
      pr.hitIds.clear();
      pr.trail.length = 0;
    }
  }

  // ==================== ROOM STATE MACHINE & EXPLORATION ====================
  private updateRoomTriggers(input: InputState): void {
    const p = this.player;
    const room = findRoomContaining(this.floor.rooms, p.x, p.y, 26);

    if (room) {
      this.activeRoomId = room.id;
      if (!room.discovered) room.discovered = true;
      for (const nb of room.neighbors) this.floor.rooms[nb].discovered = true;

      // Stepping into an unvisited combat or boss room locks gates & starts battle!
      if (room.state === 'unvisited' && (room.type === 'combat' || room.type === 'boss')) {
        this.lockAndStartRoom(room);
      }
    }

    // Check interactables (Shrine Altar / Boss Next-Floor Portal)
    this.nearInteractable = null;
    if (this.shrine && !this.shrine.used && dist(p.x, p.y, this.shrine.x, this.shrine.y) < 76) {
      this.nearInteractable = 'shrine';
      if (input.interactPressed) {
        this.state = 'shrine';
        this.emit({ type: 'sfx', name: 'click' });
      }
    } else if (this.portal && this.portal.active && dist(p.x, p.y, this.portal.x, this.portal.y) < 62) {
      this.nearInteractable = 'portal';
      if (input.interactPressed) {
        this.enterNextFloorPortal();
      }
    }
  }

  private lockAndStartRoom(room: DungeonRoom): void {
    room.state = 'locked';
    setRoomGatesLocked(this.floor.grid, room, true);
    this.spawnNextWaveInRoom(room);

    if (room.type === 'boss') {
      this.emit({ type: 'bgm', mode: 'boss' });
      this.emit({ type: 'sfx', name: 'boss' });
      this.emit({ type: 'shake', mag: 10 });
      this.emit({ type: 'notice', text: `⚠️ Boss 现身 · ${ENEMIES[this.biome.bossId].name}`, kind: 'boss' });
    } else {
      this.emit({ type: 'sfx', name: 'click' });
      this.emit({ type: 'notice', text: '⚔️ 房间封锁 · 清空怪物开启大门！', kind: 'wave' });
    }
  }

  private spawnNextWaveInRoom(room: DungeonRoom): void {
    room.wavesSpawned++;
    if (room.type === 'boss') {
      this.spawnPortalInRoom(room, this.biome.bossId, false, room.cx, room.y0 + 130);
      const adds = 3 + Math.min(3, this.floorIndex);
      for (let i = 0; i < adds; i++) {
        this.spawnPortalInRoom(room, this.rng.pick(this.biome.enemyPool), false);
      }
      return;
    }

    const baseCount = 6 + this.floorIndex * 2 + (room.wavesSpawned - 1) * 2;
    for (let i = 0; i < baseCount; i++) {
      this.spawnPortalInRoom(room, this.rng.pick(this.biome.enemyPool), false);
    }
    if (room.wavesSpawned === room.wavesTotal && this.rng.chance(0.45 + this.floorIndex * 0.1)) {
      this.spawnPortalInRoom(room, this.rng.pick(this.biome.elitePool), true);
    }
  }

  private spawnPortalInRoom(room: DungeonRoom, defId: string, elite: boolean, forceX?: number, forceY?: number): void {
    const def = ENEMIES[defId];
    let x = forceX ?? room.cx;
    let y = forceY ?? room.cy;

    if (forceX === undefined || forceY === undefined) {
      for (let tries = 0; tries < 24; tries++) {
        const rx = this.rng.range(room.x0 + 56, room.x1 - 56);
        const ry = this.rng.range(room.y0 + 56, room.y1 - 56);
        if (this.floor.grid.isSolidWorld(rx, ry)) continue;
        if (dist(rx, ry, this.player.x, this.player.y) < 150) continue;
        x = rx;
        y = ry;
        break;
      }
    } else if (dist(x, y, this.player.x, this.player.y) < 130) {
      y = room.y1 - 120;
    }

    this.spawnPortals.push({
      roomId: room.id,
      defId,
      x,
      y,
      elite,
      timer: def.isBoss ? 0.85 : 0.55,
      maxTimer: def.isBoss ? 0.85 : 0.55,
      isBoss: !!def.isBoss,
      color: elite ? 0xffd452 : def.color,
    });
  }

  private updateSpawnPortals(dt: number): void {
    for (let i = this.spawnPortals.length - 1; i >= 0; i--) {
      const sp = this.spawnPortals[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        this.spawnPortals.splice(i, 1);
        this.spawnEnemy(sp.roomId, sp.defId, sp.x, sp.y, sp.elite);
      }
    }
  }

  private spawnEnemy(roomId: number, defId: string, x: number, y: number, elite: boolean): EnemyEntity {
    const def = ENEMIES[defId];
    const floorScale = 1 + (this.floorIndex - 1) * 0.42;
    const dmgScale = 1 + (this.floorIndex - 1) * 0.14;
    const maxHp = Math.round(def.hp * (def.isBoss ? (this.floorIndex > 3 ? 1 + (this.floorIndex - 3) * 0.55 : 1) : floorScale) * (elite ? 2.2 : 1));

    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      defId,
      name: elite ? `★精英·${def.name}` : def.name,
      spriteKey: def.spriteKey,
      isBoss: !!def.isBoss,
      elite,
      roomId,
      x,
      y,
      kbX: 0,
      kbY: 0,
      radius: def.radius * (elite ? 1.22 : 1),
      scale: def.scale * (elite ? 1.24 : 1),
      color: elite ? 0xffd452 : def.color,
      hp: maxHp,
      maxHp,
      speed: def.speed * (elite ? 1.1 : 1),
      damage: Math.round(def.damage * dmgScale * (elite ? 1.2 : 1)),
      xp: def.xp * (elite ? 3 : 1),
      brain: def.brain,
      fireRate: def.fireRate ?? 2.1,
      projSpeed: def.projSpeed ?? 320,
      aiTimer: this.rng.range(0.7, 1.4),
      aiState: 'idle',
      aiSubTimer: 0,
      aimAngle: 0,
      phase: 1,
      hitFlash: 0,
      squash: 0,
      orbHitCd: 0,
      contactCd: 0,
      animTimer: this.rng.range(0, 5),
      facingLeft: false,
      statuses: new StatusContainer(),
    };
    this.enemies.push(enemy);
    if (enemy.isBoss || elite) {
      this.emit({ type: 'burst', x, y, color: enemy.color, count: 22, speed: 200 });
    }
    return enemy;
  }

  private checkActiveRoomClear(): void {
    const room = this.floor.rooms[this.activeRoomId];
    if (!room || room.state !== 'locked') return;
    const activeInRoom =
      this.enemies.some((e) => e.roomId === room.id && e.hp > 0) ||
      this.spawnPortals.some((sp) => sp.roomId === room.id);
    if (activeInRoom) return;

    if (room.wavesSpawned < room.wavesTotal) {
      this.spawnNextWaveInRoom(room);
      return;
    }

    // Room Cleared! Open energy gates!
    room.state = 'cleared';
    setRoomGatesLocked(this.floor.grid, room, false);
    this.magnetBurstTimer = 1.6;
    this.healPlayer(this.stats.get('maxHp') * 0.1, false);
    this.emit({ type: 'sfx', name: 'levelup' });

    this.bus.emit('OnRoomClear', {
      roomId: room.id,
      isBossRoom: room.type === 'boss',
      ctx: createEffectContext('room_clear', ['proc'], 0, 0),
    });

    if (room.type === 'boss') {
      this.emit({ type: 'bgm', mode: 'battle' });
      if (this.floorIndex === 3 && !this.endless) {
        this.state = 'victory';
        this.emit({ type: 'bgm', mode: 'idle' });
        this.emit({ type: 'sfx', name: 'victory' });
        return;
      }
      // Spawn Boss Chest + Next-Floor Portal!
      this.chests.push({ id: this.nextEntityId++, roomId: room.id, x: room.cx - 75, y: room.cy, opened: false, bob: 0 });
      this.portal = { roomId: room.id, x: room.cx + 75, y: room.cy, active: true };
      this.emit({ type: 'notice', text: '👑 Boss 已击败！开启宝箱后踏入传送门进入下一层！', kind: 'awakening' });
    } else {
      this.emit({ type: 'notice', text: '✓ 房间清空！大门已开启，继续探索地牢！', kind: 'room' });
    }
  }

  enterNextFloorPortal(): void {
    this.healPlayer(this.stats.get('maxHp') * 0.3, false);
    this.emit({ type: 'sfx', name: 'awakening' });
    this.loadFloor(this.floorIndex + 1);
  }

  enterEndlessMode(): void {
    this.endless = true;
    this.healPlayer(this.stats.get('maxHp') * 0.5, false);
    this.state = 'playing';
    this.loadFloor(this.floorIndex + 1);
  }

  // ==================== ORBS, COMBAT & DAMAGE ====================
  private updateOrbs(dt: number): void {
    const p = this.player;
    const count = this.getEffectiveOrbCount();
    if (count <= 0) {
      p.orbPositions.length = 0;
      return;
    }

    p.orbAngle += 3.3 * p.orbSpeedMult * dt;
    const awakened = p.awakenings.has('awaken_vamp');
    const rDist = p.orbDouble ? 102 : 84;
    const orbR = awakened ? 14 : 11;
    const orbDmg = this.getEffectiveDamage() * (awakened ? 1.45 : 1.05);

    p.orbPositions.length = count;
    for (let i = 0; i < count; i++) {
      const a = p.orbAngle + (i / count) * Math.PI * 2;
      p.orbPositions[i] = { x: p.x + Math.cos(a) * rDist, y: p.y + Math.sin(a) * rDist, angle: a };
    }

    const candidates = this.enemySpatial.queryRadius(p.x, p.y, rDist + orbR + 36, this.queryScratch);
    const orbCtx = createEffectContext('orb', ['orb'], 0.5, 0);

    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (e.hp <= 0 || e.orbHitCd > 0) continue;
      let hit = false;
      for (let oi = 0; oi < p.orbPositions.length; oi++) {
        const op = p.orbPositions[oi];
        if (dist(op.x, op.y, e.x, e.y) <= orbR + e.radius) {
          hit = true;
          break;
        }
      }
      if (!hit && awakened && p.orbPositions.length >= 2) {
        for (let oi = 0; oi < p.orbPositions.length; oi++) {
          const a = p.orbPositions[oi];
          const b = p.orbPositions[(oi + 1) % p.orbPositions.length];
          if (pointToSegDist(e.x, e.y, a.x, a.y, b.x, b.y) <= e.radius + 9) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        e.orbHitCd = 0.22;
        this.damageEnemy(e, orbDmg, orbCtx, {
          canCrit: p.orbCrit || awakened,
          knockback: 90,
          fromX: p.x,
          fromY: p.y,
        });
      }
    }
  }

  damageEnemy(
    enemy: EnemyEntity,
    rawDmg: number,
    ctx: EffectContext,
    opts: { canCrit?: boolean; knockback?: number; fromX?: number; fromY?: number; stun?: number; noLifesteal?: boolean } = {}
  ): number {
    if (!enemy || enemy.hp <= 0 || !Number.isFinite(rawDmg)) return 0;

    const canCrit = opts.canCrit !== false;
    const isCrit = canCrit && this.rng.chance(this.stats.get('critChance'));
    let finalDmg = Math.max(1, Math.round(rawDmg * (isCrit ? this.stats.get('critMult') : 1.0)));

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.09;
    enemy.squash = 1.0;
    this.totalDamage += finalDmg;

    if (opts.knockback && !enemy.isBoss) {
      const ang = angleBetween(opts.fromX ?? this.player.x, opts.fromY ?? this.player.y, enemy.x, enemy.y);
      enemy.kbX += Math.cos(ang) * opts.knockback;
      enemy.kbY += Math.sin(ang) * opts.knockback;
    }
    if (opts.stun && !enemy.isBoss) {
      enemy.statuses.apply('stun', opts.stun);
    }

    const txtColor = isCrit ? '#ffe14d' : ctx.tags.has('lightning') ? '#63f5ff' : ctx.tags.has('orb') ? '#dfa8ff' : '#ffffff';
    this.emit({
      type: 'text',
      x: enemy.x + this.rng.range(-14, 14),
      y: enemy.y - enemy.radius - 8,
      text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
      color: txtColor,
      size: isCrit ? 19 : 13,
    });

    if (!opts.noLifesteal) {
      const ls = this.stats.get('lifesteal');
      if (ls > 0) this.healPlayer(finalDmg * ls, false);
    }

    if (isCrit) {
      this.emit({ type: 'sfx', name: 'crit' });
      if (enemy.isBoss) this.emit({ type: 'hitstop', sec: 0.014 });
      this.bus.emit('OnCrit', { enemyId: enemy.id, damage: finalDmg, x: enemy.x, y: enemy.y, ctx });
    } else {
      this.emit({ type: 'sfx', name: 'hit' });
    }

    this.bus.emit('OnHit', { enemyId: enemy.id, damage: finalDmg, isCrit, x: enemy.x, y: enemy.y, ctx });

    // Boss Phase 2 enrage
    if (enemy.hp > 0 && enemy.defId === 'boss_dragon' && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.phase = 2;
      enemy.speed *= 1.22;
      this.emit({ type: 'sfx', name: 'boss' });
      this.emit({ type: 'shake', mag: 14 });
      this.emit({ type: 'notice', text: '🔥 炼狱红龙进入狂暴二阶段！', kind: 'boss' });
    }

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy, ctx);
    }
    return finalDmg;
  }

  private onEnemyKilled(enemy: EnemyEntity, ctx: EffectContext): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return;
    this.enemies.splice(idx, 1);

    this.totalKills++;
    this.emit({ type: 'sfx', name: enemy.isBoss ? 'explosion' : 'kill' });
    this.emit({ type: 'burst', x: enemy.x, y: enemy.y, color: enemy.color, count: enemy.isBoss ? 44 : 12, speed: enemy.isBoss ? 270 : 165 });

    if (enemy.isBoss) {
      this.emit({ type: 'hitstop', sec: 0.045 });
      this.emit({ type: 'shake', mag: 15 });
    }

    // Spawn XP gems
    const gemCount = enemy.isBoss ? 10 : enemy.elite ? 5 : 2;
    const xpVal = Math.max(4, Math.round(enemy.xp / gemCount));
    for (let i = 0; i < gemCount; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const s = this.rng.range(45, 130);
      this.pickups.push({
        id: this.nextEntityId++,
        kind: 'xp',
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        value: xpVal,
        tier: enemy.isBoss || enemy.elite ? 'gold' : 'cyan',
        life: 45,
      });
    }

    if (enemy.elite) {
      this.chests.push({ id: this.nextEntityId++, roomId: enemy.roomId, x: enemy.x, y: enemy.y, opened: false, bob: 0 });
      this.emit({ type: 'text', x: enemy.x, y: enemy.y - 34, text: '👑 黄金宝箱', color: '#ffd452', size: 16 });
    } else if (this.rng.chance(0.06)) {
      this.pickups.push({ id: this.nextEntityId++, kind: 'heart', x: enemy.x, y: enemy.y, vx: 0, vy: -30, value: 0.22, tier: 'cyan', life: 30 });
    }

    if (enemy.defId === 'imp') {
      this.zones.push({ kind: 'enemy_bomb', x: enemy.x, y: enemy.y, radius: 74, life: 0.58, maxLife: 0.58, tick: 0, damage: enemy.damage });
    }

    this.bus.emit('OnKill', {
      enemyId: enemy.id,
      enemyMaxHp: enemy.maxHp,
      x: enemy.x,
      y: enemy.y,
      isBoss: enemy.isBoss,
      ctx: childEffectContext(ctx, 'kill', ['proc'], 0),
    });
  }

  damagePlayer(rawDmg: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'playing') return;

    let armor = this.stats.get('armor');
    const maxHp = this.stats.get('maxHp');
    if (p.lowHpRage && p.hp < maxHp * 0.55) armor = Math.min(0.8, armor + 0.25);
    let dmg = Math.max(1, Math.round(rawDmg * (1 - armor)));

    p.invulnTimer = 0.68;
    p.hurtFlash = 0.2;
    this.emit({ type: 'sfx', name: 'hurt' });
    this.emit({ type: 'shake', mag: 8 });
    this.triggerKnockbackRing(p.x, p.y, 130, 240);

    let absorbed = 0;
    if (p.shield > 0) {
      absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
    }

    if (dmg > 0) {
      p.hp = Math.max(0, p.hp - dmg);
      this.emit({ type: 'text', x: p.x, y: p.y - 26, text: `-${dmg}`, color: '#ff384b', size: 18 });
    }

    this.bus.emit('OnDamaged', {
      rawDamage: rawDmg,
      finalDamage: dmg,
      absorbedByShield: absorbed,
      ctx: createEffectContext('damaged', ['thorns'], 0, 0),
    });

    if (p.hp <= 0) {
      this.state = 'gameover';
      this.emit({ type: 'bgm', mode: 'idle' });
      this.emit({ type: 'sfx', name: 'gameover' });
    }
  }

  healPlayer(amount: number, showText = false): void {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    const p = this.player;
    const maxHp = this.stats.get('maxHp');
    const missing = Math.max(0, maxHp - p.hp);
    const actual = Math.min(missing, amount);
    p.hp += actual;

    let overflowShield = 0;
    const overflow = amount - actual;
    if (overflow > 0 && p.overhealShield) {
      const beforeS = p.shield;
      p.shield = Math.min(maxHp, p.shield + overflow);
      overflowShield = p.shield - beforeS;
    }

    if (showText && actual >= 4) {
      this.emit({ type: 'text', x: p.x, y: p.y - 30, text: `+${Math.round(actual)}`, color: '#4dff88', size: 15 });
    }
    if (actual >= 16) this.emit({ type: 'sfx', name: 'heal' });

    if (actual + overflowShield > 0) {
      this.bus.emit('OnHeal', {
        amount: actual,
        overflow: overflowShield,
        ctx: createEffectContext('heal', ['proc'], 0, 0),
      });
    }
  }

  grantShield(amount: number): void {
    if (amount <= 0) return;
    const p = this.player;
    const maxHp = this.stats.get('maxHp');
    const before = p.shield;
    p.shield = Math.min(maxHp, p.shield + amount);
    const gained = p.shield - before;
    if (gained > 0) {
      this.bus.emit('OnHeal', {
        amount: 0,
        overflow: gained,
        ctx: createEffectContext('shield', ['proc'], 0, 0),
      });
    }
  }

  private triggerKnockbackRing(x: number, y: number, radius: number, force: number): void {
    this.emit({ type: 'ring', x, y, radius, color: 0xffd452, life: 0.28 });
    const nearby = this.enemySpatial.queryRadius(x, y, radius, this.queryScratch);
    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (e.isBoss) continue;
      const a = angleBetween(x, y, e.x, e.y);
      e.kbX += Math.cos(a) * force;
      e.kbY += Math.sin(a) * force;
    }
  }

  // ==================== ENEMIES, PROJECTILES, ZONES, PICKUPS ====================
  private updateEnemies(dt: number): void {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.hp <= 0) continue;

      e.animTimer += dt * 8;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 6);
      if (e.orbHitCd > 0) e.orbHitCd -= dt;
      if (e.contactCd > 0) e.contactCd -= dt;

      e.statuses.update(dt, (burnDmg) => {
        this.damageEnemy(e, burnDmg, createEffectContext('burn', ['dot'], 0, 1), { canCrit: false });
      });
      if (e.hp <= 0) continue;

      if (Math.hypot(e.kbX, e.kbY) > 5) {
        e.x += e.kbX * dt;
        e.y += e.kbY * dt;
        e.kbX *= Math.pow(0.0008, dt);
        e.kbY *= Math.pow(0.0008, dt);
      }

      if (!e.statuses.has('stun')) {
        stepEnemyBrain(e, dt, this.aiHost);
      }
      if (e.hp <= 0) continue;

      this.floor.grid.resolveCircle(e);
      if (e.contactCd <= 0 && dist(e.x, e.y, p.x, p.y) < e.radius + p.radius - 4) {
        e.contactCd = 0.7;
        this.damagePlayer(e.damage);
      }
    }

    // Soft enemy separation using SpatialHash (O(N))
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      const near = this.enemySpatial.queryRadius(a.x, a.y, a.radius + 32, this.queryScratch);
      for (let j = 0; j < near.length; j++) {
        const b = near[j];
        if (b.id <= a.id) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.radius + b.radius - 2;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minD * minD) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 0.35;
          if (!a.isBoss) {
            a.x -= (dx / d) * push;
            a.y -= (dy / d) * push;
          }
          if (!b.isBoss) {
            b.x += (dx / d) * push;
            b.y += (dy / d) * push;
          }
        }
      }
    }
  }

  private updatePlayerProjectiles(dt: number): void {
    const raw = this.playerProjectiles.getRawArray();
    for (let i = 0; i < raw.length; i++) {
      const pr = raw[i];
      if (!pr.active) continue;

      pr.life -= dt;
      pr.trail.push({ x: pr.x, y: pr.y });
      if (pr.trail.length > 5) pr.trail.shift();

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Crate hit
      let hitCrate = false;
      for (let ci = this.crates.length - 1; ci >= 0; ci--) {
        const cr = this.crates[ci];
        if (dist(pr.x, pr.y, cr.x, cr.y) <= pr.radius + cr.radius) {
          this.hitCrate(ci, pr.damage);
          hitCrate = true;
          break;
        }
      }
      if (hitCrate && pr.pierce <= 0) {
        this.playerProjectiles.release(pr);
        continue;
      }

      if (pr.life <= 0 || this.floor.grid.isSolidWorld(pr.x, pr.y)) {
        if (pr.explosive > 0 && pr.life > 0) {
          this.cardHost.triggerExplosion(pr.x, pr.y, pr.explosive, pr.damage * 0.75, pr.color, false, pr.ctx);
        }
        this.playerProjectiles.release(pr);
        continue;
      }

      // SpatialHash enemy collision
      const hits = this.enemySpatial.queryRadius(pr.x, pr.y, pr.radius + 4, this.queryScratch);
      let release = false;
      for (let hi = 0; hi < hits.length; hi++) {
        const e = hits[hi];
        if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
        pr.hitIds.add(e.id);
        this.damageEnemy(e, pr.damage, pr.ctx, { knockback: 80, fromX: pr.x, fromY: pr.y });

        if (pr.explosive > 0) {
          this.cardHost.triggerExplosion(pr.x, pr.y, pr.explosive, pr.damage * 0.75, pr.color, false, pr.ctx);
        }

        if (pr.ricochet > 0) {
          const next = this.findNearestEnemy(e.x, e.y, 350, pr.hitIds);
          if (next) {
            pr.ricochet--;
            pr.damage *= 0.88;
            const spd = Math.hypot(pr.vx, pr.vy);
            const na = angleBetween(e.x, e.y, next.x, next.y);
            pr.vx = Math.cos(na) * spd;
            pr.vy = Math.sin(na) * spd;
            break;
          }
        }

        if (pr.pierce > 0) pr.pierce--;
        else {
          release = true;
          break;
        }
      }
      if (release) this.playerProjectiles.release(pr);
    }
  }

  private updateEnemyProjectiles(dt: number): void {
    const p = this.player;
    const raw = this.enemyProjectiles.getRawArray();
    for (let i = 0; i < raw.length; i++) {
      const pr = raw[i];
      if (!pr.active) continue;
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.life <= 0 || this.floor.grid.isSolidWorld(pr.x, pr.y)) {
        this.enemyProjectiles.release(pr);
        continue;
      }
      if (dist(pr.x, pr.y, p.x, p.y) <= pr.radius + p.radius - 4) {
        this.damagePlayer(pr.damage);
        this.enemyProjectiles.release(pr);
      }
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.kind === 'vortex') {
        z.tick -= dt;
        const near = this.enemySpatial.queryRadius(z.x, z.y, z.radius + 80, this.queryScratch);
        for (let ni = 0; ni < near.length; ni++) {
          const e = near[ni];
          if (!e.isBoss && e.hp > 0) {
            const a = angleBetween(e.x, e.y, z.x, z.y);
            e.x += Math.cos(a) * 230 * dt;
            e.y += Math.sin(a) * 230 * dt;
          }
        }
        if (z.tick <= 0) {
          z.tick = 0.25;
          const inside = this.enemySpatial.queryRadius(z.x, z.y, z.radius, this.queryScratch);
          for (let ii = 0; ii < inside.length; ii++) {
            this.damageEnemy(inside[ii], z.damage, z.ctx ?? createEffectContext('vortex', ['vortex'], 0, 1));
          }
        }
      } else if (z.kind === 'enemy_bomb' && z.life <= 0) {
        this.emit({ type: 'sfx', name: 'explosion' });
        this.emit({ type: 'shake', mag: 6 });
        this.emit({ type: 'ring', x: z.x, y: z.y, radius: z.radius, color: 0xff592b, life: 0.26 });
        this.emit({ type: 'burst', x: z.x, y: z.y, color: 0xff592b, count: 16, speed: 200 });
        if (dist(this.player.x, this.player.y, z.x, z.y) <= z.radius + this.player.radius - 5) {
          this.damagePlayer(z.damage);
        }
      }
      if (z.life <= 0) this.zones.splice(i, 1);
    }
  }

  private hitCrate(idx: number, dmg: number): void {
    const cr = this.crates[idx];
    cr.hp -= dmg;
    cr.hitFlash = 0.08;
    if (cr.hp <= 0) {
      this.crates.splice(idx, 1);
      this.emit({ type: 'sfx', name: 'crate' });
      this.emit({ type: 'burst', x: cr.x, y: cr.y, color: 0xc78c52, count: 12, speed: 150 });
      if (this.rng.chance(0.62)) {
        this.pickups.push({ id: this.nextEntityId++, kind: 'heart', x: cr.x, y: cr.y, vx: 0, vy: -36, value: 0.3, tier: 'cyan', life: 35 });
      } else {
        this.pickups.push({ id: this.nextEntityId++, kind: 'magnet', x: cr.x, y: cr.y, vx: 0, vy: -36, value: 1, tier: 'cyan', life: 35 });
      }
    }
  }

  private updatePickupsAndProps(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.vx *= Math.pow(0.02, dt);
      pk.vy *= Math.pow(0.02, dt);
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      const d = dist(pk.x, pk.y, p.x, p.y);
      const magnetR = this.magnetBurstTimer > 0 && pk.kind === 'xp' ? 2200 : 200;
      if (d < magnetR) {
        const a = angleBetween(pk.x, pk.y, p.x, p.y);
        pk.x += Math.cos(a) * (this.magnetBurstTimer > 0 ? 820 : 500) * dt;
        pk.y += Math.sin(a) * (this.magnetBurstTimer > 0 ? 820 : 500) * dt;
      }
      if (d < p.radius + 18) {
        this.pickups.splice(i, 1);
        if (pk.kind === 'xp') {
          this.emit({ type: 'sfx', name: 'xp' });
          this.gainXp(pk.value);
        } else if (pk.kind === 'heart') {
          this.healPlayer(this.stats.get('maxHp') * pk.value, true);
        } else if (pk.kind === 'magnet') {
          this.magnetBurstTimer = 2.4;
          this.emit({ type: 'sfx', name: 'levelup' });
          this.emit({ type: 'text', x: p.x, y: p.y - 34, text: '🧲 全图吸取', color: '#48f5ff', size: 17 });
        }
        continue;
      }
      if (pk.life <= 0) this.pickups.splice(i, 1);
    }

    for (let i = this.chests.length - 1; i >= 0; i--) {
      const ch = this.chests[i];
      if (ch.opened) continue;
      ch.bob += dt * 5;
      if (dist(ch.x, ch.y, p.x, p.y) < p.radius + 32) {
        ch.opened = true;
        this.emit({ type: 'sfx', name: 'chest' });
        this.emit({ type: 'burst', x: ch.x, y: ch.y, color: 0xffd452, count: 28, speed: 240 });
        this.healPlayer(this.stats.get('maxHp') * 0.25, true);
        this.openDraft('chest', true);
        break;
      }
    }

    for (const cr of this.crates) {
      if (cr.hitFlash > 0) cr.hitFlash -= dt;
    }
  }

  private gainXp(amount: number): void {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(125 + (this.level - 1) * 90 + (this.level - 1) * (this.level - 1) * 18);

      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.8);
      this.healPlayer(this.stats.get('maxHp') * 0.14, false);
      this.triggerKnockbackRing(this.player.x, this.player.y, 210, 380);
      this.emit({ type: 'sfx', name: 'levelup' });
      this.openDraft('levelup', false);
    }
  }

  // ==================== DRAFT, CARDS & SHRINE ====================
  openDraft(mode: DraftMode, guaranteedHighTier: boolean): void {
    if (this.state === 'draft' || this.state === 'shrine') {
      this.pendingDraftQueue.push({ mode, guaranteedHighTier });
      return;
    }
    this.draftMode = mode;
    this.draftRerollsLeft = 1;
    this.currentDraftChoices =
      mode === 'starter'
        ? rollStarterCards(this.rng)
        : rollDraftCards(this.rng, this.floorIndex, this.player.cards, guaranteedHighTier);
    this.state = 'draft';
  }

  rerollDraft(): boolean {
    if (this.state !== 'draft' || this.draftRerollsLeft <= 0) return false;
    this.draftRerollsLeft--;
    this.currentDraftChoices =
      this.draftMode === 'starter'
        ? rollStarterCards(this.rng)
        : rollDraftCards(this.rng, this.floorIndex, this.player.cards, this.draftMode === 'chest' || this.draftMode === 'shrine');
    this.emit({ type: 'sfx', name: 'click' });
    return true;
  }

  selectDraftCard(index: number): void {
    if (this.state !== 'draft') return;
    const card = this.currentDraftChoices[index];
    if (!card) return;
    this.grantCard(card);

    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.7);
    if (this.pendingDraftQueue.length > 0) {
      const next = this.pendingDraftQueue.shift()!;
      this.state = 'playing';
      this.openDraft(next.mode, next.guaranteedHighTier);
      return;
    }
    this.state = 'playing';
  }

  /** Programmatically grants a CardDef (reused by Draft, Shrine, Tests, and Debug). */
  grantCard(card: CardDef): void {
    const p = this.player;
    const prevMaxHp = this.stats.get('maxHp');
    const beforeAw = new Set(p.awakenings);

    p.cards.push(card);
    const stacks = (p.cardStacks.get(card.id) ?? 0) + 1;
    p.cardStacks.set(card.id, stacks);

    // Re-attach cleanly by sourceId so stackable cards never duplicate hooks or modifiers!
    this.stats.removeBySource(card.id);
    this.bus.unregisterBySource(card.id);
    card.attach(this.cardHost, stacks);

    // Check newly unlocked Awakenings
    const activeAw: AwakeningDef[] = getActiveAwakenings(p.cards);
    let unlockedNew = false;
    for (const aw of activeAw) {
      if (!beforeAw.has(aw.id)) {
        p.awakenings.add(aw.id);
        aw.attach(this.cardHost);
        unlockedNew = true;
        this.emit({ type: 'sfx', name: 'awakening' });
        this.emit({ type: 'zoom_pulse', amount: 0.07 });
        this.emit({ type: 'burst', x: p.x, y: p.y, color: 0xffd452, count: 32, speed: 250 });
        this.triggerKnockbackRing(p.x, p.y, 260, 420);
        this.emit({ type: 'notice', text: `⚡ 流派觉醒 · 【${aw.icon} ${aw.name}】`, kind: 'awakening' });
      }
    }
    if (!unlockedNew) this.emit({ type: 'sfx', name: 'card' });

    // If maxHp increased, grant the added HP immediately
    const nextMaxHp = this.stats.get('maxHp');
    if (nextMaxHp > prevMaxHp) {
      p.hp += nextMaxHp - prevMaxHp;
    }
  }

  chooseShrineOption(optionId: string): void {
    if (this.state !== 'shrine' || !this.shrine) return;
    this.shrine.used = true;
    const p = this.player;
    const maxHp = this.stats.get('maxHp');

    if (optionId === 'shrine_heal') {
      this.healPlayer(maxHp, true);
      this.grantShield(maxHp * 0.3);
      this.emit({ type: 'notice', text: '💚 圣泉祈祷 · 生命全满并获护盾！', kind: 'room' });
      this.state = 'playing';
    } else if (optionId === 'shrine_sacrifice') {
      const cost = Math.max(1, Math.floor(p.hp * 0.3));
      p.hp = Math.max(1, p.hp - cost);
      this.emit({ type: 'sfx', name: 'hurt' });
      this.emit({ type: 'text', x: p.x, y: p.y - 30, text: `献祭 -${cost}`, color: '#ff4757', size: 17 });
      this.state = 'playing';
      this.openDraft('shrine', true);
    } else if (optionId === 'shrine_empower') {
      const uid = `shrine_${this.floorIndex}`;
      this.stats.addModifier({ id: `${uid}_dmg`, sourceId: uid, stat: 'damage', kind: 'pct', value: 0.18 });
      this.stats.addModifier({ id: `${uid}_cc`, sourceId: uid, stat: 'critChance', kind: 'flat', value: 0.1 });
      this.stats.addModifier({ id: `${uid}_hp`, sourceId: uid, stat: 'maxHp', kind: 'flat', value: 25 });
      p.hp += 25;
      this.emit({ type: 'sfx', name: 'awakening' });
      this.emit({ type: 'notice', text: '⚔️ 战魂赐福 · 全属性永久强化！', kind: 'awakening' });
      this.state = 'playing';
    }
  }

  // ==================== HELPERS & HOST BRIDGES ====================
  findNearestEnemy(x: number, y: number, maxDist: number, excludeIds?: Set<number>): EnemyEntity | null {
    const candidates = this.enemySpatial.queryRadius(x, y, maxDist, this.queryScratch);
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (e.hp <= 0 || (excludeIds && excludeIds.has(e.id))) continue;
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private findEnemyById(id: number): EnemyEntity | undefined {
    return this.enemies.find((e) => e.id === id && e.hp > 0);
  }

  private buildCardHost(): CardHost {
    const sim = this;
    return {
      get stats() {
        return sim.stats;
      },
      get bus() {
        return sim.bus;
      },
      getPlayerPos: () => ({
        x: this.player.x,
        y: this.player.y,
        aimAngle: this.player.aimAngle,
        hp: this.player.hp,
        maxHp: this.stats.get('maxHp'),
        shield: this.player.shield,
      }),
      getPlayerDamage: () => this.getEffectiveDamage(),
      getStackCount: (cardId) => this.player.cardStacks.get(cardId) ?? 0,
      hasAwakening: (id) => this.player.awakenings.has(id),
      addBonusProjectiles: (delta) => {
        // Recomputed from card stacks cleanly (only split_ricochet adds bonus projectiles right now)
        const srStacks = this.player.cardStacks.get('split_ricochet') ?? 0;
        this.player.bonusProjectiles = Math.max(delta, srStacks * 2);
      },
      addRicochet: (delta) => {
        const srStacks = this.player.cardStacks.get('split_ricochet') ?? 0;
        this.player.ricochet = Math.max(delta, srStacks * 2);
      },
      addOrbs: (delta, doubleFlag, speedDelta, critFlag) => {
        if (delta > 0) {
          const orbStacks = this.player.cardStacks.get('summon_orbs') ?? 0;
          const awBonus = this.player.awakenings.has('awaken_vamp') ? 2 : 0;
          this.player.orbBaseCount = Math.max(this.player.orbBaseCount, orbStacks * 3 + awBonus);
        }
        if (doubleFlag) {
          if (this.player.orbBaseCount <= 0) this.player.orbBaseCount = 3;
          this.player.orbDouble = true;
        }
        if (speedDelta) this.player.orbSpeedMult += speedDelta;
        if (critFlag) this.player.orbCrit = true;
      },
      enableGatling: () => {
        this.player.gatlingEnabled = true;
      },
      enableOverhealShield: () => {
        this.player.overhealShield = true;
        this.grantShield(this.stats.get('maxHp') * 0.35);
      },
      enableLowHpRage: () => {
        this.player.lowHpRage = true;
      },
      enableClone: () => {
        this.player.hasClone = true;
      },
      setRollBurst: (extraShots, durationSec) => {
        this.player.rollBurstShots = extraShots;
        this.player.rollBurstDuration = durationSec;
      },
      reduceDashCd: (sec) => {
        this.player.dashCd = Math.max(0, this.player.dashCd - sec);
      },
      healPlayer: (amount, showText) => this.healPlayer(amount, showText),
      grantShield: (amount) => this.grantShield(amount),
      fireRocket: (angle, dmg, blastRadius, ctx) => {
        const pr = this.playerProjectiles.acquire();
        if (!pr) return;
        pr.x = this.player.x + Math.cos(angle) * 20;
        pr.y = this.player.y + Math.sin(angle) * 20;
        pr.vx = Math.cos(angle) * 760;
        pr.vy = Math.sin(angle) * 760;
        pr.radius = 9;
        pr.shape = 'rocket';
        pr.damage = dmg;
        pr.color = 0xff9d2e;
        pr.life = 1.5;
        pr.pierce = 0;
        pr.ricochet = 0;
        pr.explosive = blastRadius;
        pr.ctx = childEffectContext(ctx, 'rocket', ['explosion'], 0.3);
        pr.hitIds.clear();
        pr.trail.length = 0;
      },
      fireTripleLasers: (count, dmg, ctx) => {
        const p = this.player;
        const laserCtx = childEffectContext(ctx, 'laser', ['laser', 'lightning'], 0.2);
        const colors = [0x48f5ff, 0xa855f7, 0xffd452];
        this.emit({ type: 'sfx', name: 'lightning' });
        this.emit({ type: 'shake', mag: 5 });
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * 0.21;
          const ang = p.aimAngle + off;
          // Raycast neatly to stop right at dungeon wall!
          let ex = p.x;
          let ey = p.y;
          const stepPx = 16;
          for (let d = 20; d <= 900; d += stepPx) {
            const tx = p.x + Math.cos(ang) * d;
            const ty = p.y + Math.sin(ang) * d;
            if (this.floor.grid.isSolidWorld(tx, ty)) break;
            ex = tx;
            ey = ty;
          }
          this.emit({
            type: 'beam',
            x1: p.x + Math.cos(ang) * 18,
            y1: p.y + Math.sin(ang) * 18,
            x2: ex,
            y2: ey,
            width: 22,
            color: colors[i % colors.length],
            life: 0.3,
          });
          for (const e of [...this.enemies]) {
            if (e.hp > 0 && pointToSegDist(e.x, e.y, p.x, p.y, ex, ey) <= e.radius + 18) {
              this.damageEnemy(e, dmg, laserCtx);
            }
          }
        }
      },
      fireThornNova: (count, dmg, ctx) => {
        const thornCtx = childEffectContext(ctx, 'thorns', ['thorns'], 0);
        for (let i = 0; i < count; i++) {
          const pr = this.playerProjectiles.acquire();
          if (!pr) break;
          const ang = (i / count) * Math.PI * 2;
          pr.x = this.player.x;
          pr.y = this.player.y;
          pr.vx = Math.cos(ang) * 640;
          pr.vy = Math.sin(ang) * 640;
          pr.radius = 8;
          pr.shape = 'axe';
          pr.damage = dmg;
          pr.color = 0xff4757;
          pr.life = 0.85;
          pr.pierce = 4;
          pr.ricochet = 0;
          pr.explosive = 0;
          pr.ctx = thornCtx;
          pr.hitIds.clear();
          pr.trail.length = 0;
        }
      },
      triggerChainLightning: (originEnemyId, dmg, jumps, ctx) => {
        const start = this.findEnemyById(originEnemyId);
        if (!start) return;
        this.emit({ type: 'sfx', name: 'lightning' });
        const lCtx = childEffectContext(ctx, 'chain_lightning', ['lightning'], 0);
        const visited = new Set<number>([start.id]);
        let cur: EnemyEntity = start;
        const pts: Array<{ x: number; y: number }> = [{ x: cur.x, y: cur.y }];
        for (let j = 0; j < jumps; j++) {
          const next = this.findNearestEnemy(cur.x, cur.y, 290, visited);
          if (!next) break;
          visited.add(next.id);
          pts.push({ x: next.x, y: next.y });
          this.damageEnemy(next, dmg, lCtx, { canCrit: false });
          cur = next;
        }
        if (pts.length >= 2) {
          this.emit({ type: 'lightning', points: pts, color: 0x5ceeff, life: 0.22 });
        }
      },
      triggerSkyThunder: (count, dmg, ctx) => {
        if (this.enemies.length === 0) return;
        const lCtx = childEffectContext(ctx, 'sky_thunder', ['lightning'], 0);
        const strikes = Math.min(count, this.enemies.length);
        for (let i = 0; i < strikes; i++) {
          const target = this.rng.pick(this.enemies);
          if (!target || target.hp <= 0) continue;
          this.emit({ type: 'sfx', name: 'lightning' });
          this.emit({
            type: 'lightning',
            points: [
              { x: target.x + this.rng.range(-28, 28), y: target.y - 260 },
              { x: target.x + this.rng.range(-16, 16), y: target.y - 120 },
              { x: target.x, y: target.y },
            ],
            color: 0x7df5ff,
            thick: true,
            life: 0.26,
          });
          this.emit({ type: 'burst', x: target.x, y: target.y, color: 0x5ceeff, count: 10, speed: 150 });
          this.damageEnemy(target, dmg, lCtx);
        }
      },
      triggerExplosion: (x, y, radius, dmg, color, stun, ctx) => {
        const expCtx = childEffectContext(ctx, 'explosion', ['explosion'], 0);
        this.emit({ type: 'sfx', name: 'explosion' });
        this.emit({ type: 'shake', mag: ctx.chainDepth === 0 ? 7 : 4 });
        this.emit({ type: 'ring', x, y, radius, color, life: 0.28 });
        this.emit({ type: 'burst', x, y, color, count: 14, speed: 210 });
        const targets = this.enemySpatial.queryRadius(x, y, radius, this.queryScratch).slice();
        for (let i = 0; i < targets.length; i++) {
          const e = targets[i];
          if (e.hp <= 0) continue;
          this.damageEnemy(e, dmg, expCtx, { knockback: 210, fromX: x, fromY: y, stun: stun ? 0.7 : 0 });
        }
      },
      spawnVortex: (x, y, radius, duration, tickDmg, ctx) => {
        this.zones.push({
          kind: 'vortex',
          x,
          y,
          radius,
          life: duration,
          maxLife: duration,
          tick: 0,
          damage: tickDmg,
          ctx: childEffectContext(ctx, 'vortex', ['vortex'], 0),
        });
      },
      pulseDrainAura: (radius, dmg, healRatio, ctx) => {
        const p = this.player;
        const auraCtx = childEffectContext(ctx, 'drain_aura', ['aura'], 0);
        const targets = this.enemySpatial.queryRadius(p.x, p.y, radius, this.queryScratch).slice();
        let total = 0;
        for (let i = 0; i < targets.length; i++) {
          total += this.damageEnemy(targets[i], dmg, auraCtx, { noLifesteal: true });
        }
        if (total > 0) this.healPlayer(total * healRatio, false);
      },
      executeLowHpEnemy: (enemyId, thresholdPct) => {
        const e = this.findEnemyById(enemyId);
        if (e && !e.isBoss && e.hp / e.maxHp <= thresholdPct) {
          e.hp = 0;
          this.emit({ type: 'text', x: e.x, y: e.y - e.radius - 18, text: '斩杀!', color: '#48f5ff', size: 17 });
          this.onEnemyKilled(e, createEffectContext('execute', ['lightning'], 0, 2));
        }
      },
      setDrainAuraVisual: (radius) => {
        this.player.drainAuraRadius = Math.max(this.player.drainAuraRadius, radius);
      },
    };
  }

  private buildAIHost(): AIHost {
    const sim = this;
    return {
      get simTime() {
        return sim.simTime;
      },
      get rng() {
        return sim.rng;
      },
      get playerX() {
        return sim.player.x;
      },
      get playerY() {
        return sim.player.y;
      },
      get playerRadius() {
        return sim.player.radius;
      },
      getRoomById: (id) => sim.floor.rooms[id],
      getRoomEnemyCount: (roomId) => sim.enemies.filter((e) => e.roomId === roomId && e.hp > 0).length,
      spawnEnemyProj: (x, y, angle, speed, damage, radius, color) => {
        const pr = sim.enemyProjectiles.acquire();
        if (!pr) return;
        pr.x = x;
        pr.y = y;
        pr.vx = Math.cos(angle) * speed;
        pr.vy = Math.sin(angle) * speed;
        pr.damage = damage;
        pr.radius = radius;
        pr.color = color;
        pr.life = 3.2;
      },
      spawnEnemyBombZone: (x, y, radius, delaySec, damage) => {
        sim.zones.push({ kind: 'enemy_bomb', x, y, radius, life: delaySec, maxLife: delaySec, tick: 0, damage });
      },
      spawnEnemyBeam: (x1, y1, x2, y2, width, color, damage) => {
        // Clip beam cleanly at room walls
        const ang = angleBetween(x1, y1, x2, y2);
        const maxD = dist(x1, y1, x2, y2);
        let ex = x1;
        let ey = y1;
        for (let d = 16; d <= maxD; d += 16) {
          const tx = x1 + Math.cos(ang) * d;
          const ty = y1 + Math.sin(ang) * d;
          if (sim.floor.grid.isSolidWorld(tx, ty)) break;
          ex = tx;
          ey = ty;
        }
        sim.emit({ type: 'beam', x1, y1, x2: ex, y2: ey, width, color, life: 0.06 });
        if (pointToSegDist(sim.player.x, sim.player.y, x1, y1, ex, ey) <= sim.player.radius + width * 0.55) {
          sim.damagePlayer(damage);
        }
      },
      spawnMinionInRoom: (roomId, defId) => {
        const r = sim.floor.rooms[roomId];
        if (r) sim.spawnPortalInRoom(r, defId, false);
      },
      killBomber: (e) => {
        sim.onEnemyKilled(e, createEffectContext('bomber_suicide', ['explosion'], 0, 4));
      },
      playSfx: (name) => sim.emit({ type: 'sfx', name }),
    };
  }
}
