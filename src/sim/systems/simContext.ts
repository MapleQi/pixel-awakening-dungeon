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
  kind: 'enemy_bomb' | 'boss_telegraph';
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
  attackSwingTimer: number;
  attackDuration: number;
  attackSwingDir: 1 | -1;
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  lungeVx: number;
  lungeVy: number;
  skillCastTimer: number;
  hp: number;
  shield: number;
  /** Gun magazine (12) & reload timer (1.2s, movable, cannot shoot) */
  ammo: number;
  ammoMax: number;
  reloadTimer: number;
  reloadDuration: number;
  /** Staff mana pool (100 max, 10/s regen, 20 cost per shot) */
  mana: number;
  maxMana: number;
  manaWarnCd: number;
  invulnTimer: number;
  hurtFlash: number;
  attackCd: number;
  attackCounter: number;
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  skillCd: number;
  skillMaxCd: number;
  ultCharge: number;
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
}
