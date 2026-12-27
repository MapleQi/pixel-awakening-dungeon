import { getActDef, getBiomeTheme, getChapterDefForAct } from '../content/registry/actRegistry';
import { getTacticalSkill } from '../content/skills/skills';
import { getAbyssScaling } from '../content/spire/spireEvents';
import { AIHost, EnemyEntity } from './ai/brains';
import { ObjectPool } from './core/pool';
import { SeededRNG } from './core/rng';
import { SpatialHash } from './core/spatialHash';
import {
  createEffectContext,
  Difficulty,
  EffectContext,
  InputState,
  ProjectileShape,
  SceneMode,
  SimPresentationEvent,
  SimState,
} from './core/types';
import { computeCharacterBuild, LEECH_CAP_MAX_HP_RATIO } from './rpg/buildCalculator';
import {
  BiomeThemeDef,
  BuildSummary,
  ChapterDef,
  MechanicId,
  RpgSaveProfile,
  RunLootTracker,
  SpireRunState,
  SpireWarpBanner,
  TownNpcDef,
} from './rpg/types';
import { TriggerBus } from './rules/triggerBus';
import { StatPipeline } from './stats/statPipeline';
import {
  damageEnemy as sysDamageEnemy,
  damagePlayer as sysDamagePlayer,
  firePiercingBeam as sysFirePiercingBeam,
  healPlayer as sysHealPlayer,
  killBomber as sysKillBomber,
  registerMechanicHooks,
  replenishLeechBudget,
  spawnEnemyBeam as sysSpawnEnemyBeam,
  spawnPlayerProj as sysSpawnPlayerProj,
  stepEnemyProjectiles,
  stepPlayerProjectiles,
  stepSoulOrbs,
  stepZones,
} from './systems/combatSystem';
import {
  damageCrate as sysDamageCrate,
  finalizeDungeonRun as sysFinalizeDungeonRun,
  onEnemyKilled as sysOnEnemyKilled,
  stepCratesAndProps,
  stepPickups,
} from './systems/lootSystem';
import { stepPet } from './systems/petSystem';
import {
  activateSpirePortal,
  createInitialSpireState,
  spawnBossVictoryPortal,
  spawnMinionInRoom as sysSpawnMinionInRoom,
  startSpireLayer,
  stepEnemies,
  stepRoomProgression,
  stepSpawnPortals,
} from './systems/roomDirector';
import {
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
import { performTacticalSkill, performUltimateSkill, stepActiveSkills } from './systems/skillSystem';
import { stepTown } from './systems/townSystem';
import { performWeaponAttack } from './systems/weaponSystem';
import { DungeonRoom, GeneratedFloor, generateDungeonFloor } from './world/dungeonGen';
import { GeneratedTown, generateTownFromDef } from './world/townGen';

export type {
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
 * Headless Fixed-Timestep ARPG Simulation Orchestrator (~360 lines).
 * Delegates all domain mechanics cleanly to modular pure-TS systems under src/sim/systems/.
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
  spire: SpireRunState | null = null;
  currentChapter: ChapterDef;
  currentDifficulty: Difficulty = 'normal';
  currentBiome: BiomeThemeDef;
  currentRoomId = 0;
  nearbyTownNpc: TownNpcDef | null = null;

  // Entities
  player: PlayerState;
  pet: PetRuntime = { x: 0, y: 0, prevX: 0, prevY: 0, facingLeft: false, animTimer: 0, assistCd: 1.5, targetPickupId: null };
  enemies: EnemyEntity[] = [];
  enemyGrid = new SpatialHash<EnemyEntity>(96);
  playerProjs: ObjectPool<PlayerProjectile>;
  enemyProjs: ObjectPool<EnemyProjectile>;
  zones: ZoneEntity[] = [];
  gravityWells: GravityWellEntity[] = [];
  orbitalStrikes: OrbitalStrikeEntity[] = [];
  pickups: PickupEntity[] = [];
  crates: CrateEntity[] = [];
  chests: ChestEntity[] = [];
  shrines: ShrineEntity[] = [];
  spawnPortals: SpawnPortal[] = [];

  runLoot: RunLootTracker | null = null;
  activeBoss: EnemyEntity | null = null;
  bossClearTimer = -1;

  // Runtime internals
  events: SimPresentationEvent[] = [];
  activeMechanics = new Set<MechanicId>();
  soulOrbCount = 0;
  townInteractCd = 0;

  onProfileMutated?: () => void;
  onTownNpcInteract?: (npcId: TownNpcDef['id']) => void;
  onDungeonSettled?: (outcome: 'victory' | 'defeat' | 'extracted', loot: RunLootTracker) => void;
  onSpireChoiceReady?: () => void;
  onSpireWarp?: (banner: Omit<SpireWarpBanner, 'id'>) => void;

  private entityIdSeq = 1;
  private toastIdSeq = 1;

  constructor(profile: RpgSaveProfile, seed = 20261225) {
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
    const skillDef = getTacticalSkill(this.profile.activeSkillId);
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
      attackDuration: 0.2,
      attackSwingDir: 1,
      comboStep: 0,
      comboResetTimer: 0,
      lungeVx: 0,
      lungeVy: 0,
      skillCastTimer: 0,
      hp: this.build.stats.maxHp,
      shield: 0,
      leechBudget: this.build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO,
      invulnTimer: 0,
      hurtFlash: 0,
      attackCd: 0,
      attackCounter: 0,
      dashCd: 0,
      dashTime: 0,
      dashDirX: 1,
      dashDirY: 0,
      skillCd: 0,
      skillMaxCd: skillDef.cooldown,
      ultCharge: 0,
      chronosDomainTimer: 0,
      chronosDomainX: 560,
      chronosDomainY: 380,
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
    const ratio = preserveHpRatio ? clamp(this.player.hp / oldMax, 0.05, 1) : 1;

    const runBlessings = this.sceneMode === 'dungeon' ? this.spire?.activeBlessings : undefined;
    this.build = computeCharacterBuild(this.profile, runBlessings);
    this.stats = new StatPipeline({ ...this.build.stats });
    this.activeMechanics = new Set(this.build.activeMechanics);
    this.player.hp =
      preserveHpRatio && wasDead
        ? 0
        : preserveHpRatio
          ? Math.min(this.build.stats.maxHp, Math.max(1, this.build.stats.maxHp * ratio))
          : this.build.stats.maxHp;

    registerMechanicHooks(this);
  }

  // ==================== SCENE TRANSITIONS ====================
  enterTown(): void {
    this.clearCombatEntities();
    this.sceneMode = 'town';
    this.state = 'town';
    this.floor = null;
    this.spire = null;
    this.runLoot = null;
    this.activeBoss = null;
    this.bossClearTimer = -1;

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
    this.player.recoil = 0;
    this.player.muzzleFlash = 0;
    this.player.attackCd = 0;
    this.player.attackSwingTimer = 0;
    this.player.attackDuration = 0.2;
    this.player.comboStep = 0;
    this.player.comboResetTimer = 0;
    this.player.lungeVx = 0;
    this.player.lungeVy = 0;
    this.player.skillCastTimer = 0;
    this.player.skillCd = 0;
    this.player.ultCharge = 0;
    this.player.chronosDomainTimer = 0;
    this.player.leechBudget = this.build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO;
    this.player.potionCd = 0;
    this.player.orbPositions = [];
    this.pet.x = this.player.x - 36;
    this.pet.y = this.player.y + 18;
    this.pet.prevX = this.pet.x;
    this.pet.prevY = this.pet.y;
    this.nearbyTownNpc = null;

    this.emit({ type: 'bgm', mode: 'town' });
  }

  startAbyssDungeon(abyssTier: number, seed?: number): void {
    const t = Math.max(1, Math.floor(abyssTier));
    const scale = getAbyssScaling(t);
    this.startDungeon(scale.chapterIndex, 'nightmare', seed, t);
  }

  startDungeon(chapterIndex: number, difficulty: Difficulty, seed?: number, abyssTier = 0): void {
    this.clearCombatEntities();
    this.town = null;
    this.currentChapter = getChapterDefForAct(this.profile.act, chapterIndex);
    this.currentDifficulty = difficulty;
    this.currentBiome = getBiomeTheme(this.currentChapter.biomeId, this.profile.act);
    this.sceneMode = 'dungeon';
    this.state = 'dungeon_playing';
    this.bossClearTimer = -1;

    const runSeed = seed ?? ((Date.now() ^ Math.imul(chapterIndex + abyssTier * 7, 0x9e3779b1)) >>> 0);
    this.rng = new SeededRNG(runSeed);
    this.floor = generateDungeonFloor(chapterIndex, runSeed);
    this.spire = createInitialSpireState(abyssTier);
    this.syncBuildFromProfile(false);

    const startRoom = this.floor.rooms[this.floor.startRoomId];
    this.currentRoomId = startRoom.id;
    this.player.x = this.floor.arenaCenterX;
    this.player.y = this.floor.arenaCenterY;
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.aimAngle = Math.PI * 0.5;
    this.player.shield = 0;
    this.player.leechBudget = this.build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO;
    this.player.invulnTimer = 0;
    this.player.hurtFlash = 0;
    this.player.dashTime = 0;
    this.player.dashCd = 0;
    this.player.recoil = 0;
    this.player.muzzleFlash = 0;
    this.player.attackCd = 0;
    this.player.attackSwingTimer = 0;
    this.player.attackDuration = 0.2;
    this.player.comboStep = 0;
    this.player.comboResetTimer = 0;
    this.player.lungeVx = 0;
    this.player.lungeVy = 0;
    this.player.skillCastTimer = 0;
    this.player.skillCd = 0;
    this.player.skillMaxCd = getTacticalSkill(this.profile.activeSkillId).cooldown;
    this.player.ultCharge = 0;
    this.player.chronosDomainTimer = 0;
    this.player.potionCd = 0;
    this.pet.x = this.player.x - 34;
    this.pet.y = this.player.y + 18;
    this.pet.prevX = this.pet.x;
    this.pet.prevY = this.pet.y;
    this.pet.targetPickupId = null;

    this.replenishArenaCrates();

    this.runLoot = {
      chapterIndex,
      difficulty,
      abyssTier: abyssTier > 0 ? abyssTier : undefined,
      xpGained: 0,
      levelsGained: 0,
      creditsCollected: 0,
      materialsCollected: {},
      itemsCollected: [],
      gemsCollected: [],
      kills: 0,
      layersCleared: 0,
      maxLayers: this.spire.maxLayers,
      finalLootMult: 1.0,
      bossDefeated: false,
      extractedCleanly: false,
      lostCredits: 0,
      lostMaterials: {},
      recentToasts: [],
    };

    this.emit({ type: 'bgm', mode: 'battle' });
    this.emit({ type: 'sfx', name: 'warp' });
    this.onSpireWarp?.({
      layer: 1,
      maxLayers: this.spire.maxLayers,
      eventName: `${this.currentChapter.name} · ${this.spire.eventName}`,
      lootMult: this.spire.lootMult,
      accentColor: this.spire.accentColor,
      isBoss: false,
    });
    this.emit({
      type: 'notice',
      text: `第 1/${this.spire.maxLayers} 层 · ${this.spire.eventName}（5 层逐层深潜，直面【${this.currentChapter.bossName}】）`,
      kind: 'wave',
    });
  }

  spawnArenaChest(x: number, y: number): void {
    this.chests.push({ id: this.nextId(), roomId: 0, x, y, opened: false, bob: 0 });
  }

  replenishArenaCrates(): void {
    if (!this.floor) return;
    this.crates.length = 0;
    for (const c of this.floor.crateSpawns) {
      this.crates.push({
        id: this.nextId(),
        roomId: c.roomId,
        x: c.x,
        y: c.y,
        hp: 28 * this.currentChapter.enemyHpMult[this.currentDifficulty],
        radius: 17,
        hitFlash: 0,
      });
    }
  }

  selectSpireChoice(choiceId: string): boolean {
    if (this.state !== 'spire_choice' || !this.spire) return false;
    const choice = this.spire.pendingChoices.find((c) => c.id === choiceId);
    if (!choice) return false;

    // 1. Apply temporary Run Blessing & recalculate live build/CP cleanly
    this.spire.activeBlessings.push(choice.blessing);
    this.spire.lootMult = Math.round((this.spire.lootMult + choice.riskBonus) * 100) / 100;
    this.syncBuildFromProfile(true);

    if (choice.blessing.instantHealPct) {
      this.healPlayer(this.build.stats.maxHp * choice.blessing.instantHealPct, false);
    }
    if (choice.blessing.instantShieldPct) {
      this.player.shield = Math.min(
        this.build.stats.maxHp * 0.7,
        this.player.shield + this.build.stats.maxHp * choice.blessing.instantShieldPct
      );
    }

    // 2. Refresh perimeter supply crates, recenter hero, & warp into next Trial Spire layer!
    this.replenishArenaCrates();
    if (this.floor) {
      this.player.x = this.floor.arenaCenterX;
      this.player.y = this.floor.arenaCenterY;
      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;
      this.pet.x = this.player.x - 34;
      this.pet.y = this.player.y + 18;
      this.pet.prevX = this.pet.x;
      this.pet.prevY = this.pet.y;
    }
    this.state = 'dungeon_playing';
    this.emit({ type: 'sfx', name: 'warp' });
    startSpireLayer(this, choice.nextLayer, choice.event, choice.bossOverdrive, choice.mod ?? null);
    this.onSpireWarp?.({
      layer: choice.nextLayer,
      maxLayers: this.spire.maxLayers,
      eventName: this.spire.eventName,
      modName: choice.mod?.name,
      blessingName: choice.blessing.name,
      lootMult: this.spire.lootMult,
      accentColor: this.spire.accentColor,
      isBoss: choice.event.type === 'boss_trial',
    });
    return true;
  }

  closeSpireChoice(): void {
    if (this.state === 'spire_choice') {
      this.state = 'dungeon_playing';
      this.setInteractCooldown(0.3);
    }
  }

  interactSpirePortal(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing') return false;
    const portal = this.spire?.spirePortal;
    if (!portal?.active) return false;
    if (dist(this.player.x, this.player.y, portal.x, portal.y) > 120) return false;
    this.setInteractCooldown(0.3);
    return activateSpirePortal(this);
  }

  private clearCombatEntities(): void {
    this.enemies.length = 0;
    this.playerProjs.releaseAll();
    this.enemyProjs.releaseAll();
    this.zones.length = 0;
    this.gravityWells.length = 0;
    this.orbitalStrikes.length = 0;
    this.pickups.length = 0;
    this.crates.length = 0;
    this.chests.length = 0;
    this.shrines.length = 0;
    this.spawnPortals.length = 0;
    this.activeBoss = null;
  }

  canSafeExtract(): boolean {
    if (this.sceneMode !== 'dungeon' || !this.spire) return false;
    if (this.state === 'spire_choice') return true;
    return this.state === 'dungeon_playing' && this.spire.layerCleared;
  }

  extractFromDungeon(): boolean {
    if (!this.canSafeExtract() || !this.runLoot) return false;
    this.finalizeDungeonRun('extracted');
    return true;
  }

  tryUsePotion(): boolean {
    if (this.sceneMode !== 'dungeon' || this.state !== 'dungeon_playing') return false;
    if (this.player.potionCd > 0 || this.profile.potions <= 0) return false;
    if (this.player.hp >= this.build.stats.maxHp - 1) return false;

    this.profile.potions -= 1;
    this.player.potionCd = 5.5;
    this.healPlayer(this.build.stats.maxHp * 0.45, false);
    this.emit({ type: 'sfx', name: 'heal' });
    this.emit({ type: 'burst', x: this.player.x, y: this.player.y, color: 0x4ade80, count: 16, speed: 150 });
    this.onProfileMutated?.();
    return true;
  }

  // ==================== MAIN FIXED-TIMESTEP LOOP ====================
  step(dt: number, input: InputState): void {
    // Snapshot previous tick positions for silky-smooth high-refresh-rate render interpolation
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
    stepPet(this, dt, true);
    stepRoomProgression(this, dt, input);
    stepSpawnPortals(this, dt);
    stepEnemies(this, dt, this);
    stepPlayerProjectiles(this, dt);
    stepEnemyProjectiles(this, dt);
    stepZones(this, dt);
    stepPickups(this, dt);
    stepCratesAndProps(this, dt, input);

    if (this.bossClearTimer > 0) {
      this.bossClearTimer -= dt;
      for (const pk of this.pickups) {
        const ang = Math.atan2(this.player.y - pk.y, this.player.x - pk.x);
        pk.x += Math.cos(ang) * 520 * dt;
        pk.y += Math.sin(ang) * 520 * dt;
      }
      if (this.bossClearTimer <= 0) {
        spawnBossVictoryPortal(this);
      }
    }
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
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }
    replenishLeechBudget(this, dt);

    if (input.potionPressed) this.tryUsePotion();
    if (input.skillPressed) performTacticalSkill(this);
    if (input.ultPressed) performUltimateSkill(this);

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
      this.emit({
        type: 'afterimage',
        x: p.x,
        y: p.y,
        scale: this.build.stats.scale,
        flipX: p.facingLeft,
        tint: this.build.visualLoadout.trailColor,
      });
      this.bus.emit('OnDash', {
        startX: p.x,
        startY: p.y,
        dirX: dx,
        dirY: dy,
        ctx: createEffectContext('dash', ['primary'], 0.6),
      });
    }

    let dx = 0;
    let dy = 0;
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      const dashSpd = this.build.stats.moveSpeed * 2.8;
      dx = p.dashDirX * dashSpd * dt;
      dy = p.dashDirY * dashSpd * dt;
      if (Math.random() < 0.55) {
        this.emit({
          type: 'afterimage',
          x: p.x,
          y: p.y,
          scale: this.build.stats.scale,
          flipX: p.facingLeft,
          tint: this.build.visualLoadout.trailColor,
        });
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
      // Smooth melee lunge step impulse (exponential decay for snappy combat footwork!)
      if (Math.hypot(p.lungeVx, p.lungeVy) > 4) {
        dx += p.lungeVx * dt;
        dy += p.lungeVy * dt;
        const decay = Math.pow(0.0008, dt);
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

    const wantsFire = input.fireHeld || (input.autoFire && this.enemies.length > 0);
    if (wantsFire && p.attackCd <= 0) {
      performWeaponAttack(this);
    }

    stepSoulOrbs(this, dt);
  }

  getNearbyDungeonInteractLabel(): string | null {
    if (this.sceneMode !== 'dungeon') return null;
    const portal = this.spire?.spirePortal;
    if (portal?.active && dist(this.player.x, this.player.y, portal.x, portal.y) < 105) {
      return portal.kind === 'victory' ? '凯旋传送门 · 通关结算' : '星辉传送门 · 抉择下一层';
    }
    for (const sh of this.shrines) {
      if (!sh.used && dist(this.player.x, this.player.y, sh.x, sh.y) < 75) {
        return '饮用星泉回复';
      }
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

  damagePlayer(rawDmg: number): void {
    sysDamagePlayer(this, rawDmg);
  }

  healPlayer(amount: number, silent = false): void {
    sysHealPlayer(this, amount, silent);
  }

  damageCrate(c: CrateEntity, dmg: number): void {
    sysDamageCrate(this, c, dmg);
  }

  onEnemyKilled(e: EnemyEntity, ctx: EffectContext): void {
    sysOnEnemyKilled(this, e, ctx);
  }

  finalizeDungeonRun(outcome: 'victory' | 'defeat' | 'extracted'): void {
    sysFinalizeDungeonRun(this, outcome);
  }

  firePiercingBeam(angle: number, dmg: number, color: number, ctx: EffectContext): void {
    sysFirePiercingBeam(this, angle, dmg, color, ctx);
  }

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
    sysSpawnEnemyBeam(this, x1, y1, x2, y2, width, color, damage);
  }

  spawnMinionInRoom(roomId: number, defId: string): void {
    sysSpawnMinionInRoom(this, roomId, defId);
  }

  killBomber(e: EnemyEntity): void {
    sysKillBomber(this, e);
  }

  playSfx(name: string): void {
    this.emit({ type: 'sfx', name });
  }
}
