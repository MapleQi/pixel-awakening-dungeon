import { EnemyEntity } from '../ai/brains';
import { ObjectPool, Poolable } from '../core/pool';
import { SeededRNG } from '../core/rng';
import { SpatialHash } from '../core/spatialHash';
import {
  Difficulty,
  EffectContext,
  ItemRarity,
  PickupKind,
  ProjectileShape,
  SceneMode,
  SimPresentationEvent,
  SimState,
} from '../core/types';
import {
  BiomeThemeDef,
  BuildSummary,
  ChapterDef,
  GemInstance,
  ItemInstance,
  MechanicId,
  RpgSaveProfile,
  RunLootTracker,
  SpireRunState,
  TownNpcDef,
} from '../rpg/types';
import { TriggerBus } from '../rules/triggerBus';
import { GeneratedFloor } from '../world/dungeonGen';
import { GeneratedTown } from '../world/townGen';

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
  homing: number;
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
  kind: 'enemy_bomb';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  damage: number;
}

export interface GravityWellEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickCd: number;
  damagePerTick: number;
  wardPerTick: number;
}

export interface OrbitalStrikeEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  delay: number;
  maxDelay: number;
  damage: number;
  wardBreak: number;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  materialId?: string;
  item?: ItemInstance;
  gem?: GemInstance;
  rarity?: ItemRarity;
  label?: string;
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

export interface PetRuntime {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  facingLeft: boolean;
  animTimer: number;
  assistCd: number;
  targetPickupId: number | null;
}

export interface PlayerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  facingLeft: boolean;
  animTimer: number;
  recoil: number;
  muzzleFlash: number;
  /** Remaining duration & total duration of active swing animation (drives 60fps 3-hit combo rig). */
  attackSwingTimer: number;
  attackDuration: number;
  attackSwingDir: 1 | -1;
  /** 3-Hit Melee Combo step (0 = Forehand Cleave, 1 = Backhand Sweep, 2 = Heavy Lunge Finisher). */
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  /** Crisp forward combat lunge velocity on melee attacks. */
  lungeVx: number;
  lungeVy: number;
  /** Remaining duration of active skill / ultimate cast pose. */
  skillCastTimer: number;
  hp: number;
  shield: number;
  /** V5 Rolling 1-second lifesteal recovery pool (capped at 12% MaxHP/sec). */
  leechBudget: number;
  invulnTimer: number;
  hurtFlash: number;
  attackCd: number;
  attackCounter: number;
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  /** V5 Active Tactical Skill cooldown state. */
  skillCd: number;
  skillMaxCd: number;
  /** V5 Charged Ultimate gauge (0..100). */
  ultCharge: number;
  /** Active Chronos Domain duration (> 0 slows enemies/bullets 50% & buffs player!). */
  chronosDomainTimer: number;
  chronosDomainX: number;
  chronosDomainY: number;
  potionCd: number;
  orbAngle: number;
  orbPositions: OrbPosition[];
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Shared headless simulation state contract passed cleanly across modular systems
 * (WeaponSystem, CombatSystem, RoomDirector, LootSystem, PetSystem, TownSystem).
 */
export interface SimContext {
  sceneMode: SceneMode;
  state: SimState;
  simTime: number;
  rng: SeededRNG;

  profile: RpgSaveProfile;
  build: BuildSummary;
  bus: TriggerBus;
  activeMechanics: Set<MechanicId>;
  soulOrbCount: number;
  townInteractCd: number;

  town: GeneratedTown | null;
  floor: GeneratedFloor | null;
  spire: SpireRunState | null;
  currentChapter: ChapterDef;
  currentDifficulty: Difficulty;
  currentBiome: BiomeThemeDef;
  currentRoomId: number;
  nearbyTownNpc: TownNpcDef | null;

  player: PlayerState;
  pet: PetRuntime;
  enemies: EnemyEntity[];
  enemyGrid: SpatialHash<EnemyEntity>;
  playerProjs: ObjectPool<PlayerProjectile>;
  enemyProjs: ObjectPool<EnemyProjectile>;
  zones: ZoneEntity[];
  gravityWells: GravityWellEntity[];
  orbitalStrikes: OrbitalStrikeEntity[];
  pickups: PickupEntity[];
  crates: CrateEntity[];
  chests: ChestEntity[];
  shrines: ShrineEntity[];
  spawnPortals: SpawnPortal[];

  runLoot: RunLootTracker | null;
  activeBoss: EnemyEntity | null;
  bossClearTimer: number;

  onProfileMutated?: () => void;
  onTownNpcInteract?: (npcId: TownNpcDef['id']) => void;
  onDungeonSettled?: (outcome: 'victory' | 'defeat' | 'extracted', loot: RunLootTracker) => void;
  onSpireChoiceReady?: () => void;

  nextId(): number;
  nextToastId(): number;
  spawnArenaChest(x: number, y: number): void;
  replenishArenaCrates(): void;
  emit(ev: SimPresentationEvent): void;
  syncBuildFromProfile(preserveHpRatio?: boolean): void;
  findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<number>): EnemyEntity | null;
  getRoomEnemyCount(roomId: number): number;
  spawnPlayerProj(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    shape: ProjectileShape,
    color: number,
    pierce: number,
    radius: number,
    explosive: number,
    ctx: EffectContext,
    life?: number,
    homing?: number
  ): void;
  damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    ctx: EffectContext,
    canCrit: boolean,
    srcX: number,
    srcY: number,
    wardBreakAmt?: number
  ): number;
  damagePlayer(rawDmg: number): void;
  healPlayer(amount: number, silent?: boolean): void;
  damageCrate(c: CrateEntity, dmg: number): void;
  onEnemyKilled(e: EnemyEntity, ctx: EffectContext): void;
  finalizeDungeonRun(outcome: 'victory' | 'defeat' | 'extracted'): void;
  firePiercingBeam(angle: number, dmg: number, color: number, ctx: EffectContext): void;
}
