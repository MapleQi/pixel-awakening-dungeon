import { EnemyEntity } from '../ai/brains';
import { ObjectPool, Poolable } from '../core/pool';
import { SeededRNG } from '../core/rng';
import { SpatialHash } from '../core/spatialHash';
import {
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
  GemColor,
  LibraryRunState,
  RpgSaveProfile,
  RunLootTracker,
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
  source?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: number;
  life: number;
}

export type TelegraphStyle = 'impact' | 'summon' | 'whirlwind' | 'aim_burst' | 'ink_wave';

export interface ZoneEntity {
  source?: string;
  kind: 'enemy_bomb' | 'boss_telegraph';
  style?: TelegraphStyle;
  angle?: number;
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
  leavesBurningGround?: boolean;
  burnGroundDuration?: number;
  burnGroundDps?: number;
}

export interface BurningGroundEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickCd: number;
  damagePerTick: number;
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
  gemColor?: GemColor;
  gemTier?: number;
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
  isSummoned?: boolean;
  small?: boolean;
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
  attackSwingTimer: number;
  slam?: { delay: number; angle: number; damage: number; rate: number };
  attackDuration: number;
  attackSwingDir: 1 | -1;
  comboStep: 0 | 1 | 2 | 3;
  comboResetTimer: number;
  lungeVx: number;
  lungeVy: number;
  /** Staff raise-and-charge orb windup before releasing projectile */
  staffChargeTimer: number;
  staffChargeDuration: number;
  staffChargePending: boolean;
  skillCastTimer: number;
  hp: number;
  shield: number;
  invulnTimer: number;
  hurtFlash: number;
  attackCd: number;
  attackCounter: number;
  /** Dash (NOT roll): move-direction sprint, 0.3s invuln, 3.0s CD, afterimage trail */
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  dashTrailTimer: number;
  /** Cooldowns for the 3 fixed progressive skills (8s / 12s / 20s) */
  skillCds: [number, number, number];
  /** Cooldown-based ultimate (45s, NO energy/charge bar!) */
  ultCd: number;
  ultMaxCd: number;
  /** Skill 3 Starlight Frenzy active timer (5s double attack speed & double damage) */
  frenzyTimer: number;
  /** Rate limiter for 0.03s impact hitstop */
  hitstopEmitCd: number;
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

export interface SimContext {
  sceneMode: SceneMode;
  state: SimState;
  simTime: number;
  rng: SeededRNG;

  profile: RpgSaveProfile;
  build: BuildSummary;
  bus: TriggerBus;
  townInteractCd: number;

  town: GeneratedTown | null;
  floor: GeneratedFloor | null;
  libraryRun: LibraryRunState | null;
  currentChapter: ChapterDef;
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
  burningGrounds: BurningGroundEntity[];
  pickups: PickupEntity[];
  crates: CrateEntity[];
  chests: ChestEntity[];
  shrines: ShrineEntity[];
  spawnPortals: SpawnPortal[];

  runLoot: RunLootTracker | null;
  activeBoss: EnemyEntity | null;

  onProfileMutated?: () => void;
  onTownNpcInteract?: (npcId: TownNpcDef['id']) => void;
  onDungeonSettled?: (outcome: 'victory' | 'defeat' | 'extracted', loot: RunLootTracker) => void;

  nextId(): number;
  nextToastId(): number;
  emit(ev: SimPresentationEvent): void;
  syncBuildFromProfile(preserveHpRatio?: boolean): void;
  findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<number>): EnemyEntity | null;
  countEnemiesByDefId(defId: string): number;
  advanceToNextLibraryFloor(): void;
  interactDungeonExit(): boolean;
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
  damagePlayer(rawDmg: number, source?: string): void;
  healPlayer(amount: number, silent?: boolean): void;
  damageCrate(c: CrateEntity, dmg: number): void;
  onEnemyKilled(e: EnemyEntity, ctx: EffectContext): void;
  finalizeDungeonRun(outcome: 'victory' | 'defeat' | 'extracted'): void;
}
