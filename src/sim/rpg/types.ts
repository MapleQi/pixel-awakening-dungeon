import { BiomeId, Difficulty, EquipSlot, ItemRarity, ProjectileShape, WeaponArchetype } from '../core/types';
import { StatKey } from '../stats/statPipeline';

export type ActId = 'academy' | 'tower';
export type AttributeKey = 'log' | 'foc' | 'vit' | 'ins';
export type GemColor = 'red' | 'yellow' | 'green' | 'purple';
export type TacticalSkillId = 'starfall_cleave' | 'singularity_well' | 'aegis_pulse';
export type UltimateSkillId = 'astral_judgment' | 'chronos_domain';

export interface ActiveSkillDef {
  id: TacticalSkillId;
  name: string;
  tag: string;
  iconKey: string;
  accentColor: number;
  cooldown: number;
  wardBreak: number;
  desc: string;
}

export interface UltimateSkillDef {
  id: UltimateSkillId;
  name: string;
  tag: string;
  iconKey: string;
  accentColor: number;
  chargeMax: number;
  wardBreak: number;
  desc: string;
}

export type MechanicId =
  | 'mech_multishot'
  | 'mech_chain_lightning'
  | 'mech_soul_orbs'
  | 'mech_titan_thorns'
  | 'mech_explosive_burst'
  | 'mech_overclock'
  | 'mech_crit_nova'
  | 'mech_dash_echo';

export type ConditionExpr =
  | { type: 'always' }
  | { type: 'clear_chapter'; chapterIndex: number; difficulty?: Difficulty }
  | { type: 'kill_enemies'; count: number }
  | { type: 'enhance_any'; targetLevel: number; allowCraftFallback?: boolean }
  | { type: 'craft_any'; count: number }
  | { type: 'socket_any'; count: number }
  | { type: 'legendary_found'; count: number }
  | { type: 'collect_material'; materialId: string; count: number }
  | { type: 'level_reach'; level: number }
  | { type: 'flag_set'; key: string }
  | { type: 'all_of'; conditions: ConditionExpr[] }
  | { type: 'any_of'; conditions: ConditionExpr[] };

export type WeaponDelivery = 'melee_wave' | 'projectile_fan' | 'mortar_blast' | 'homing_orb' | 'beam';

export interface WeaponAttackDef {
  archetype: WeaponArchetype;
  delivery: WeaponDelivery;
  projShape: ProjectileShape;
  baseCd: number;
  baseCount: number;
  multishotBonus: number;
  spreadRad: number;
  jitterRad?: number;
  speed: number;
  useStatProjSpeed?: boolean;
  radius: number;
  life: number;
  pierce: number;
  homing: number;
  explosiveRadius: number;
  damageMult: number;
  multishotDmgMult?: number;
  waveDamageMult?: number;
  waveColor?: number;
  meleeRadius?: number;
  meleeMultiRadius?: number;
  meleeArc?: number;
  meleeMultiArc?: number;
  recoil: number;
  shakeMag?: number;
  color: number;
  sfx: string;
}

export interface StatAffix {
  stat: StatKey;
  kind: 'flat' | 'pct';
  value: number;
  label: string;
}

export interface ItemTemplate {
  id: string;
  name: string;
  slot: EquipSlot;
  weaponArchetype?: WeaponArchetype;
  attackOverride?: Partial<WeaponAttackDef>;
  iconKey: string;
  spriteKey?: string;
  tier: number; // 1..4 for Act I
  reqLevel: number;
  baseStats: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
  setId?: string;
  defaultLegendaryTrait?: MechanicId;
  desc: string;
}

export interface GemInstance {
  uid: string;
  kind: 'gem' | 'rune';
  gemColor?: GemColor;
  tier?: number; // 1..5
  runeId?: MechanicId;
}

export interface ItemInstance {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipSlot;
  rarity: ItemRarity;
  itemLevel: number;
  affixes: StatAffix[];
  enhanceLevel: number; // 0..15
  enhancePity: number; // 0..100
  socketCount: number; // 0..3
  sockets: Array<GemInstance | null>;
  legendaryTrait?: MechanicId;
  locked?: boolean;
}

export interface SetDef {
  id: string;
  name: string;
  themeColor: string;
  bonuses: Array<{
    pieces: 2 | 4;
    desc: string;
    modifiers?: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
    mechanicId?: MechanicId;
  }>;
}

export interface RuneDef {
  id: MechanicId;
  name: string;
  iconKey: string;
  color: string;
  shortTag: string;
  desc: string;
  tradeoffDesc?: string;
  cpValue: number;
}

export interface RecipeDef {
  id: string;
  templateId: string;
  targetRarity: ItemRarity;
  unlockChapterCleared: number; // 0 = always available, 1 = after Ch.1 clear, etc.
  creditsCost: number;
  materials: Record<string, number>;
  desc: string;
}

export interface MaterialDef {
  id: string;
  name: string;
  iconKey: string;
  rarity: ItemRarity;
  desc: string;
}

export interface ShopOffer {
  id: string;
  kind: 'item' | 'potion' | 'gem' | 'material';
  name: string;
  desc: string;
  iconKey: string;
  creditsCost: number;
  unlockChapterCleared: number;
  templateId?: string;
  rarity?: ItemRarity;
  gemColor?: GemColor;
  gemTier?: number;
  materialId?: string;
  qty?: number;
}

export interface PetDef {
  id: string;
  name: string;
  spriteKey: string;
  rarity: ItemRarity;
  desc: string;
  auraDesc: string;
  pickupRadiusBonus: number;
  creditBonusPct: number;
  assistDmgMult: number;
  assistCooldown: number;
  assistColor: number;
  statBonuses: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
  unlockHint: string;
  unlockCondition?: ConditionExpr;
  shopCost?: number;
}

export interface TitleDef {
  id: string;
  name: string;
  color: string;
  desc: string;
  conditionDesc: string;
  condition: ConditionExpr;
  grantsGraduation?: boolean;
  passiveBonuses: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
}

export interface DialogueLine {
  speaker: string;
  avatarKey: string;
  text: string;
}

export interface QuestDef {
  id: string;
  order: number;
  actId?: ActId;
  title: string;
  kind: 'main' | 'bounty';
  summary: string;
  introDialogue: DialogueLine[];
  completeDialogue: DialogueLine[];
  objective: ConditionExpr;
  grantsGraduation?: boolean;
  rewards: {
    credits: number;
    xp: number;
    materials?: Record<string, number>;
    petId?: string;
    titleId?: string;
    runeId?: MechanicId;
    potions?: number;
  };
}

export interface BiomeThemeDef {
  id: BiomeId;
  name: string;
  floorBase: number;
  floorAlt: number;
  floorAccent: number;
  wallTop: number;
  wallFront: number;
  wallHighlight: number;
  pillarColor: number;
  accentGlow: number;
  fogTint: number;
  torchColor: number;
}

export interface ChapterDef {
  index: number; // 1..4
  id: string;
  actId: ActId;
  name: string;
  subtitle: string;
  biomeId: BiomeId;
  unlockReqChapter: number; // 0 = unlocked from start
  recLevel: Record<Difficulty, number>;
  recCp: Record<Difficulty, number>;
  enemyHpMult: Record<Difficulty, number>;
  enemyDmgMult: Record<Difficulty, number>;
  rewardMult: Record<Difficulty, number>;
  monsterPool: string[];
  bossId: string;
  bossName: string;
  bossIntroLine: string;
  commonMaterialId: string;
  bossCoreMaterialId: string;
  setId?: string;
  dropSummary: string;
}

export interface TownCarpetDef {
  tileX: number;
  tileY: number;
  tileW: number;
  tileH: number;
  pxOffsetX?: number;
  pxOffsetY?: number;
  pxTrimW?: number;
  pxTrimH?: number;
  mainColor: string;
  trimColor: string;
}

export interface TownDecorPropDef {
  spriteKey: string;
  tileX: number;
  tileY: number;
  zOffset?: number;
  fps?: number;
  lightColor?: number;
  lightScale?: number;
  lightAlpha?: number;
  lightOffsetY?: number;
}

export interface TownSceneDef {
  id: string;
  actId: ActId;
  name: string;
  cols: number;
  rows: number;
  spawnTile: { x: number; y: number };
  pillars: Array<[number, number]>;
  npcs: TownNpcDef[];
  lamps: Array<{ tileX: number; tileY: number }>;
  carpets: TownCarpetDef[];
  decorProps: TownDecorPropDef[];
  stainedGlassWindowCols: number[];
  centerAstrolabeTile?: { x: number; y: number };
  theme: BiomeThemeDef;
}

export interface ActDef {
  id: ActId;
  name: string;
  subtitle: string;
  atlasKey: string;
  townDef: TownSceneDef;
  biomes: Record<BiomeId, BiomeThemeDef>;
  chapters: ChapterDef[];
  materials: Record<string, MaterialDef>;
  mainQuests: QuestDef[];
}

export interface PlayerStatsRecord {
  totalKills: number;
  bossKills: number;
  runsCompleted: number;
  runsExtracted: number;
  runsDefeated: number;
  itemsCrafted: number;
  enhancementsDone: number;
  maxEnhanceReached: number;
  gemsSocketed: number;
  legendariesFound: number;
  highestHit: number;
}

export interface RpgSaveProfile {
  version: number;
  act: ActId;
  name: string;
  level: number;
  xp: number;
  statPoints: number;
  allocated: Record<AttributeKey, number>;
  credits: number;
  potions: number;
  materials: Record<string, number>;
  equipped: Partial<Record<EquipSlot, ItemInstance>>;
  inventory: ItemInstance[];
  gems: GemInstance[];
  unlockedPets: string[];
  activePetId: string | null;
  unlockedTitles: string[];
  activeTitleId: string | null;
  activeMainQuestId: string;
  completedQuests: string[];
  bountyKills: number;
  clearedChapters: Record<string, Difficulty[]>; // e.g. { ch1: ['normal', 'elite'] }
  graduated: boolean;
  stats: PlayerStatsRecord;
  /** Extensible story/world progression flags for future Acts & sidequests (V4+). */
  flags?: Record<string, boolean | number>;
  /** Reserved town stash inventory for mid-late game loot hoarding (V4+). */
  stash?: ItemInstance[];
  /** Unlocked Act IDs (V4+). */
  unlockedActs?: ActId[];
  /** Equipped Tactical Active Skill (V5+). */
  activeSkillId?: TacticalSkillId;
  /** Equipped Charged Ultimate Skill (V5+). */
  activeUltimateId?: UltimateSkillId;
  /** Highest cleared Endless Astral Abyss Tier (V5+). */
  abyssBestTier?: number;
}

export type HeroPaletteId =
  | 'academy_default'
  | 'librarian'
  | 'alchemist'
  | 'iron_guard'
  | 'chronos';

export interface HeroVisualLoadout {
  /** Active outfit palette driven by 4pc/2pc Set or equipped Body armor. */
  paletteId: HeroPaletteId;
  /** Human-readable outfit appearance name shown on the Character sheet. */
  outfitLabel: string;
  /** Equipped weapon tier (1..4), rarity, enhance level (+0..+15), and combat/glow colors. */
  weaponTier: number;
  weaponRarity: ItemRarity;
  weaponEnhance: number;
  weaponAccentColor: number;
  weaponSpriteTint: number;
  /** Boots/set-driven dash afterimage & sprint spark trail color. */
  trailColor: number;
  hasEnhancedTrail: boolean;
  /** Subtle ambient mastery aura tier (0 = none, 1 = 2pc/+4/Epic, 2 = 4pc/+8/Legendary). */
  auraTier: 0 | 1 | 2;
  auraColor: number;
}

export interface BuildSummary {
  stats: Record<StatKey, number>;
  combatPower: number;
  /** Estimated Armor DR against current tier enemies (0..0.65) for UI display. */
  armorDrPreview: number;
  /** Hard per-second lifesteal recovery ceiling (12% MaxHP/sec). */
  leechCapPerSec: number;
  weaponArchetype: WeaponArchetype;
  weaponSpriteKey: string;
  visualLoadout: HeroVisualLoadout;
  activeSets: Array<{ setId: string; name: string; count: number; activeTiers: number[] }>;
  activeMechanics: MechanicId[];
  /** Overflow mechanics that exceeded the 3-Core Build Limit. */
  overflowMechanics: MechanicId[];
  activePet: PetDef | null;
  activeTitle: TitleDef | null;
  creditBonusPct: number;
  pickupRadiusBonus: number;
}

export type SpireEventType =
  | 'swarm'
  | 'elite_bounty'
  | 'treasure_rush'
  | 'overload_survival'
  | 'sanctum_pact'
  | 'ambush_blitz'
  | 'cursed_greed'
  | 'arcane_duel'
  | 'meteor_vault'
  | 'boss_trial';

export interface SpireLayerMod {
  id: string;
  name: string;
  shortDesc: string;
  riskBonus: number;
  enemyHpMult?: number;
  enemyDmgMult?: number;
  enemySpeedMult?: number;
  creditBonusPct?: number;
  extraElites?: number;
  extraStones?: number;
  extraGemChance?: number;
  meteorsActive?: boolean;
}

export interface SpireEventDef {
  type: SpireEventType;
  name: string;
  tag: string;
  riskLevel: 'steady' | 'high' | 'golden' | 'tactical' | 'boss';
  accentColor: number;
  iconKey: string;
  desc: string;
  riskBonus: number;
  timedSec?: number;
  wavesTotal: number;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpeedMult?: number;
  eliteCount: number;
  bonusEquipChance: number;
  meteorsActive?: boolean;
  bonusChest?: boolean;
}

export interface SpireBlessingDef {
  id: string;
  name: string;
  iconKey: string;
  shortDesc: string;
  modifiers: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
  instantHealPct?: number;
  instantShieldPct?: number;
  extraRiskBonus?: number;
}

export interface SpireChoiceCard {
  id: string;
  nextLayer: number;
  event: SpireEventDef;
  mod?: SpireLayerMod;
  blessing: SpireBlessingDef;
  titleOverride?: string;
  descOverride?: string;
  riskBonus: number;
  bossOverdrive: boolean;
}

export interface SpirePortalEntity {
  x: number;
  y: number;
  kind: 'ascend' | 'victory';
  active: boolean;
}

export interface SpireWarpBanner {
  id: number;
  layer: number;
  maxLayers: number;
  eventName: string;
  modName?: string;
  blessingName?: string;
  lootMult: number;
  accentColor: number;
  isBoss: boolean;
}

export interface SpireRunState {
  currentLayer: number;
  maxLayers: number;
  /** 0 = standard chapter Spire; >= 1 = Endgame Endless Astral Abyss Tier */
  abyssTier: number;
  abyssAffixName?: string;
  eventType: SpireEventType;
  eventName: string;
  eventTag: string;
  activeMod: SpireLayerMod | null;
  accentColor: number;
  lootMult: number;
  bossOverdrive: boolean;
  timerRemaining: number;
  timerTotal: number;
  wavesSpawned: number;
  wavesTotal: number;
  waveSpawnCd: number;
  hazardCd: number;
  layerCleared: boolean;
  layerTransitionTimer: number;
  spirePortal: SpirePortalEntity | null;
  layerHistory: Array<{ layer: number; eventType: SpireEventType; cleared: boolean }>;
  activeBlessings: SpireBlessingDef[];
  pendingChoices: SpireChoiceCard[];
}

export interface RunLootTracker {
  chapterIndex: number;
  difficulty: Difficulty;
  abyssTier?: number;
  xpGained: number;
  levelsGained: number;
  creditsCollected: number;
  materialsCollected: Record<string, number>;
  itemsCollected: ItemInstance[];
  gemsCollected: GemInstance[];
  kills: number;
  layersCleared: number;
  maxLayers: number;
  finalLootMult: number;
  bossDefeated: boolean;
  extractedCleanly: boolean;
  lostCredits: number;
  lostMaterials: Record<string, number>;
  recentToasts: Array<{ id: number; text: string; color: string }>;
}

export interface TownNpcDef {
  id: 'mentor' | 'blacksmith' | 'merchant' | 'armorer' | 'portal_dungeon' | 'portal_tower';
  name: string;
  roleTag: string;
  spriteKey: string;
  tileX: number;
  tileY: number;
  glowColor: number;
}
