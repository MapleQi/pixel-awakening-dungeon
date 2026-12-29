import { equippedSwordArt } from '../content/weapons/swordArts';
import { stepLab } from './systems/labSystem';
import { POTION_COOLDOWN, POTION_HEAL } from '../content/crafting/crafting';
import { getActDef, getBiomeTheme, getChapterDefForAct } from '../content/registry/actRegistry';
import { getUltimateSkill } from '../content/skills/skills';
import { AIHost, EnemyEntity } from './ai/brains';
import { ObjectPool } from './core/pool';
import { SeededRNG } from './core/rng';
import { SpatialHash } from './core/spatialHash';
import {
  createEffectContext,
  EffectContext,
  InputState,
  ProjectileShape,
  SceneMode,
  SimPresentationEvent,
  SimState,
} from './core/types';
import { computeCharacterBuild } from './rpg/buildCalculator';
import {
  BiomeThemeDef,
  BuildSummary,
  ChapterDef,
  FloorTransitionBanner,
  LibraryRunState,
  RpgSaveProfile,
  RunLootTracker,
  TownNpcDef,
} from './rpg/types';
import { TriggerBus } from './rules/triggerBus';
import { StatPipeline } from './stats/statPipeline';
import {
  damageEnemy as sysDamageEnemy,
  damagePlayer as sysDamagePlayer,
  healPlayer as sysHealPlayer,
  registerCombatHooks,
  spawnPlayerProj as sysSpawnPlayerProj,
  stepEnemyProjectiles,
  stepPlayerProjectiles,
  stepZones,
} from './systems/combatSystem';
import {
  finalizeDungeonRun as sysFinalizeDungeonRun,
  onEnemyKilled as sysOnEnemyKilled,
  collectFloorDrops,
  stepPickups,
} from './systems/lootSystem';
import { stepPet } from './systems/petSystem';
import {
  activateFloorStairs,
  createLibraryRunState,
  resetRunStateForNextFloor,
  spawnMinionNear as sysSpawnMinionNear,
  stepEnemies,
  stepRoomProgression,
  stepSpawnPortals,
} from './systems/roomDirector';
import {
  BurningGroundEntity,
  ChestEntity,
  clamp,
  CrateEntity,
  dist,
  EnemyProjectile,
  GravityWellEntity,
  OrbitalStrikeEntity,
  OrbPosition,
  PetRuntime,
  PickupEntity,
  PlayerProjectile,
  PlayerState,
  ShrineEntity,
  SimContext,
  SpawnPortal,
  ZoneEntity,
} from './systems/simContext';
import { performFixedSkill, performUltimateSkill, stepActiveSkills } from './systems/skillSystem';
import { stepTown } from './systems/townSystem';
import { performWeaponAttack, stepStaffCharge, stepHeavySlam } from './systems/weaponSystem';
import { DungeonRoom, GeneratedFloor, generateLibraryFloor } from './world/dungeonGen';
import { GeneratedTown, generateTownFromDef } from './world/townGen';

export type {
  BurningGroundEntity,
  ChestEntity,
  CrateEntity,
  EnemyProjectile,
  OrbPosition,
  PetRuntime,
  PickupEntity,
  PlayerProjectile,
  PlayerState,
  ShrineEntity,
  SpawnPortal,
  ZoneEntity,
};

/**
 * Headless Fixed-Timestep ARPG Simulation Orchestrator (Chapter 1 Old Library Benchmark).
 * 100% pure TypeScript — zero browser globals, rendering, React, or storage imports!
 */
export class GameSimulation implements AIHost, SimContext {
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
  libraryRun: LibraryRunState | null = null;
  currentChapter: ChapterDef;
  currentBiome: BiomeThemeDef;
  currentRoomId = 0;
  nearbyTownNpc: TownNpcDef | null = null;

  // Entities
  player: PlayerState;
  pet: PetRuntime = { x: 0, y: 0, prevX: 0, prevY: 0, facingLeft: false, animTimer: 0 };
  enemies: EnemyEntity[] = [];
  enemyGrid = new SpatialHash<EnemyEntity>(96);
  playerProjs: ObjectPool<PlayerProjectile>;
  enemyProjs: ObjectPool<EnemyProjectile>;
  zones: ZoneEntity[] = [];
  gravityWells: GravityWellEntity[] = [];
  orbitalStrikes: OrbitalStrikeEntity[] = [];
  burningGrounds: BurningGroundEntity[] = [];
  pickups: PickupEntity[] = [];
  crates: CrateEntity[] = [];
  chests: ChestEntity[] = [];
  shrines: ShrineEntity[] = [];
  spawnPortals: SpawnPortal[] = [];

  runLoot: RunLootTracker | null = null;
  activeBoss: EnemyEntity | null = null;

  // Runtime internals
  events: SimPresentationEvent[] = [];
  townInteractCd = 0;

  onProfileMutated?: () => void;
  onTownNpcInteract?: (npcId: TownNpcDef['id']) => void;
  onDungeonSettled?: (outcome: 'victory' | 'defeat' | 'extracted', loot: RunLootTracker) => void;
  onFloorTransition?: (banner: Omit<FloorTransitionBanner, 'id'>) => void;

  private entityIdSeq = 1;
  private toastIdSeq = 1;

  constructor(profile: RpgSaveProfile, seed = 20261228) {
    this.rng = new SeededRNG(seed);
    this.profile = profile;
    this.currentChapter = getChapterDefForAct(profile.act, 1);
    this.currentBiome = getBiomeTheme(this.currentChapter.biomeId, profile.act);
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
      260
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

  nextId(): number {
    return this.entityIdSeq++;
  }
  nextToastId(): number {
    return this.toastIdSeq++;
  }

  setInteractCooldown(sec: number): void {
    this.townInteractCd = Math.max(this.townInteractCd, sec);
  }

  private createInitialPlayer(): PlayerState {
    const ultDef = getUltimateSkill(this.profile.activeUltimateId);
    return {
      x: 560,
      y: 380,
      prevX: 560,
      prevY: 380,
      vx: 0,
      vy: 0,
      radius: 15,
      aimAngle: 0,
      facingLeft: false,
      animTimer: 0,
      recoil: 0,
      muzzleFlash: 0,
      attackSwingTimer: 0,
      attackDuration: 0.24,
      attackSwingDir: 1,
      comboStep: 0,
      comboResetTimer: 0,
      lungeVx: 0,
      lungeVy: 0,
      staffChargeTimer: 0,
      staffChargeDuration: 0.16,
      staffChargePending: false,
      skillCastTimer: 0,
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
      dashTrailTimer: 0,
      skillCds: [0, 0, 0],
      ultCd: 0,
      ultMaxCd: ultDef.cooldown,
      frenzyTimer: 0,
      hitstopEmitCd: 0,
      potionCd: 0,
      orbAngle: 0,
      orbPositions: [],
    };
  }

  emit(ev: SimPresentationEvent): void {
    this.events.push(ev);
  }

  drainEvents(): SimPresentationEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  syncBuildFromProfile(preserveHpRatio = true): void {
    const oldMax = Math.max(1, this.build.stats.maxHp);
    const wasDead = this.state === 'dungeon_defeat' || this.player.hp <= 0;
    const ratio = preserveHpRatio ? clamp(this.player.hp / oldMax, 0, 1) : 1;

    this.build = computeCharacterBuild(this.profile, this.sceneMode === 'dungeon' ? this.currentChapter.index : undefined);
    this.stats = new StatPipeline({ ...this.build.stats });
    this.player.hp =
      preserveHpRatio && wasDead
        ? 0
        : preserveHpRatio
          ? Math.min(this.build.stats.maxHp, Math.max(1, this.build.stats.maxHp * ratio))
          : this.build.stats.maxHp;

    registerCombatHooks(this);
  }

  // ==================== SCENE TRANSITIONS ====================
  enterTown(): void {
    this.clearCombatEntities();
    this.sceneMode = 'town';
    this.state = 'town';
    this.floor = null;
    this.libraryRun = null;
    this.runLoot = null;
    this.activeBoss = null;

    const actDef = getActDef(this.profile.act);
    this.town = generateTownFromDef(actDef.townDef);
    this.syncBuildFromProfile(false);
    this.player.x = this.town.spawnX;
    this.player.y = this.town.spawnY;
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.aimAngle = Math.PI * 0.5;
    this.player.shield = 0;
    this.player.invulnTimer = 0;
    this.player.hurtFlash = 0;
    this.player.dashTime = 0;
    this.player.dashCd = 0;
    this.player.dashTrailTimer = 0;
    this.player.recoil = 0;
    this.player.muzzleFlash = 0;
    this.player.attackCd = 0;
    this.player.attackSwingTimer = 0;
    this.player.comboStep = 0;
    this.player.comboResetTimer = 0;
    this.player.lungeVx = 0;
    this.player.lungeVy = 0;
    this.player.staffChargeTimer = 0;
    this.player.staffChargePending = false;
    this.player.skillCastTimer = 0;
    this.player.skillCds = [0, 0, 0];
    this.player.ultCd = 0;
    this.player.frenzyTimer = 0;
    this.player.hitstopEmitCd = 0;
    this.player.potionCd = 0;
    this.player.orbPositions = [];
    this.pet.x = this.player.x - 36;
    this.pet.y = this.player.y + 18;
    this.pet.prevX = this.pet.x;
    this.pet.prevY = this.pet.y;
    this.nearbyTownNpc = null;

    this.emit({ type: 'bgm', mode: 'town' });
  }

  startOldLibraryRun(startFloor = 1, seed?: number): boolean {
    return this.startChapter(1, startFloor, seed);
  }

  startChapter(chapter: number, startFloor = 1, seed?: number): boolean {
    if (chapter !== 1 && chapter !== 2) return false;
    const lab = chapter === 2;
    if (lab && this.profile.ch1MaxClearedFloor < 8) return false;
    const unlocked = lab ? this.profile.ch2UnlockedStartFloors : this.profile.ch1UnlockedStartFloors;
    const high = lab ? this.profile.ch2MaxClearedFloor : this.profile.ch1MaxClearedFloor;
    const safeStart = (startFloor === 4 || startFloor === 8) && startFloor <= high && unlocked.includes(startFloor) ? startFloor : 1;
    const newTrap = lab && !this.profile.enteredCh2;
    if (newTrap) {
      this.profile.enteredCh2 = true;
      this.onProfileMutated?.();
    }

    this.clearCombatEntities();
    this.town = null;
    this.currentChapter = getChapterDefForAct(this.profile.act, chapter);
    this.currentBiome = getBiomeTheme(this.currentChapter.biomeId, this.profile.act);
    this.sceneMode = 'dungeon';
    this.state = 'dungeon_playing';

    const runSeed = seed ?? ((Date.now() ^ Math.imul(safeStart * 17, 0x9e3779b1)) >>> 0);
    this.rng = new SeededRNG(runSeed);
    this.floor = generateLibraryFloor(safeStart, runSeed, chapter);
    this.libraryRun = createLibraryRunState(this.floor, safeStart);
    this.syncBuildFromProfile(false);

    this.placePlayerAtFloorSpawn(this.floor);
    this.player.shield = 0;
    this.player.invulnTimer = 0;
    this.player.hurtFlash = 0;
    this.player.dashTime = 0;
    this.player.dashCd = 0;
    this.player.dashTrailTimer = 0;
    this.player.attackCd = 0;
    this.player.lungeVx = 0;
    this.player.lungeVy = 0;
    this.player.staffChargeTimer = 0;
    this.player.staffChargePending = false;
    this.player.skillCds = [0, 0, 0];
    this.player.ultCd = 0;
    this.player.ultMaxCd = getUltimateSkill(this.profile.activeUltimateId).cooldown;
    this.player.frenzyTimer = 0;
    this.player.hitstopEmitCd = 0;
    this.player.potionCd = 0;

    this.runLoot = {
      chapterIndex: chapter,
      startFloor: safeStart,
      reachedFloor: safeStart,
      xpGained: 0,
      levelsGained: 0,
      creditsCollected: 0,
      materialsCollected: {},
      gemsCollected: [],
      kills: 0,
      floorsCleared: 0,
      newlyUnlockedStartFloors: [],
      miniBossDefeated: false,
      bossDefeated: false,
      extractedCleanly: false,
      lostCredits: 0,
      lostMaterials: {},
      lostGems: [],
      recentToasts: [],
    };

    this.emit({ type: 'bgm', mode: 'battle' });
    this.emit({ type: 'sfx', name: 'warp' });
    this.onFloorTransition?.({
      floor: safeStart,
      maxFloors: this.libraryRun.maxFloors,
      floorName: this.libraryRun.floorName,
      subtitle: this.libraryRun.floorSubtitle,
      accentColor: 0xd9a441,
      isBoss: Boolean(this.floor.floorDef.isBossFloor || this.floor.floorDef.isMiniBossFloor),
    });
    this.emit({
      type: 'notice',
      text: newTrap ? '已解锁引力陷阱 · 前方聚怪 3 秒' : `${this.libraryRun.floorName}：${this.libraryRun.floorSubtitle}`,
      kind: 'wave',
    });
    return true;
  }

  private placePlayerAtFloorSpawn(floor: GeneratedFloor): void {
    this.currentRoomId = 0;
    this.player.x = floor.spawnX;
    this.player.y = floor.spawnY;
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.aimAngle = 0; // Face East down the library corridor!
    this.pet.x = this.player.x - 32;
    this.pet.y = this.player.y + 12;
    this.pet.prevX = this.pet.x;
    this.pet.prevY = this.pet.y;
  }

  advanceToNextLibraryFloor(): void {
    if (!this.libraryRun || !this.floor) return;
    if (this.state !== 'dungeon_playing' || !this.libraryRun.floorCleared || this.libraryRun.currentFloor >= this.libraryRun.maxFloors) return;
    collectFloorDrops(this);
    const nextNum = this.libraryRun.currentFloor + 1;
    this.clearCombatEntities();
    const nextSeed = (this.floor.seed ^ Math.imul(nextNum, 0x27d4eb2d)) >>> 0;
    this.floor = generateLibraryFloor(nextNum, nextSeed, this.currentChapter.index);
    resetRunStateForNextFloor(this.libraryRun, this.floor);
    this.placePlayerAtFloorSpawn(this.floor);
    this.player.staffChargePending = false;
    this.player.staffChargeTimer = 0;

    if (this.runLoot) {
      this.runLoot.reachedFloor = Math.max(this.runLoot.reachedFloor, nextNum);
    }

    const isBoss = Boolean(this.floor.floorDef.isBossFloor || this.floor.floorDef.isMiniBossFloor);
    this.emit({ type: 'bgm', mode: 'battle' });
    this.onFloorTransition?.({
      floor: nextNum,
      maxFloors: this.libraryRun.maxFloors,
      floorName: this.libraryRun.floorName,
      subtitle: this.libraryRun.floorSubtitle,
      accentColor: isBoss ? 0xe63946 : 0xd9a441,
      isBoss,
    });
    this.emit({
      type: 'notice',
      text: `${this.libraryRun.floorName}：${this.libraryRun.floorSubtitle}`,
      kind: isBoss ? 'boss' : 'wave',
    });
  }

  private clearCombatEntities(): void {
    this.player.slam = undefined;
    this.enemies.length = 0;
    this.enemyGrid.clear();
    this.playerProjs.releaseAll();
    this.enemyProjs.releaseAll();
    this.zones.length = 0;
    this.gravityWells.length = 0;
    this.orbitalStrikes.length = 0;
    this.burningGrounds.length = 0;
    this.pickups.length = 0;
    this.crates.length = 0;
    this.chests.length = 0;
    this.shrines.length = 0;
    this.spawnPortals.length = 0;
    this.activeBoss = null;
  }

  canSafeExtract(): boolean {
    if (this.sceneMode !== 'dungeon' || !this.libraryRun) return false;
    return this.state === 'dungeon_playing' && this.libraryRun.floorCleared && this.libraryRun.hasExtractionPoint;
  }

  extractFromDungeon(): boolean {
    if (!this.canSafeExtract() || !this.runLoot) return false;
    this.finalizeDungeonRun('extracted');
    return true;
  }

  interactDungeonExit(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing' || !this.libraryRun?.floorCleared) {
      return false;
    }
    const run = this.libraryRun;
    if (run.extractPos && dist(this.player.x, this.player.y, run.extractPos.x, run.extractPos.y) <
      Math.min(110, dist(this.player.x, this.player.y, run.stairsPos.x, run.stairsPos.y))) {
      this.setInteractCooldown(0.3);
      return this.extractFromDungeon();
    }
    if (dist(this.player.x, this.player.y, run.stairsPos.x, run.stairsPos.y) < 110) {
      this.setInteractCooldown(0.3);
      return activateFloorStairs(this);
    }
    return false;
  }

  tryUsePotion(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing') return false;
    if (this.player.potionCd > 0 || this.profile.potions <= 0) return false;
    if (this.player.hp >= this.build.stats.maxHp - 1) return false;

    this.profile.potions -= 1;
    this.player.potionCd = POTION_COOLDOWN;
    this.healPlayer(this.build.stats.maxHp * POTION_HEAL, false);
    this.emit({ type: 'sfx', name: 'heal' });
    this.emit({ type: 'burst', x: this.player.x, y: this.player.y, color: 0x4ade80, count: 16, speed: 150 });
    this.onProfileMutated?.();
    return true;
  }

  // ==================== MAIN FIXED-TIMESTEP LOOP ====================
  step(dt: number, input: InputState): void {
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.pet.prevX = this.pet.x;
    this.pet.prevY = this.pet.y;

    if (this.state === 'town') {
      stepTown(this, dt, input);
      return;
    }
    if (this.state !== 'dungeon_playing' || !this.floor) return;

    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].prevX = this.enemies[i].x;
      this.enemies[i].prevY = this.enemies[i].y;
    }

    this.simTime += dt;
    this.bus.resetTickBudget(this.simTime);

    this.stepPlayerDungeon(dt, input);
    stepActiveSkills(this, dt);
    stepPet(this, dt);
    stepRoomProgression(this, dt, input);
    if (this.state !== 'dungeon_playing') return;
    stepSpawnPortals(this, dt);
    if (this.floor.lab) stepLab(this, dt);
    if (this.state !== 'dungeon_playing') return;
    stepEnemies(this, dt, this);
    if (this.state !== 'dungeon_playing') return;
    stepPlayerProjectiles(this, dt);
    stepEnemyProjectiles(this, dt);
    if (this.state !== 'dungeon_playing') return;
    stepZones(this, dt);
    if (this.state !== 'dungeon_playing') return;
    stepPickups(this, dt);
  }

  private stepPlayerDungeon(dt: number, input: InputState): void {
    const p = this.player;
    const grid = this.floor!.grid;

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.potionCd > 0) p.potionCd = Math.max(0, p.potionCd - dt);
    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 28);
    if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }

    if (input.potionPressed) this.tryUsePotion();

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
    if (input.skill1Pressed) performFixedSkill(this, 0);
    if (input.skill2Pressed) performFixedSkill(this, 1);
    if (input.skill3Pressed) performFixedSkill(this, 2);
    if (input.ultPressed) performUltimateSkill(this);

    const spinning = this.build.weaponArchetype === 'sword' && equippedSwordArt(this.profile) === 'spin'
      && (input.fireHeld || input.autoFire && this.enemies.length > 0);
    // Dash (冲刺, NOT roll): along movement direction, 0.3s invuln, 3.0s cooldown, silhouette afterimage trail!
    if (input.dashPressed && p.dashCd <= 0 && p.dashTime <= 0) {
      const mag = Math.hypot(input.moveX, input.moveY);
      const dx = mag > 0.05 ? input.moveX / mag : Math.cos(p.aimAngle);
      const dy = mag > 0.05 ? input.moveY / mag : Math.sin(p.aimAngle);
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTime = 0.22;
      p.dashTrailTimer = 0;
      p.invulnTimer = Math.max(p.invulnTimer, 0.3); // Exact 0.3s invulnerability during dash!
      p.dashCd = this.build.stats.dashCd; // Exact 3.0s cooldown!
      p.lungeVx = 0;
      p.lungeVy = 0;
      this.emit({ type: 'sfx', name: 'dash' });
      this.emit({
        type: 'afterimage',
        x: p.x,
        y: p.y,
        scale: this.build.stats.scale,
        flipX: p.facingLeft,
        tint: this.build.visualLoadout.trailColor,
        yaw: Math.PI * 0.5 - Math.atan2(dy, dx),
      });
    }

    let dx = 0;
    let dy = 0;
    if (p.dashTime > 0) {
      p.dashTime = Math.max(0, p.dashTime - dt);
      const dashSpd = this.build.stats.moveSpeed * 2.9;
      dx = p.dashDirX * dashSpd * dt;
      dy = p.dashDirY * dashSpd * dt;
      // Staggered afterimage silhouettes along dash trajectory!
      p.dashTrailTimer -= dt;
      if (p.dashTrailTimer <= 0) {
        p.dashTrailTimer = 0.045;
        this.emit({
          type: 'afterimage',
          x: p.x,
          y: p.y,
          scale: this.build.stats.scale,
          flipX: p.facingLeft,
          tint: this.build.visualLoadout.trailColor,
          yaw: Math.PI * 0.5 - Math.atan2(p.dashDirY, p.dashDirX),
        });
      }
    } else {
      const mag = Math.hypot(input.moveX, input.moveY);
      if (mag > 0.05) {
        const spd = this.build.stats.moveSpeed * (spinning ? 0.75 : 1);
        dx = (input.moveX / mag) * spd * dt;
        dy = (input.moveY / mag) * spd * dt;
        p.animTimer += dt * 7.5;
      } else {
        p.animTimer += dt * 2.2;
      }
      // Subtle forward attack step for sword slashes
      if (Math.hypot(p.lungeVx, p.lungeVy) > 5) {
        dx += p.lungeVx * dt;
        dy += p.lungeVy * dt;
        const decay = Math.pow(0.00015, dt);
        p.lungeVx *= decay;
        p.lungeVy *= decay;
      } else {
        p.lungeVx = 0;
        p.lungeVy = 0;
      }
    }

    const res = grid.resolveCircleMove(p.x, p.y, dx, dy, p.radius);
    p.vx = dt > 0 ? (res.x - p.x) / dt : 0;
    p.vy = dt > 0 ? (res.y - p.y) / dt : 0;
    p.x = res.x;
    p.y = res.y;

    // Complete Staff raise-and-charge orb release when windup finishes
    stepStaffCharge(this, dt);
    stepHeavySlam(this, dt);

    const wantsFire = input.fireHeld || (input.autoFire && this.enemies.length > 0);
    if (!wantsFire && p.attackCd < 0) p.attackCd = 0;
    if (spinning && p.dashTime > 0) p.attackSwingTimer = 0;
    if (wantsFire && !(spinning && p.dashTime > 0) && p.attackCd <= 1e-9 && !p.staffChargePending) {
      performWeaponAttack(this);
    }
  }

  getNearbyDungeonInteractLabel(): string | null {
    if (this.sceneMode !== 'dungeon' || !this.libraryRun?.floorCleared) return null;
    const run = this.libraryRun;
    if (run.extractPos && dist(this.player.x, this.player.y, run.extractPos.x, run.extractPos.y) <
      Math.min(110, dist(this.player.x, this.player.y, run.stairsPos.x, run.stairsPos.y))) {
      return `星辉撤离阵 · 100% 带走收获`;
    }
    if (dist(this.player.x, this.player.y, run.stairsPos.x, run.stairsPos.y) < 110) {
      return run.currentFloor >= run.maxFloors
        ? '凯旋阶梯 · 完成本章结算'
        : `下行楼梯 · 进入第 ${run.currentFloor + 1} 层`;
    }
    return null;
  }

  findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<number>): EnemyEntity | null {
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

  countEnemiesByDefId(defId: string): number {
    let count = 0;
    for (const e of this.enemies) {
      if (e.hp > 0 && e.defId === defId) count += 1;
    }
    for (const sp of this.spawnPortals) {
      if (sp.defId === defId) count += 1;
    }
    return count;
  }

  // ==================== SYSTEM FACADE & AIHost ====================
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
    sysSpawnPlayerProj(this, x, y, angle, speed, damage, shape, color, pierce, radius, explosive, ctx, life, homing);
  }

  damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    ctx: EffectContext,
    canCrit: boolean,
    srcX: number,
    srcY: number,
    wardBreakAmt = 0
  ): number {
    return sysDamageEnemy(this, e, rawDmg, ctx, canCrit, srcX, srcY, wardBreakAmt);
  }

  damagePlayer(rawDmg: number, source?: string): void {
    sysDamagePlayer(this, rawDmg, source);
  }

  healPlayer(amount: number, silent = false): void {
    sysHealPlayer(this, amount, silent);
  }

  damageCrate(_c: CrateEntity, _dmg: number): void {
    // Crates unused in Chapter 1 Old Library linear corridors
  }

  onEnemyKilled(e: EnemyEntity, ctx: EffectContext): void {
    sysOnEnemyKilled(this, e, ctx);
  }

  finalizeDungeonRun(outcome: 'victory' | 'defeat' | 'extracted'): void {
    sysFinalizeDungeonRun(this, outcome);
  }

  getRoomById(id: number): DungeonRoom | undefined {
    return this.floor?.rooms.find((r) => r.id === id);
  }

  spawnEnemyProj(x: number, y: number, angle: number, speed: number, damage: number, radius: number, color: number, source?: string): void {
    const ep = this.enemyProjs.acquire();
    ep.x = x;
    ep.y = y;
    ep.vx = Math.cos(angle) * speed;
    ep.vy = Math.sin(angle) * speed;
    ep.damage = damage;
    ep.source = source;
    ep.radius = radius;
    ep.color = color;
    ep.life = 3.0;
  }

  spawnEnemyBombZone(x: number, y: number, radius: number, delaySec: number, damage: number, source?: string): void {
    this.zones.push({ kind: 'enemy_bomb', style: 'impact', source, x, y, radius, life: delaySec, maxLife: delaySec, damage });
  }

  spawnBossTelegraphZone(
    x: number,
    y: number,
    radius: number,
    delaySec: number,
    style: 'impact' | 'summon' | 'whirlwind' | 'aim_burst' | 'ink_wave' = 'impact',
    angle?: number
  ): void {
    this.zones.push({ kind: 'boss_telegraph', style, angle, x, y, radius, life: delaySec, maxLife: delaySec, damage: 0 });
  }

  spawnMinionNear(roomId: number, defId: string, anchorX: number, anchorY: number): void {
    sysSpawnMinionNear(this, roomId, defId, anchorX, anchorY);
  }

  playSfx(name: string): void {
    this.emit({ type: 'sfx', name });
  }
}
