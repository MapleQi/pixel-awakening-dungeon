import { ACADEMY_BIOMES, AcademyBiomeTheme, getChapterDef, MATERIALS } from '../content/acts/act1_academy';
import { GEM_SPECS } from '../content/crafting/crafting';
import { ENEMIES } from '../content/enemies';
import { BASE_HERO } from '../content/hero';
import { MECHANIC_RUNES, RARITY_META } from '../content/items/items';
import { AIHost, EnemyEntity, stepEnemyBrain } from './ai/brains';
import { ObjectPool, Poolable } from './core/pool';
import { SeededRNG } from './core/rng';
import { SpatialHash } from './core/spatialHash';
import {
  childEffectContext,
  createEffectContext,
  Difficulty,
  EffectContext,
  InputState,
  ItemRarity,
  PickupKind,
  ProjectileShape,
  SceneMode,
  SimPresentationEvent,
  SimState,
  WeaponArchetype,
} from './core/types';
import { computeCharacterBuild } from './rpg/buildCalculator';
import { rollDungeonEquipDrop, rollDungeonGemOrRune } from './rpg/itemFactory';
import { grantProfileXp, syncAchievementTitles } from './rpg/progression';
import {
  BuildSummary,
  ChapterDef,
  GemInstance,
  ItemInstance,
  MechanicId,
  RpgSaveProfile,
  RunLootTracker,
  TownNpcDef,
} from './rpg/types';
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
import { TILE_SIZE, TileGrid, TileType } from './world/tileGrid';
import { generateAcademyTown, GeneratedTown } from './world/townGen';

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
  facingLeft: boolean;
  animTimer: number;
  assistCd: number;
  targetPickupId: number | null;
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
  attackCounter: number;
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  potionCd: number;
  orbAngle: number;
  orbPositions: OrbPosition[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export class GameSimulation implements AIHost {
  sceneMode: SceneMode = 'title';
  state: SimState = 'title';
  simTime = 0;
  rng: SeededRNG;

  profile: RpgSaveProfile;
  build: BuildSummary;
  stats: StatPipeline;
  bus = new TriggerBus();

  // Worlds
  town: GeneratedTown | null = null;
  floor: GeneratedFloor | null = null;
  currentChapter: ChapterDef = getChapterDef(1);
  currentDifficulty: Difficulty = 'normal';
  currentBiome: AcademyBiomeTheme = ACADEMY_BIOMES.library_cellar;
  currentRoomId = 0;
  nearbyTownNpc: TownNpcDef | null = null;

  // Entities
  player: PlayerState;
  pet: PetRuntime = { x: 0, y: 0, facingLeft: false, animTimer: 0, assistCd: 1.5, targetPickupId: null };
  enemies: EnemyEntity[] = [];
  enemyGrid = new SpatialHash<EnemyEntity>(96);
  playerProjs: ObjectPool<PlayerProjectile>;
  enemyProjs: ObjectPool<EnemyProjectile>;
  zones: ZoneEntity[] = [];
  pickups: PickupEntity[] = [];
  crates: CrateEntity[] = [];
  chests: ChestEntity[] = [];
  shrines: ShrineEntity[] = [];
  spawnPortals: SpawnPortal[] = [];

  runLoot: RunLootTracker | null = null;
  activeBoss: EnemyEntity | null = null;
  bossClearTimer = -1;

  // Presentation & Callbacks
  events: SimPresentationEvent[] = [];
  onProfileMutated?: () => void;
  onTownNpcInteract?: (npcId: TownNpcDef['id']) => void;
  onDungeonSettled?: (outcome: 'victory' | 'defeat' | 'extracted', loot: RunLootTracker) => void;

  private nextEntityId = 1;
  private toastSeq = 1;
  private activeMechanics = new Set<MechanicId>();
  private soulOrbCount = 0;
  private townInteractCd = 0;

  setInteractCooldown(sec: number): void {
    this.townInteractCd = Math.max(this.townInteractCd, sec);
  }

  constructor(profile: RpgSaveProfile, seed = 20261225) {
    this.rng = new SeededRNG(seed);
    this.profile = profile;
    this.build = computeCharacterBuild(profile);
    this.stats = new StatPipeline({ ...this.build.stats });
    this.player = this.createInitialPlayer();

    this.playerProjs = new ObjectPool<PlayerProjectile>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 6,
        shape: 'bullet',
        damage: 10,
        color: 0x38bdf8,
        life: 0,
        pierce: 0,
        homing: 0,
        explosive: 0,
        ctx: createEffectContext('init', ['primary']),
        hitIds: new Set<number>(),
        trail: [],
      }),
      180
    );

    this.enemyProjs = new ObjectPool<EnemyProjectile>(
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
      220
    );
  }

  get playerX(): number {
    return this.player.x;
  }
  get playerY(): number {
    return this.player.y;
  }
  get playerRadius(): number {
    return this.player.radius;
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: 560,
      y: 380,
      vx: 0,
      vy: 0,
      radius: 15,
      aimAngle: 0,
      facingLeft: false,
      animTimer: 0,
      recoil: 0,
      muzzleFlash: 0,
      hp: this.build.stats.maxHp,
      shield: 0,
      invulnTimer: 0,
      hurtFlash: 0,
      attackCd: 0,
      attackCounter: 0,
      dashCd: 0,
      dashTime: 0,
      dashDirX: 1,
      dashDirY: 0,
      potionCd: 0,
      orbAngle: 0,
      orbPositions: [],
    };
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

  /**
   * Recomputes stats, Combat Power, and TriggerBus mechanic hooks directly from the live RpgSaveProfile.
   */
  syncBuildFromProfile(preserveHpRatio = true): void {
    const oldMax = Math.max(1, this.build.stats.maxHp);
    const ratio = preserveHpRatio ? clamp(this.player.hp / oldMax, 0.05, 1) : 1;

    this.build = computeCharacterBuild(this.profile);
    this.stats = new StatPipeline({ ...this.build.stats });
    this.activeMechanics = new Set(this.build.activeMechanics);
    this.player.hp = preserveHpRatio ? Math.min(this.build.stats.maxHp, Math.max(1, this.build.stats.maxHp * ratio)) : this.build.stats.maxHp;

    this.registerMechanicHooks();
  }

  private registerMechanicHooks(): void {
    this.bus.clear();
    this.soulOrbCount = this.activeMechanics.has('mech_soul_orbs') ? 3 : 0;

    // Chain Lightning rune/set
    if (this.activeMechanics.has('mech_chain_lightning')) {
      this.bus.register({
        id: 'rune_chain_lightning',
        sourceId: 'mech',
        event: 'OnHit',
        icdSec: 0.16,
        handler: (p) => {
          if (p.ctx.procCoeff <= 0 || !this.rng.chance(0.45)) return;
          const insMult = 1 + this.profile.allocated.ins * 0.025;
          this.triggerChainLightning(
            p.enemyId,
            this.build.stats.damage * 0.65 * insMult,
            3,
            childEffectContext(p.ctx, 'mech_chain_lightning', ['lightning'], 0)
          );
        },
      });
    }

    // Explosive Burst rune/set
    if (this.activeMechanics.has('mech_explosive_burst')) {
      this.bus.register({
        id: 'rune_explosive_kill',
        sourceId: 'mech',
        event: 'OnKill',
        icdSec: 0.08,
        handler: (p) => {
          this.triggerExplosion(
            p.x,
            p.y,
            96,
            this.build.stats.damage * 0.85,
            0xf97316,
            childEffectContext(p.ctx, 'mech_explosive_burst', ['explosion'], 0)
          );
        },
      });
      this.bus.register({
        id: 'rune_explosive_crit',
        sourceId: 'mech',
        event: 'OnCrit',
        icdSec: 0.35,
        handler: (p) => {
          this.triggerExplosion(
            p.x,
            p.y,
            84,
            this.build.stats.damage * 0.65,
            0xf97316,
            childEffectContext(p.ctx, 'mech_explosive_burst', ['explosion'], 0)
          );
        },
      });
    }

    // Crit Nova trait
    if (this.activeMechanics.has('mech_crit_nova')) {
      this.bus.register({
        id: 'trait_crit_nova',
        sourceId: 'mech',
        event: 'OnCrit',
        icdSec: 0.45,
        handler: (p) => {
          this.triggerExplosion(
            p.x,
            p.y,
            102,
            this.build.stats.damage * 0.72,
            0x38bdf8,
            childEffectContext(p.ctx, 'mech_crit_nova', ['explosion'], 0)
          );
        },
      });
    }

    // Titan Thorns rune/trait
    if (this.activeMechanics.has('mech_titan_thorns')) {
      this.bus.register({
        id: 'rune_titan_thorns',
        sourceId: 'mech',
        event: 'OnDamaged',
        icdSec: 0.55,
        handler: (p) => {
          this.player.shield = Math.min(this.build.stats.maxHp * 0.65, this.player.shield + this.build.stats.maxHp * 0.12);
          this.triggerExplosion(
            this.player.x,
            this.player.y,
            150,
            this.build.stats.maxHp * 0.35 + this.build.stats.damage * 0.8,
            0x10b981,
            childEffectContext(p.ctx, 'mech_titan_thorns', ['thorns'], 0)
          );
        },
      });
    }

    // Overclock piercing beam every 5 attacks
    if (this.activeMechanics.has('mech_overclock')) {
      this.bus.register({
        id: 'rune_overclock_beam',
        sourceId: 'mech',
        event: 'OnAttack',
        icdSec: 0.25,
        handler: (p) => {
          if (p.attackIndex % 5 !== 0) return;
          this.firePiercingBeam(
            p.aimAngle,
            this.build.stats.damage * 1.45,
            0xfacc15,
            childEffectContext(p.ctx, 'mech_overclock', ['laser'], 0)
          );
        },
      });
    }

    // Dash Echo 4pc Chronos / legendary trait
    if (this.activeMechanics.has('mech_dash_echo')) {
      this.bus.register({
        id: 'rune_dash_echo',
        sourceId: 'mech',
        event: 'OnDash',
        icdSec: 0.4,
        handler: (p) => {
          this.player.shield = Math.min(this.build.stats.maxHp * 0.7, this.player.shield + this.build.stats.maxHp * 0.18);
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            this.spawnPlayerProj(
              p.startX,
              p.startY,
              ang,
              640,
              this.build.stats.damage * 0.72,
              'star_orb',
              0x818cf8,
              0,
              6.5,
              0,
              childEffectContext(p.ctx, 'mech_dash_echo', ['proc'], 0)
            );
          }
        },
      });
    }
  }

  // ==================== SCENE TRANSITIONS ====================
  enterTown(): void {
    this.clearCombatEntities();
    this.sceneMode = 'town';
    this.state = 'town';
    this.floor = null;
    this.runLoot = null;
    this.activeBoss = null;
    this.bossClearTimer = -1;

    this.town = generateAcademyTown();
    this.syncBuildFromProfile(false);
    this.player.x = this.town.spawnX;
    this.player.y = this.town.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.shield = 0;
    this.player.potionCd = 0;
    this.player.dashCd = 0;
    this.pet.x = this.player.x - 36;
    this.pet.y = this.player.y + 18;
    this.nearbyTownNpc = null;

    this.emit({ type: 'bgm', mode: 'town' });
  }

  startDungeon(chapterIndex: number, difficulty: Difficulty, seed?: number): void {
    this.clearCombatEntities();
    this.town = null;
    this.currentChapter = getChapterDef(chapterIndex);
    this.currentDifficulty = difficulty;
    this.currentBiome = ACADEMY_BIOMES[this.currentChapter.biomeId];
    this.sceneMode = 'dungeon';
    this.state = 'dungeon_playing';
    this.bossClearTimer = -1;

    const runSeed = seed ?? ((Date.now() ^ Math.imul(chapterIndex, 0x9e3779b1)) >>> 0);
    this.rng = new SeededRNG(runSeed);
    this.floor = generateDungeonFloor(chapterIndex, runSeed);
    this.syncBuildFromProfile(false);

    const startRoom = this.floor.rooms[this.floor.startRoomId];
    this.currentRoomId = startRoom.id;
    this.player.x = startRoom.cx;
    this.player.y = startRoom.cy;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.shield = 0;
    this.player.invulnTimer = 0.8;
    this.player.dashCd = 0;
    this.player.potionCd = 0;
    this.pet.x = this.player.x - 34;
    this.pet.y = this.player.y + 18;
    this.pet.targetPickupId = null;

    for (const c of this.floor.crateSpawns) {
      this.crates.push({
        id: this.nextEntityId++,
        roomId: c.roomId,
        x: c.x,
        y: c.y,
        hp: 28 * this.currentChapter.enemyHpMult[difficulty],
        radius: 17,
        hitFlash: 0,
      });
    }

    for (const r of this.floor.rooms) {
      if (r.type === 'treasure') {
        this.chests.push({ id: this.nextEntityId++, roomId: r.id, x: r.cx, y: r.cy, opened: false, bob: 0 });
      } else if (r.type === 'shrine') {
        this.shrines.push({ roomId: r.id, x: r.cx, y: r.cy, used: false });
      }
    }

    this.runLoot = {
      chapterIndex,
      difficulty,
      xpGained: 0,
      levelsGained: 0,
      creditsCollected: 0,
      materialsCollected: {},
      itemsCollected: [],
      gemsCollected: [],
      kills: 0,
      bossDefeated: false,
      extractedCleanly: false,
      lostCredits: 0,
      lostMaterials: {},
      recentToasts: [],
    };

    this.emit({ type: 'bgm', mode: 'battle' });
    this.emit({
      type: 'notice',
      text: `⚔️ 目标：深入清理异象并击败【${this.currentChapter.bossName}】`,
      kind: 'wave',
    });
  }

  private clearCombatEntities(): void {
    this.enemies.length = 0;
    this.playerProjs.releaseAll();
    this.enemyProjs.releaseAll();
    this.zones.length = 0;
    this.pickups.length = 0;
    this.crates.length = 0;
    this.chests.length = 0;
    this.shrines.length = 0;
    this.spawnPortals.length = 0;
    this.activeBoss = null;
  }

  canSafeExtract(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing' || !this.floor) return false;
    const room = this.floor.rooms[this.currentRoomId];
    return Boolean(room && room.state !== 'locked' && this.spawnPortals.length === 0);
  }

  extractFromDungeon(): boolean {
    if (!this.canSafeExtract() || !this.runLoot) return false;
    this.finalizeDungeonRun('extracted');
    return true;
  }

  private finalizeDungeonRun(outcome: 'victory' | 'defeat' | 'extracted'): void {
    if (!this.runLoot) return;
    const loot = this.runLoot;

    if (outcome === 'victory' || outcome === 'extracted') {
      loot.extractedCleanly = true;
      loot.bossDefeated = outcome === 'victory';
      this.profile.credits += loot.creditsCollected;
      for (const [m, qty] of Object.entries(loot.materialsCollected)) {
        this.profile.materials[m] = (this.profile.materials[m] ?? 0) + qty;
      }
      if (outcome === 'victory') {
        this.profile.stats.runsCompleted += 1;
        const key = `ch${loot.chapterIndex}`;
        const list = this.profile.clearedChapters[key] ?? [];
        if (!list.includes(loot.difficulty)) list.push(loot.difficulty);
        this.profile.clearedChapters[key] = list;
      } else {
        this.profile.stats.runsExtracted += 1;
      }
      this.state = outcome === 'victory' ? 'dungeon_victory' : 'dungeon_extracted';
    } else {
      // Light-Hardcore Defeat Rule (Option 2):
      // 100% XP & 100% picked-up Equipment/Gems are preserved!
      // Only 30% of unextracted run Credits & common Materials are lost during emergency teleport.
      loot.extractedCleanly = false;
      this.profile.stats.runsDefeated += 1;
      const lostCredits = Math.floor(loot.creditsCollected * 0.3);
      const keptCredits = loot.creditsCollected - lostCredits;
      loot.lostCredits = lostCredits;
      this.profile.credits += keptCredits;

      const bossCores = new Set(['core_ch1', 'core_ch2', 'core_ch3', 'core_ch4']);
      for (const [m, qty] of Object.entries(loot.materialsCollected)) {
        if (bossCores.has(m)) {
          this.profile.materials[m] = (this.profile.materials[m] ?? 0) + qty;
        } else {
          const lost = Math.floor(qty * 0.3);
          loot.lostMaterials[m] = lost;
          this.profile.materials[m] = (this.profile.materials[m] ?? 0) + (qty - lost);
        }
      }
      this.state = 'dungeon_defeat';
    }

    syncAchievementTitles(this.profile);
    this.syncBuildFromProfile(true);
    this.onProfileMutated?.();
    this.onDungeonSettled?.(outcome, loot);
    this.emit({ type: 'bgm', mode: 'idle' });
    this.emit({ type: 'sfx', name: outcome === 'defeat' ? 'hurt' : 'victory' });
  }

  private pushLootToast(text: string, color: string): void {
    if (!this.runLoot) return;
    this.runLoot.recentToasts.unshift({ id: this.toastSeq++, text, color });
    if (this.runLoot.recentToasts.length > 5) this.runLoot.recentToasts.pop();
  }

  // ==================== MAIN FIXED-TIMESTEP LOOP ====================
  step(dt: number, input: InputState): void {
    if (this.state === 'town') {
      this.stepTown(dt, input);
      return;
    }
    if (this.state !== 'dungeon_playing' || !this.floor) return;

    this.simTime += dt;
    this.bus.resetTickBudget(this.simTime);

    this.stepPlayerDungeon(dt, input);
    this.stepPet(dt, true);
    this.stepRoomProgression(dt);
    this.stepSpawnPortals(dt);
    this.stepEnemies(dt);
    this.stepPlayerProjectiles(dt);
    this.stepEnemyProjectiles(dt);
    this.stepZones(dt);
    this.stepPickups(dt);
    this.stepCratesAndProps(dt, input);

    if (this.bossClearTimer > 0) {
      this.bossClearTimer -= dt;
      // Gently pull all remaining Boss room drops toward player so nothing is missed!
      for (const pk of this.pickups) {
        const ang = Math.atan2(this.player.y - pk.y, this.player.x - pk.x);
        pk.x += Math.cos(ang) * 520 * dt;
        pk.y += Math.sin(ang) * 520 * dt;
      }
      if (this.bossClearTimer <= 0) {
        this.finalizeDungeonRun('victory');
      }
    }
  }

  private stepTown(dt: number, input: InputState): void {
    if (!this.town) return;
    this.simTime += dt;
    const p = this.player;
    const spd = this.build.stats.moveSpeed;
    const mag = Math.hypot(input.moveX, input.moveY);
    if (mag > 0.05) {
      p.vx = (input.moveX / mag) * spd;
      p.vy = (input.moveY / mag) * spd;
      p.facingLeft = p.vx < -10;
      p.animTimer += dt * 7;
    } else {
      p.vx = 0;
      p.vy = 0;
      p.animTimer += dt * 2.2;
    }

    const res = this.town.grid.resolveCircleMove(p.x, p.y, p.vx * dt, p.vy * dt, p.radius);
    p.x = res.x;
    p.y = res.y;

    this.stepPet(dt, false);

    // Detect closest NPC within interaction radius
    let closest: TownNpcDef | null = null;
    let bestD = 92;
    for (const npc of this.town.npcs) {
      const nx = (npc.tileX + 0.5) * TILE_SIZE;
      const ny = (npc.tileY + 0.5) * TILE_SIZE;
      const d = dist(p.x, p.y, nx, ny);
      if (d < bestD) {
        bestD = d;
        closest = npc;
      }
    }
    this.nearbyTownNpc = closest;
    if (this.townInteractCd > 0) {
      this.townInteractCd = Math.max(0, this.townInteractCd - dt);
    } else if (closest && input.interactPressed) {
      this.townInteractCd = 0.28;
      this.emit({ type: 'sfx', name: 'pickup' });
      this.onTownNpcInteract?.(closest.id);
    }
  }

  private getActiveGrid(): TileGrid | null {
    return this.sceneMode === 'town' ? this.town?.grid ?? null : this.floor?.grid ?? null;
  }

  private stepPlayerDungeon(dt: number, input: InputState): void {
    const p = this.player;
    const grid = this.floor!.grid;

    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.potionCd > 0) p.potionCd -= dt;
    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 26);
    if (p.muzzleFlash > 0) p.muzzleFlash -= dt;

    // Health Potion (Q key or mobile potion tap)
    if (input.potionPressed) {
      this.tryUsePotion();
    }

    // Aim calculation: manual joystick dir > smart auto-aim nearest enemy > desktop mouse aim
    if (input.useAimDir && Math.hypot(input.aimDirX, input.aimDirY) > 0.15) {
      p.aimAngle = Math.atan2(input.aimDirY, input.aimDirX);
    } else if (input.smartAutoAim || input.autoFire) {
      const nearest = this.findNearestEnemy(p.x, p.y, 540);
      if (nearest) {
        p.aimAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      } else if (Math.hypot(input.moveX, input.moveY) > 0.1) {
        p.aimAngle = Math.atan2(input.moveY, input.moveX);
      } else if (!input.smartAutoAim) {
        p.aimAngle = Math.atan2(input.aimWorldY - p.y, input.aimWorldX - p.x);
      }
    } else {
      p.aimAngle = Math.atan2(input.aimWorldY - p.y, input.aimWorldX - p.x);
    }
    p.facingLeft = Math.cos(p.aimAngle) < 0;

    // Dash
    if (input.dashPressed && p.dashCd <= 0 && p.dashTime <= 0) {
      const mag = Math.hypot(input.moveX, input.moveY);
      const dx = mag > 0.05 ? input.moveX / mag : Math.cos(p.aimAngle);
      const dy = mag > 0.05 ? input.moveY / mag : Math.sin(p.aimAngle);
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTime = 0.2;
      p.invulnTimer = Math.max(p.invulnTimer, 0.34);
      p.dashCd = this.build.stats.dashCd;
      this.emit({ type: 'sfx', name: 'dash' });
      this.emit({ type: 'afterimage', x: p.x, y: p.y, scale: this.build.stats.scale, flipX: p.facingLeft });
      this.bus.emit('OnDash', {
        startX: p.x,
        startY: p.y,
        dirX: dx,
        dirY: dy,
        ctx: createEffectContext('dash', ['primary'], 0.6),
      });
    }

    // Movement
    let dx = 0;
    let dy = 0;
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      const dashSpd = this.build.stats.moveSpeed * 2.8;
      dx = p.dashDirX * dashSpd * dt;
      dy = p.dashDirY * dashSpd * dt;
      if (Math.random() < 0.55) {
        this.emit({ type: 'afterimage', x: p.x, y: p.y, scale: this.build.stats.scale, flipX: p.facingLeft });
      }
    } else {
      const mag = Math.hypot(input.moveX, input.moveY);
      if (mag > 0.05) {
        const spd = this.build.stats.moveSpeed;
        dx = (input.moveX / mag) * spd * dt;
        dy = (input.moveY / mag) * spd * dt;
        p.animTimer += dt * 7.5;
      } else {
        p.animTimer += dt * 2.2;
      }
    }

    const res = grid.resolveCircleMove(p.x, p.y, dx, dy, p.radius);
    p.x = res.x;
    p.y = res.y;

    // Primary weapon attack
    const wantsFire = input.fireHeld || (input.autoFire && this.enemies.length > 0);
    if (wantsFire && p.attackCd <= 0) {
      this.performWeaponAttack();
    }

    // Orbiting Soul Orbs (if rune or legendary trait active)
    p.orbPositions.length = 0;
    if (this.soulOrbCount > 0) {
      p.orbAngle += dt * 3.8;
      const orbR = 76;
      const orbDmg = this.build.stats.damage * (0.62 + this.profile.allocated.ins * 0.015);
      for (let i = 0; i < this.soulOrbCount; i++) {
        const ang = p.orbAngle + (i / this.soulOrbCount) * Math.PI * 2;
        const ox = p.x + Math.cos(ang) * orbR;
        const oy = p.y + Math.sin(ang) * orbR;
        p.orbPositions.push({ x: ox, y: oy, angle: ang });

        const hits = this.enemyGrid.queryRadius(ox, oy, 26);
        for (const e of hits) {
          if (e.hp <= 0 || e.orbHitCd > 0) continue;
          e.orbHitCd = 0.28;
          const dealt = this.damageEnemy(e, orbDmg, createEffectContext('mech_soul_orbs', ['orb'], 0.35), false, ox, oy);
          if (dealt > 0) this.healPlayer(dealt * 0.18, true);
        }
      }
    }
  }

  tryUsePotion(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing') return false;
    if (this.player.potionCd > 0 || this.profile.potions <= 0) return false;
    if (this.player.hp >= this.build.stats.maxHp - 1) return false;

    this.profile.potions -= 1;
    this.player.potionCd = 5.5;
    const healAmt = this.build.stats.maxHp * 0.45;
    this.healPlayer(healAmt, false);
    this.emit({ type: 'sfx', name: 'heal' });
    this.emit({ type: 'burst', x: this.player.x, y: this.player.y, color: 0x4ade80, count: 16, speed: 150 });
    this.onProfileMutated?.();
    return true;
  }

  private performWeaponAttack(): void {
    const p = this.player;
    const arch: WeaponArchetype = this.build.weaponArchetype;
    const atkSpd = Math.max(0.25, this.build.stats.attackSpeed);
    const baseDmg = this.build.stats.damage;
    const hasMulti = this.activeMechanics.has('mech_multishot');

    p.attackCounter += 1;
    p.recoil = 7;
    p.muzzleFlash = 0.06;

    const ctx = createEffectContext(`weapon_${arch}`, ['primary'], 1.0);

    if (arch === 'pen_blade') {
      // Sweeping melee-mid starlight blade cleave + short piercing wave!
      p.attackCd = 0.34 / atkSpd;
      const slashRadius = hasMulti ? 148 : 126;
      const slashArc = hasMulti ? 2.45 : 1.95;
      this.emit({ type: 'sfx', name: 'shoot' });
      this.emit({
        type: 'slash',
        x: p.x,
        y: p.y,
        angle: p.aimAngle,
        radius: slashRadius,
        arc: slashArc,
        color: 0x38bdf8,
        life: 0.16,
      });

      // Cleave all enemies inside front arc
      const nearby = this.enemyGrid.queryRadius(p.x, p.y, slashRadius + 24);
      for (const e of nearby) {
        if (e.hp <= 0) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d > slashRadius + e.radius) continue;
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        const diff = Math.abs(Math.atan2(Math.sin(ang - p.aimAngle), Math.cos(ang - p.aimAngle)));
        if (diff <= slashArc * 0.55 || d < 40) {
          this.damageEnemy(e, baseDmg * 1.15, createEffectContext('pen_blade', ['primary', 'slash'], 1.0), true, p.x, p.y);
        }
      }
      // Also hit crates inside arc
      for (const c of this.crates) {
        if (c.hp <= 0) continue;
        if (dist(p.x, p.y, c.x, c.y) <= slashRadius + c.radius) {
          this.damageCrate(c, baseDmg);
        }
      }

      // Send forward starlight crescent wave(s)
      const waveAngles = hasMulti ? [p.aimAngle - 0.24, p.aimAngle, p.aimAngle + 0.24] : [p.aimAngle];
      for (const wa of waveAngles) {
        this.spawnPlayerProj(
          p.x + Math.cos(wa) * 20,
          p.y + Math.sin(wa) * 20,
          wa,
          620,
          baseDmg * 0.65,
          'slash_wave',
          0x67e8f9,
          2,
          10,
          0,
          ctx,
          0.34
        );
      }
    } else if (arch === 'cube_gun') {
      // Crisp high-RPM rapid arcane bolts
      p.attackCd = 0.21 / atkSpd;
      this.emit({ type: 'sfx', name: 'shoot' });
      const offsets = hasMulti ? [-0.14, 0, 0.14] : [0];
      for (const off of offsets) {
        const ang = p.aimAngle + off + this.rng.range(-0.025, 0.025);
        this.spawnPlayerProj(
          p.x + Math.cos(ang) * 20,
          p.y + Math.sin(ang) * 20,
          ang,
          this.build.stats.projectileSpeed,
          baseDmg * (hasMulti ? 0.78 : 1.0),
          'bullet',
          0x38bdf8,
          0,
          6,
          0,
          ctx
        );
      }
    } else if (arch === 'alch_cannon') {
      // Heavy explosive mortar blasts
      p.attackCd = 0.56 / atkSpd;
      this.emit({ type: 'sfx', name: 'explosion' });
      this.emit({ type: 'shake', mag: 3.5 });
      const offsets = hasMulti ? [-0.2, 0, 0.2] : [0];
      for (const off of offsets) {
        const ang = p.aimAngle + off;
        this.spawnPlayerProj(
          p.x + Math.cos(ang) * 22,
          p.y + Math.sin(ang) * 22,
          ang,
          610,
          baseDmg * (hasMulti ? 0.85 : 1.25),
          'rocket',
          0xf97316,
          0,
          9.5,
          96,
          ctx
        );
      }
    } else {
      // Star Staff: piercing + homing arcane starlight orbs
      p.attackCd = 0.3 / atkSpd;
      this.emit({ type: 'sfx', name: 'shoot' });
      const offsets = hasMulti ? [-0.26, 0, 0.26] : [0];
      for (const off of offsets) {
        const ang = p.aimAngle + off;
        this.spawnPlayerProj(
          p.x + Math.cos(ang) * 20,
          p.y + Math.sin(ang) * 20,
          ang,
          660,
          baseDmg * (hasMulti ? 0.8 : 1.05),
          'star_orb',
          0xa78bfa,
          1,
          8,
          0,
          ctx,
          1.3,
          4.8
        );
      }
    }

    this.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx });
  }

  private stepPet(dt: number, inDungeon: boolean): void {
    const petDef = this.build.activePet;
    if (!petDef) return;
    const pet = this.pet;
    pet.animTimer += dt * 6;

    let goalX = this.player.x + (this.player.facingLeft ? 34 : -34);
    let goalY = this.player.y + 18;
    let moveSpeed = 290;

    if (inDungeon) {
      // Dash to pick up nearby loot drops!
      let chosenPickup: PickupEntity | null = null;
      let bestD = 250 + petDef.pickupRadiusBonus;
      for (const pk of this.pickups) {
        if (pk.kind === 'heart' && this.player.hp >= this.build.stats.maxHp - 2) continue;
        const d = dist(this.player.x, this.player.y, pk.x, pk.y);
        if (d < bestD) {
          bestD = d;
          chosenPickup = pk;
        }
      }
      if (chosenPickup) {
        goalX = chosenPickup.x;
        goalY = chosenPickup.y;
        moveSpeed = 430;
        if (dist(pet.x, pet.y, chosenPickup.x, chosenPickup.y) < 28) {
          // Pull drop straight to player
          chosenPickup.x = this.player.x;
          chosenPickup.y = this.player.y;
        }
      }

      // Periodic assist attack
      pet.assistCd -= dt;
      if (pet.assistCd <= 0 && this.enemies.length > 0) {
        const target = this.findNearestEnemy(pet.x, pet.y, 440);
        if (target) {
          pet.assistCd = petDef.assistCooldown;
          const ang = Math.atan2(target.y - pet.y, target.x - pet.x);
          this.spawnPlayerProj(
            pet.x,
            pet.y,
            ang,
            660,
            this.build.stats.damage * petDef.assistDmgMult,
            'star_orb',
            petDef.assistColor,
            0,
            6.5,
            0,
            createEffectContext(`pet_${petDef.id}`, ['pet'], 0.25),
            1.0,
            5.5
          );
        }
      }
    }

    const dx = goalX - pet.x;
    const dy = goalY - pet.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      const step = Math.min(d, moveSpeed * dt);
      pet.x += (dx / d) * step;
      pet.y += (dy / d) * step;
      pet.facingLeft = dx < -4;
    }
  }

  // ==================== ROOMS, SPAWNING & COMBAT ====================
  private stepRoomProgression(_dt: number): void {
    const floor = this.floor!;
    const room = findRoomContaining(floor.rooms, this.player.x, this.player.y, 26);
    if (!room) return;

    this.currentRoomId = room.id;
    room.discovered = true;
    for (const nb of room.neighbors) {
      floor.rooms[nb].discovered = true;
    }

    if (room.state === 'unvisited' && (room.type === 'combat' || room.type === 'boss')) {
      room.state = 'locked';
      setRoomGatesLocked(floor.grid, room, true);
      if (room.type === 'boss') {
        this.emit({ type: 'bgm', mode: 'boss' });
        this.emit({
          type: 'notice',
          text: `⚠ ${this.currentChapter.bossName}：${this.currentChapter.bossIntroLine}`,
          kind: 'boss',
        });
        this.spawnBossForRoom(room);
      } else {
        this.emit({ type: 'notice', text: '异象结界启动！清除房间内怪物', kind: 'room' });
        this.spawnWaveForRoom(room);
      }
    }

    if (room.state === 'locked') {
      const remaining = this.getRoomEnemyCount(room.id) + this.spawnPortals.filter((s) => s.roomId === room.id).length;
      if (remaining === 0) {
        if (room.wavesSpawned < room.wavesTotal) {
          this.spawnWaveForRoom(room);
        } else {
          room.state = 'cleared';
          setRoomGatesLocked(floor.grid, room, false);
          this.emit({ type: 'sfx', name: 'room_clear' });
          this.bus.emit('OnRoomClear', {
            roomId: room.id,
            isBossRoom: room.type === 'boss',
            ctx: createEffectContext('room_clear', ['primary'], 0),
          });
          if (room.type !== 'boss') {
            this.emit({ type: 'notice', text: '房间肃清！结界已解除（可继续深入或安全撤离）', kind: 'room' });
            // Small room clear credit bonus
            this.spawnCreditOrb(room.cx, room.cy, Math.round(12 * this.currentChapter.rewardMult[this.currentDifficulty]));
          }
        }
      }
    }
  }

  private spawnWaveForRoom(room: DungeonRoom): void {
    room.wavesSpawned += 1;
    const ch = this.currentChapter;
    const diff = this.currentDifficulty;
    const count = 4 + Math.min(3, ch.index) + (diff === 'nightmare' ? 2 : diff === 'elite' ? 1 : 0);

    for (let i = 0; i < count; i++) {
      const defId = this.rng.pick(ch.monsterPool);
      const isElite = i === 0 && (diff !== 'normal' || this.rng.chance(0.28));
      const sx = this.rng.range(room.x0 + 70, room.x1 - 70);
      const sy = this.rng.range(room.y0 + 70, room.y1 - 70);
      this.spawnPortals.push({
        roomId: room.id,
        defId,
        x: sx,
        y: sy,
        elite: isElite,
        timer: 0.72,
        maxTimer: 0.72,
        isBoss: false,
        color: isElite ? 0xfacc15 : this.currentBiome.accentGlow,
      });
    }
  }

  private spawnBossForRoom(room: DungeonRoom): void {
    room.wavesSpawned = 1;
    this.spawnPortals.push({
      roomId: room.id,
      defId: this.currentChapter.bossId,
      x: room.cx,
      y: room.cy,
      elite: false,
      timer: 1.05,
      maxTimer: 1.05,
      isBoss: true,
      color: 0xf43f5e,
    });
  }

  private stepSpawnPortals(dt: number): void {
    for (let i = this.spawnPortals.length - 1; i >= 0; i--) {
      const sp = this.spawnPortals[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        this.materializeEnemy(sp.roomId, sp.defId, sp.x, sp.y, sp.elite);
        this.spawnPortals.splice(i, 1);
      }
    }
  }

  private materializeEnemy(roomId: number, defId: string, x: number, y: number, elite: boolean): void {
    const def = ENEMIES[defId] ?? ENEMIES.origami;
    const ch = this.currentChapter;
    const diff = this.currentDifficulty;
    const hpMult = ch.enemyHpMult[diff] * (elite ? 1.85 : 1.0);
    const dmgMult = ch.enemyDmgMult[diff] * (elite ? 1.25 : 1.0);

    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      defId: def.id,
      name: elite ? `精英·${def.name}` : def.name,
      spriteKey: def.spriteKey,
      isBoss: Boolean(def.isBoss),
      elite,
      roomId,
      x,
      y,
      kbX: 0,
      kbY: 0,
      radius: def.radius * (elite ? 1.15 : 1.0),
      scale: def.scale * (elite ? 1.15 : 1.0),
      color: def.bulletColor ?? this.currentBiome.accentGlow,
      hp: Math.round(def.hp * hpMult),
      maxHp: Math.round(def.hp * hpMult),
      speed: def.speed * (diff === 'nightmare' ? 1.12 : 1.0),
      damage: Math.round(def.damage * dmgMult),
      xp: Math.round(def.xp * ch.rewardMult[diff] * (elite ? 2.1 : 1.0)),
      credits: Math.round(def.credits * ch.rewardMult[diff] * (elite ? 2.2 : 1.0)),
      brain: def.brain,
      fireRate: def.brain === 'mage' ? 2.2 : 1.9,
      projSpeed: 300 + ch.index * 16,
      aiTimer: this.rng.range(0.5, 1.3),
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
    if (enemy.isBoss) this.activeBoss = enemy;
    this.emit({ type: 'burst', x, y, color: enemy.isBoss ? 0xf43f5e : 0x38bdf8, count: enemy.isBoss ? 24 : 10, speed: 140 });
  }

  private stepEnemies(dt: number): void {
    const grid = this.floor!.grid;
    this.enemyGrid.clear();
    for (const e of this.enemies) {
      if (e.hp > 0) this.enemyGrid.insert(e);
    }

    const snap = this.enemies.slice();
    for (const e of snap) {
      if (e.hp <= 0) continue;
      e.animTimer += dt * 5;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 5);
      if (e.orbHitCd > 0) e.orbHitCd -= dt;
      if (e.contactCd > 0) e.contactCd -= dt;

      if (e.isBoss && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
        e.phase = 2;
        this.emit({ type: 'shake', mag: 8 });
        this.emit({ type: 'ring', x: e.x, y: e.y, radius: 180, color: 0xf43f5e, life: 0.4 });
        this.emit({ type: 'notice', text: `🔥 ${e.name} 进入狂暴二阶段！`, kind: 'boss' });
      }

      const prevX = e.x;
      const prevY = e.y;
      stepEnemyBrain(e, dt, this);
      const dx = e.x - prevX + e.kbX * dt;
      const dy = e.y - prevY + e.kbY * dt;
      e.kbX *= Math.pow(0.002, dt);
      e.kbY *= Math.pow(0.002, dt);

      const moved = grid.resolveCircleMove(prevX, prevY, dx, dy, e.radius);
      e.x = moved.x;
      e.y = moved.y;

      // Contact damage
      if (e.contactCd <= 0 && dist(e.x, e.y, this.player.x, this.player.y) < e.radius + this.player.radius - 3) {
        e.contactCd = 0.65;
        this.damagePlayer(e.damage);
      }
    }

    // Clean dead
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].hp <= 0) {
        this.enemies.splice(i, 1);
      }
    }
  }

  // ==================== PROJECTILES, DAMAGE & LOOT ====================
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
    life = 1.15,
    homing = 0
  ): void {
    const pr = this.playerProjs.acquire();
    pr.x = x;
    pr.y = y;
    pr.vx = Math.cos(angle) * speed;
    pr.vy = Math.sin(angle) * speed;
    pr.damage = damage;
    pr.shape = shape;
    pr.color = color;
    pr.pierce = pierce;
    pr.radius = radius;
    pr.explosive = explosive;
    pr.ctx = ctx;
    pr.life = life;
    pr.homing = homing;
    pr.hitIds.clear();
    pr.trail.length = 0;
  }

  private stepPlayerProjectiles(dt: number): void {
    const grid = this.floor!.grid;
    const list = this.playerProjs.activeList;
    for (let i = list.length - 1; i >= 0; i--) {
      const pr = list[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.playerProjs.releaseAt(i);
        continue;
      }

      if (pr.homing > 0) {
        const tgt = this.findNearestEnemy(pr.x, pr.y, 380, pr.hitIds);
        if (tgt) {
          const curAng = Math.atan2(pr.vy, pr.vx);
          const wantAng = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const diff = Math.atan2(Math.sin(wantAng - curAng), Math.cos(wantAng - curAng));
          const spd = Math.hypot(pr.vx, pr.vy);
          const nextAng = curAng + clamp(diff, -pr.homing * dt, pr.homing * dt);
          pr.vx = Math.cos(nextAng) * spd;
          pr.vy = Math.sin(nextAng) * spd;
        }
      }

      pr.trail.push({ x: pr.x, y: pr.y });
      if (pr.trail.length > 5) pr.trail.shift();

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (grid.isSolidAtWorld(pr.x, pr.y)) {
        if (pr.explosive > 0) {
          this.triggerExplosion(pr.x, pr.y, pr.explosive, pr.damage * 0.85, pr.color, childEffectContext(pr.ctx, 'explosion', ['explosion'], 0));
        }
        this.emit({ type: 'burst', x: pr.x, y: pr.y, color: pr.color, count: 4, speed: 90 });
        this.playerProjs.releaseAt(i);
        continue;
      }

      // Check crates
      let consumed = false;
      for (const c of this.crates) {
        if (c.hp <= 0) continue;
        if (dist(pr.x, pr.y, c.x, c.y) < c.radius + pr.radius) {
          this.damageCrate(c, pr.damage);
          if (pr.pierce > 0) pr.pierce -= 1;
          else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.playerProjs.releaseAt(i);
        continue;
      }

      // Check enemies
      const near = this.enemyGrid.queryRadius(pr.x, pr.y, pr.radius + 48);
      for (const e of near) {
        if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
        if (dist(pr.x, pr.y, e.x, e.y) <= e.radius + pr.radius) {
          pr.hitIds.add(e.id);
          this.damageEnemy(e, pr.damage, pr.ctx, true, pr.x, pr.y);
          if (pr.explosive > 0) {
            this.triggerExplosion(pr.x, pr.y, pr.explosive, pr.damage * 0.72, pr.color, childEffectContext(pr.ctx, 'explosion', ['explosion'], 0));
          }
          if (pr.pierce > 0) {
            pr.pierce -= 1;
          } else {
            this.playerProjs.releaseAt(i);
            break;
          }
        }
      }
    }
  }

  private stepEnemyProjectiles(dt: number): void {
    const grid = this.floor!.grid;
    const list = this.enemyProjs.activeList;
    for (let i = list.length - 1; i >= 0; i--) {
      const ep = list[i];
      ep.life -= dt;
      if (ep.life <= 0) {
        this.enemyProjs.releaseAt(i);
        continue;
      }
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      if (grid.isSolidAtWorld(ep.x, ep.y)) {
        this.enemyProjs.releaseAt(i);
        continue;
      }
      if (dist(ep.x, ep.y, this.player.x, this.player.y) < ep.radius + this.player.radius - 2) {
        this.damagePlayer(ep.damage);
        this.enemyProjs.releaseAt(i);
      }
    }
  }

  private stepZones(dt: number): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.life <= 0) {
        this.emit({ type: 'ring', x: z.x, y: z.y, radius: z.radius, color: 0xf43f5e, life: 0.25 });
        this.emit({ type: 'sfx', name: 'explosion' });
        if (dist(z.x, z.y, this.player.x, this.player.y) <= z.radius + this.player.radius * 0.6) {
          this.damagePlayer(z.damage);
        }
        this.zones.splice(i, 1);
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    ctx: EffectContext,
    canCrit: boolean,
    srcX: number,
    srcY: number
  ): number {
    if (e.hp <= 0) return 0;
    const isCrit = canCrit && this.rng.chance(this.build.stats.critChance);
    const dmg = Math.max(1, Math.round(rawDmg * (isCrit ? this.build.stats.critMult : 1) * this.rng.range(0.94, 1.06)));

    e.hp -= dmg;
    e.hitFlash = 0.08;
    e.squash = 0.28;
    if (!e.isBoss) {
      const ang = Math.atan2(e.y - srcY, e.x - srcX);
      e.kbX += Math.cos(ang) * 160;
      e.kbY += Math.sin(ang) * 160;
    }

    if (dmg > this.profile.stats.highestHit) this.profile.stats.highestHit = dmg;
    this.emit({
      type: 'text',
      x: e.x + this.rng.range(-10, 10),
      y: e.y - e.radius - 6,
      text: isCrit ? `${dmg}!` : `${dmg}`,
      color: isCrit ? '#fde047' : '#f8fafc',
      size: isCrit ? 19 : 14,
    });
    this.emit({ type: 'sfx', name: isCrit ? 'crit' : 'hit' });

    // Lifesteal
    if (this.build.stats.lifesteal > 0 && ctx.procCoeff > 0) {
      this.healPlayer(dmg * this.build.stats.lifesteal * ctx.procCoeff, true);
    }

    this.bus.emit('OnHit', { enemyId: e.id, damage: dmg, isCrit, x: e.x, y: e.y, ctx });
    if (isCrit) {
      this.bus.emit('OnCrit', { enemyId: e.id, damage: dmg, x: e.x, y: e.y, ctx });
    }

    if (e.hp <= 0) {
      this.onEnemyKilled(e, ctx);
    }
    return dmg;
  }

  private onEnemyKilled(e: EnemyEntity, ctx: EffectContext): void {
    this.profile.stats.totalKills += 1;
    this.profile.bountyKills += 1;
    if (this.runLoot) this.runLoot.kills += 1;

    this.emit({ type: 'burst', x: e.x, y: e.y, color: e.isBoss ? 0xfacc15 : 0x38bdf8, count: e.isBoss ? 40 : 12, speed: e.isBoss ? 260 : 140 });
    this.emit({ type: 'sfx', name: e.isBoss ? 'boss_die' : 'kill' });

    // Drop XP & Credits
    this.spawnPickup('xp', e.x, e.y, e.xp);
    const bonusCred = Math.max(1, Math.round(e.credits * (1 + this.build.creditBonusPct)));
    this.spawnCreditOrb(e.x, e.y, bonusCred);

    const ch = this.currentChapter;
    const diff = this.currentDifficulty;

    if (e.isBoss) {
      this.profile.stats.bossKills += 1;
      this.emit({ type: 'shake', mag: 14 });
      this.emit({ type: 'hitstop', sec: 0.08 });
      this.emit({ type: 'notice', text: `🏆 成功击败【${e.name}】！正在吸取首领战利品……`, kind: 'boss' });

      // Boss loot fountain: guaranteed Boss Core + common materials + Enhance Stones + 2 Equipment drops + Gem/Rune!
      const coreQty = diff === 'nightmare' ? 3 : diff === 'elite' ? 2 : 1;
      this.spawnMaterialPickup(e.x, e.y, ch.bossCoreMaterialId, coreQty);
      this.spawnMaterialPickup(e.x, e.y, ch.commonMaterialId, 3 + ch.index);
      this.spawnMaterialPickup(e.x, e.y, 'enhance_stone', 2 + (diff === 'nightmare' ? 3 : diff === 'elite' ? 1 : 0));

      const dropCount = diff === 'nightmare' ? 3 : 2;
      for (let d = 0; d < dropCount; d++) {
        const item = rollDungeonEquipDrop(ch.index, diff, 'boss', this.rng);
        this.spawnEquipPickup(e.x, e.y, item);
      }
      const gem = rollDungeonGemOrRune(ch.index, diff, true, this.rng);
      this.spawnGemPickup(e.x, e.y, gem);

      this.bossClearTimer = 2.0;
    } else {
      // Regular / Elite material & loot drops (hardcore slow-burn pacing!)
      if (e.elite || this.rng.chance(0.42)) {
        this.spawnMaterialPickup(e.x, e.y, ch.commonMaterialId, e.elite ? 2 : 1);
      }
      if (e.elite || this.rng.chance(0.14)) {
        this.spawnMaterialPickup(e.x, e.y, 'enhance_stone', 1);
      }
      const equipChance = e.elite ? 0.65 : 0.16;
      if (this.rng.chance(equipChance)) {
        const item = rollDungeonEquipDrop(ch.index, diff, e.elite ? 'elite' : 'normal', this.rng);
        this.spawnEquipPickup(e.x, e.y, item);
      }
      if (e.elite && this.rng.chance(0.35)) {
        this.spawnGemPickup(e.x, e.y, rollDungeonGemOrRune(ch.index, diff, false, this.rng));
      }
      if (this.rng.chance(0.08)) {
        this.spawnPickup('heart', e.x, e.y, Math.round(this.build.stats.maxHp * 0.16));
      }
    }

    this.bus.emit('OnKill', {
      enemyId: e.id,
      enemyMaxHp: e.maxHp,
      x: e.x,
      y: e.y,
      isBoss: e.isBoss,
      ctx,
    });
  }

  private damagePlayer(rawDmg: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'dungeon_playing') return;

    const afterArmor = Math.max(1, rawDmg * (1 - clamp(this.build.stats.armor, 0, 0.78)));
    let absorbed = 0;
    let finalDmg = afterArmor;
    if (p.shield > 0) {
      absorbed = Math.min(p.shield, finalDmg);
      p.shield -= absorbed;
      finalDmg -= absorbed;
    }
    p.hp = Math.max(0, p.hp - finalDmg);
    p.invulnTimer = 0.58;
    p.hurtFlash = 0.16;

    this.emit({ type: 'sfx', name: 'hurt' });
    this.emit({ type: 'shake', mag: 7 });
    this.emit({ type: 'text', x: p.x, y: p.y - 26, text: `-${Math.round(finalDmg)}`, color: '#fb7185', size: 17 });
    this.bus.emit('OnDamaged', {
      rawDamage: rawDmg,
      finalDamage: finalDmg,
      absorbedByShield: absorbed,
      ctx: createEffectContext('player_hurt', ['thorns'], 0),
    });

    if (p.hp <= 0) {
      this.finalizeDungeonRun('defeat');
    }
  }

  private healPlayer(amount: number, silent = false): void {
    if (amount <= 0) return;
    const before = this.player.hp;
    this.player.hp = Math.min(this.build.stats.maxHp, this.player.hp + amount);
    const actual = this.player.hp - before;
    if (!silent && actual >= 1) {
      this.emit({ type: 'text', x: this.player.x, y: this.player.y - 24, text: `+${Math.round(actual)}`, color: '#4ade80', size: 15 });
    }
  }

  private triggerExplosion(x: number, y: number, radius: number, dmg: number, color: number, ctx: EffectContext): void {
    this.emit({ type: 'ring', x, y, radius, color, life: 0.25 });
    this.emit({ type: 'burst', x, y, color, count: 14, speed: 180 });
    const hits = this.enemyGrid.queryRadius(x, y, radius);
    for (const e of hits) {
      if (e.hp > 0 && dist(x, y, e.x, e.y) <= radius + e.radius) {
        this.damageEnemy(e, dmg, ctx, false, x, y);
      }
    }
  }

  private triggerChainLightning(startEnemyId: number, dmg: number, jumps: number, ctx: EffectContext): void {
    const start = this.enemies.find((e) => e.id === startEnemyId);
    if (!start) return;
    const hitIds = new Set<number>([start.id]);
    const pts: Array<{ x: number; y: number }> = [{ x: start.x, y: start.y }];
    let curX = start.x;
    let curY = start.y;
    for (let j = 0; j < jumps; j++) {
      const next = this.findNearestEnemy(curX, curY, 260, hitIds);
      if (!next) break;
      hitIds.add(next.id);
      pts.push({ x: next.x, y: next.y });
      this.damageEnemy(next, dmg, ctx, false, curX, curY);
      curX = next.x;
      curY = next.y;
    }
    if (pts.length >= 2) {
      this.emit({ type: 'lightning', points: pts, color: 0xa78bfa, life: 0.18 });
      this.emit({ type: 'sfx', name: 'lightning' });
    }
  }

  private firePiercingBeam(angle: number, dmg: number, color: number, ctx: EffectContext): void {
    const grid = this.floor!.grid;
    const maxLen = 760;
    const step = 16;
    let ex = this.player.x;
    let ey = this.player.y;
    for (let d = 24; d <= maxLen; d += step) {
      const nx = this.player.x + Math.cos(angle) * d;
      const ny = this.player.y + Math.sin(angle) * d;
      if (grid.isSolidAtWorld(nx, ny)) break;
      ex = nx;
      ey = ny;
    }
    this.emit({ type: 'beam', x1: this.player.x, y1: this.player.y, x2: ex, y2: ey, width: 16, color, life: 0.18 });
    this.emit({ type: 'sfx', name: 'laser' });

    const dx = ex - this.player.x;
    const dy = ey - this.player.y;
    const lenSq = Math.max(1, dx * dx + dy * dy);
    for (const e of this.enemies.slice()) {
      if (e.hp <= 0) continue;
      const t = clamp(((e.x - this.player.x) * dx + (e.y - this.player.y) * dy) / lenSq, 0, 1);
      const px = this.player.x + dx * t;
      const py = this.player.y + dy * t;
      if (dist(px, py, e.x, e.y) <= e.radius + 16) {
        this.damageEnemy(e, dmg, ctx, true, this.player.x, this.player.y);
      }
    }
  }

  // ==================== PICKUPS, CRATES, CHESTS & FOUNTAIN ====================
  private spawnPickup(kind: PickupKind, x: number, y: number, value: number): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const spd = this.rng.range(60, 145);
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      value,
      life: 45,
    });
  }

  private spawnCreditOrb(x: number, y: number, amount: number): void {
    this.spawnPickup('credits', x, y, amount);
  }

  private spawnMaterialPickup(x: number, y: number, materialId: string, qty: number): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const spd = this.rng.range(80, 165);
    const def = MATERIALS[materialId];
    this.pickups.push({
      id: this.nextEntityId++,
      kind: 'material',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      value: qty,
      materialId,
      rarity: def?.rarity ?? 'common',
      label: def ? `${def.name}×${qty}` : materialId,
      life: 90,
    });
  }

  private spawnEquipPickup(x: number, y: number, item: ItemInstance): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const spd = this.rng.range(90, 175);
    this.pickups.push({
      id: this.nextEntityId++,
      kind: 'equip',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      value: 1,
      item,
      rarity: item.rarity,
      label: item.name,
      life: 120,
    });
    if (item.rarity === 'epic' || item.rarity === 'legendary') {
      this.emit({ type: 'sfx', name: 'loot_rare' });
      this.emit({
        type: 'notice',
        text: item.rarity === 'legendary' ? `🌟 金光降临！掉落传说【${item.name}】！` : `✨ 紫光闪耀！掉落史诗【${item.name}】！`,
        kind: 'loot',
      });
    }
  }

  private spawnGemPickup(x: number, y: number, gem: GemInstance): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const spd = this.rng.range(85, 160);
    const isRune = gem.kind === 'rune' && gem.runeId;
    const label = isRune
      ? MECHANIC_RUNES[gem.runeId!].name
      : `Lv.${gem.tier ?? 1} ${GEM_SPECS[gem.gemColor ?? 'red'].name}`;
    this.pickups.push({
      id: this.nextEntityId++,
      kind: 'gem',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      value: 1,
      gem,
      rarity: isRune ? 'epic' : 'rare',
      label,
      life: 120,
    });
    if (isRune) {
      this.emit({ type: 'sfx', name: 'loot_rare' });
    }
  }

  private stepPickups(dt: number): void {
    const grid = this.floor!.grid;
    const magRadius = 115 + this.build.pickupRadiusBonus;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      if (Math.hypot(pk.vx, pk.vy) > 4) {
        const res = grid.resolveCircleMove(pk.x, pk.y, pk.vx * dt, pk.vy * dt, 8);
        pk.x = res.x;
        pk.y = res.y;
        pk.vx *= Math.pow(0.01, dt);
        pk.vy *= Math.pow(0.01, dt);
      }

      const d = dist(pk.x, pk.y, this.player.x, this.player.y);
      if (d < magRadius) {
        const ang = Math.atan2(this.player.y - pk.y, this.player.x - pk.x);
        const pullSpd = 460;
        pk.x += Math.cos(ang) * pullSpd * dt;
        pk.y += Math.sin(ang) * pullSpd * dt;
      }

      if (d < 26) {
        this.collectPickup(pk);
        this.pickups.splice(i, 1);
      }
    }
  }

  private collectPickup(pk: PickupEntity): void {
    if (pk.kind === 'xp') {
      const res = grantProfileXp(this.profile, pk.value);
      if (this.runLoot) {
        this.runLoot.xpGained += pk.value;
        this.runLoot.levelsGained += res.levelsGained;
      }
      if (res.levelsGained > 0) {
        this.syncBuildFromProfile(false); // Full heal on level-up!
        this.emit({ type: 'sfx', name: 'levelup' });
        this.emit({ type: 'ring', x: this.player.x, y: this.player.y, radius: 130, color: 0xfde047, life: 0.4 });
        this.emit({
          type: 'notice',
          text: `🎉 升级至 Lv.${this.profile.level}！获得 +${res.levelsGained * 5} 自由属性点（生命已补满）`,
          kind: 'levelup',
        });
        this.onProfileMutated?.();
      }
    } else if (pk.kind === 'credits') {
      if (this.runLoot) this.runLoot.creditsCollected += pk.value;
      this.emit({ type: 'sfx', name: 'pickup' });
      this.emit({ type: 'text', x: this.player.x, y: this.player.y - 22, text: `+${pk.value} 币`, color: '#fde047', size: 13 });
    } else if (pk.kind === 'material' && pk.materialId) {
      if (this.runLoot) {
        this.runLoot.materialsCollected[pk.materialId] =
          (this.runLoot.materialsCollected[pk.materialId] ?? 0) + pk.value;
      }
      this.emit({ type: 'sfx', name: 'pickup' });
      const def = MATERIALS[pk.materialId];
      this.pushLootToast(`获得材料 ${def?.name ?? pk.materialId} ×${pk.value}`, RARITY_META[def?.rarity ?? 'common'].color);
    } else if (pk.kind === 'equip' && pk.item) {
      // Equipment goes directly into safe inventory (100% preserved even on defeat!)
      if (this.profile.inventory.length < 80) {
        this.profile.inventory.unshift(pk.item);
      }
      if (pk.item.rarity === 'legendary') this.profile.stats.legendariesFound += 1;
      if (this.runLoot) this.runLoot.itemsCollected.push(pk.item);
      const col = RARITY_META[pk.item.rarity].color;
      this.emit({ type: 'sfx', name: pk.item.rarity === 'epic' || pk.item.rarity === 'legendary' ? 'loot_rare' : 'pickup' });
      this.pushLootToast(`拾取 [${RARITY_META[pk.item.rarity].name}] ${pk.item.name}`, col);
      this.onProfileMutated?.();
    } else if (pk.kind === 'gem' && pk.gem) {
      this.profile.gems.unshift(pk.gem);
      if (this.runLoot) this.runLoot.gemsCollected.push(pk.gem);
      this.emit({ type: 'sfx', name: 'loot_rare' });
      this.pushLootToast(`拾取 ${pk.label ?? '星辉宝石'}`, pk.gem.kind === 'rune' ? '#c084fc' : '#38bdf8');
      this.onProfileMutated?.();
    } else if (pk.kind === 'heart') {
      this.healPlayer(pk.value, false);
      this.emit({ type: 'sfx', name: 'heal' });
    }
  }

  private damageCrate(c: CrateEntity, dmg: number): void {
    c.hp -= dmg;
    c.hitFlash = 0.08;
    if (c.hp <= 0) {
      this.emit({ type: 'burst', x: c.x, y: c.y, color: 0xd97706, count: 10, speed: 120 });
      this.emit({ type: 'sfx', name: 'kill' });
      this.spawnCreditOrb(c.x, c.y, Math.round(10 * this.currentChapter.rewardMult[this.currentDifficulty]));
      if (this.rng.chance(0.45)) {
        this.spawnMaterialPickup(c.x, c.y, this.currentChapter.commonMaterialId, 1);
      }
      if (this.rng.chance(0.28)) {
        this.spawnPickup('heart', c.x, c.y, Math.round(this.build.stats.maxHp * 0.2));
      }
    }
  }

  private stepCratesAndProps(dt: number, input: InputState): void {
    for (let i = this.crates.length - 1; i >= 0; i--) {
      if (this.crates[i].hitFlash > 0) this.crates[i].hitFlash -= dt;
      if (this.crates[i].hp <= 0) this.crates.splice(i, 1);
    }

    for (const ch of this.chests) {
      ch.bob += dt * 3;
      if (!ch.opened && dist(this.player.x, this.player.y, ch.x, ch.y) < 58) {
        ch.opened = true;
        this.emit({ type: 'sfx', name: 'loot_rare' });
        this.emit({ type: 'burst', x: ch.x, y: ch.y, color: 0xfacc15, count: 22, speed: 170 });
        this.spawnCreditOrb(ch.x, ch.y, Math.round(35 * this.currentChapter.rewardMult[this.currentDifficulty]));
        this.spawnMaterialPickup(ch.x, ch.y, this.currentChapter.commonMaterialId, 2);
        this.spawnMaterialPickup(ch.x, ch.y, 'enhance_stone', 1);
        const item = rollDungeonEquipDrop(this.currentChapter.index, this.currentDifficulty, 'chest', this.rng);
        this.spawnEquipPickup(ch.x, ch.y, item);
        if (this.rng.chance(0.55)) {
          this.spawnGemPickup(ch.x, ch.y, rollDungeonGemOrRune(this.currentChapter.index, this.currentDifficulty, false, this.rng));
        }
      }
    }

    for (const sh of this.shrines) {
      if (!sh.used && dist(this.player.x, this.player.y, sh.x, sh.y) < 62 && input.interactPressed) {
        sh.used = true;
        this.player.hp = this.build.stats.maxHp;
        this.player.shield = Math.min(this.build.stats.maxHp * 0.5, this.player.shield + this.build.stats.maxHp * 0.35);
        this.emit({ type: 'sfx', name: 'heal' });
        this.emit({ type: 'ring', x: sh.x, y: sh.y, radius: 110, color: 0x38bdf8, life: 0.35 });
        this.emit({ type: 'notice', text: '✨ 饮用学院星泉：生命已完全恢复并获 35% 护盾！', kind: 'room' });
      }
    }
  }

  getNearbyDungeonInteractLabel(): string | null {
    if (this.sceneMode !== 'dungeon') return null;
    for (const sh of this.shrines) {
      if (!sh.used && dist(this.player.x, this.player.y, sh.x, sh.y) < 75) {
        return '饮用星泉回复';
      }
    }
    return null;
  }

  private findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<number>): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      if (e.hp <= 0 || exclude?.has(e.id)) continue;
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  // ==================== AIHost Implementation ====================
  getRoomById(id: number): DungeonRoom | undefined {
    return this.floor?.rooms[id];
  }

  getRoomEnemyCount(roomId: number): number {
    let n = 0;
    for (const e of this.enemies) if (e.hp > 0 && e.roomId === roomId) n++;
    return n;
  }

  spawnEnemyProj(x: number, y: number, angle: number, speed: number, damage: number, radius: number, color: number): void {
    const ep = this.enemyProjs.acquire();
    ep.x = x;
    ep.y = y;
    ep.vx = Math.cos(angle) * speed;
    ep.vy = Math.sin(angle) * speed;
    ep.damage = damage;
    ep.radius = radius;
    ep.color = color;
    ep.life = 3.2;
  }

  spawnEnemyBombZone(x: number, y: number, radius: number, delaySec: number, damage: number): void {
    this.zones.push({ kind: 'enemy_bomb', x, y, radius, life: delaySec, maxLife: delaySec, damage });
  }

  spawnEnemyBeam(x1: number, y1: number, x2: number, y2: number, width: number, color: number, damage: number): void {
    const grid = this.floor?.grid;
    let ex = x2;
    let ey = y2;
    if (grid) {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const maxLen = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 24; d <= maxLen; d += 18) {
        const nx = x1 + Math.cos(ang) * d;
        const ny = y1 + Math.sin(ang) * d;
        if (grid.isSolidAtWorld(nx, ny)) break;
        ex = nx;
        ey = ny;
      }
    }
    this.emit({ type: 'beam', x1, y1, x2: ex, y2: ey, width, color, life: 0.06 });

    const dx = ex - x1;
    const dy = ey - y1;
    const lenSq = Math.max(1, dx * dx + dy * dy);
    const t = clamp(((this.player.x - x1) * dx + (this.player.y - y1) * dy) / lenSq, 0, 1);
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    if (dist(px, py, this.player.x, this.player.y) <= width * 0.5 + this.player.radius - 2) {
      this.damagePlayer(damage);
    }
  }

  spawnMinionInRoom(roomId: number, defId: string): void {
    const room = this.floor?.rooms[roomId];
    if (!room) return;
    const sx = this.rng.range(room.x0 + 70, room.x1 - 70);
    const sy = this.rng.range(room.y0 + 70, room.y1 - 70);
    this.spawnPortals.push({
      roomId,
      defId,
      x: sx,
      y: sy,
      elite: false,
      timer: 0.6,
      maxTimer: 0.6,
      isBoss: false,
      color: 0x38bdf8,
    });
  }

  killBomber(e: EnemyEntity): void {
    e.hp = 0;
    this.emit({ type: 'ring', x: e.x, y: e.y, radius: 74, color: 0x34d399, life: 0.25 });
    this.emit({ type: 'sfx', name: 'explosion' });
    if (dist(e.x, e.y, this.player.x, this.player.y) < 82) {
      this.damagePlayer(e.damage * 1.25);
    }
  }

  playSfx(name: string): void {
    this.emit({ type: 'sfx', name });
  }
}
