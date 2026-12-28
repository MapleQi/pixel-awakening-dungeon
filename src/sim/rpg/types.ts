import { BiomeId, EquipSlot, GearCategory, ItemRarity, ProjectileShape, WeaponArchetype } from '../core/types';
import { StatKey } from '../stats/statPipeline';

export type ActId = 'academy' | 'tower';
export type AttributeKey = 'log' | 'foc' | 'vit' | 'ins';
export type GemColor = 'red' | 'blue' | 'green';
export type FixedSkillId = 'starlight_shock' | 'gravity_trap' | 'starlight_frenzy';
export type UltimateSkillId = 'astral_judgment' | 'meteor_wrath';

export interface ActiveSkillDef {
  id: FixedSkillId;
  slotIndex: 0 | 1 | 2;
  keyLabel: string;
  name: string;
  tag: string;
  iconKey: string;
  accentColor: number;
  cooldown: number;
  wardBreak: number;
  unlockHint: string;
  desc: string;
}

export interface UltimateSkillDef {
  id: UltimateSkillId;
  name: string;
  tag: string;
  iconKey: string;
  accentColor: number;
  cooldown: number;
  wardBreak: number;
  unlockHint: string;
  desc: string;
}

export type ConditionExpr =
  | { type: 'always' }
  | { type: 'clear_floor'; floor: number }
  | { type: 'clear_chapter'; chapterIndex: number }
  | { type: 'kill_enemies'; count: number }
  | { type: 'enhance_any'; targetLevel: number }
  | { type: 'advance_any'; count: number }
  | { type: 'socket_any'; count: number }
  | { type: 'collect_material'; materialId: string; count: number }
  | { type: 'level_reach'; level: number }
  | { type: 'flag_set'; key: string }
  | { type: 'all_of'; conditions: ConditionExpr[] }
  | { type: 'any_of'; conditions: ConditionExpr[] };

export type WeaponDelivery = 'melee_fan' | 'gun_shot' | 'staff_blast';

export interface WeaponAttackDef {
  archetype: WeaponArchetype;
  delivery: WeaponDelivery;
  projShape: ProjectileShape;
  /** Attacks per second at base attackSpeed = 1.0 */
  attacksPerSec: number;
  baseCd: number;
  speed: number;
  radius: number;
  life: number;
  pierce: number;
  explosiveRadius: number;
  meleeRadius?: number;
  meleeArc?: number;
  /** Sword flame ignite DOT */
  burnDmgPerSec?: number;
  burnDurationSec?: number;
  /** Staff windup charge before firing */
  castWindupSec?: number;
  recoil: number;
  shakeMag?: number;
  color: number;
  sfx: string;
  hitSfx: string;
}

export interface ItemTemplate {
  id: string;
  name: string;
  slot: EquipSlot;
  category: GearCategory;
  weaponArchetype?: WeaponArchetype;
  iconKey: string;
  spriteKey?: string;
  tier: number; // 1 = Chapter 1, 2 = Chapter 2 (advance target)
  nextTemplateId?: string;
  socketCount: number;
  rarity: ItemRarity;
  baseStats: Array<{ stat: StatKey; kind: 'flat' | 'pct'; value: number }>;
  desc: string;
}

export interface GemInstance {
  uid: string;
  kind: 'gem';
  gemColor: GemColor;
  tier: number; // 1..5
}

export interface ItemInstance {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipSlot;
  rarity: ItemRarity;
  tier: number;
  enhanceLevel: number; // 0..20
  socketCount: number; // 1 for T1, 2 for T2
  sockets: Array<GemInstance | null>;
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
  kind: 'potion' | 'gem';
  name: string;
  desc: string;
  iconKey: string;
  creditsCost: number;
  gemColor?: GemColor;
  gemTier?: number;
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
  rewards: {
    credits: number;
    xp: number;
    petId?: string;
    titleId?: string;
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
  index: number; // 1..4 (only 1 unlocked in Ch.1 Benchmark build)
  id: string;
  actId: ActId;
  name: string;
  subtitle: string;
  biomeId: BiomeId;
  /** True for Ch.2..4 locked placeholders */
  lockedPlaceholder?: boolean;
  totalFloors: number;
  miniBossFloor: number;
  bossFloor: number;
  miniBossId: string;
  miniBossName: string;
  bossId: string;
  bossName: string;
  bossIntroLine: string;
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
  miniBossKills: number;
  bossKills: number;
  runsCompleted: number;
  runsExtracted: number;
  runsDefeated: number;
  enhancementsDone: number;
  maxEnhanceReached: number;
  advancesDone: number;
  gemsSocketed: number;
  highestHit: number;
}

export interface RpgSaveProfile {
  version: number;
  act: ActId;
  name: string;
  /** Whether the player has completed the opening 1-of-3 starter weapon selection */
  starterWeaponChosen: boolean;
  /** Highest floor cleared in Chapter 1 Old Library (0..8) */
  ch1MaxClearedFloor: number;
  /** Unlocked starting floors in Chapter 1: [1], [1,4], [1,4,8] */
  ch1UnlockedStartFloors: number[];
  level: number;
  xp: number;
  statPoints: number;
  allocated: Record<AttributeKey, number>;
  credits: number;
  potions: number;
  materials: Record<string, number>;
  equipped: Partial<Record<EquipSlot, ItemInstance>>;
  /** Holds alternative owned weapons (e.g., bought from Baron for independent 3-line growth) */
  inventory: ItemInstance[];
  gems: GemInstance[];
  unlockedPets: string[];
  activePetId: string | null;
  unlockedTitles: string[];
  activeTitleId: string | null;
  activeMainQuestId: string;
  completedQuests: string[];
  bountyKills: number;
  clearedChapters: Record<string, boolean>;
  flags?: Record<string, boolean | number>;
  activeUltimateId?: UltimateSkillId;
  stats: PlayerStatsRecord;
}

export type HeroPaletteId =
  | 'academy_default'
  | 'librarian'
  | 'alchemist'
  | 'iron_guard'
  | 'chronos';

export interface HeroVisualLoadout {
  paletteId: HeroPaletteId;
  outfitLabel: string;
  weaponTier: number;
  weaponRarity: ItemRarity;
  weaponEnhance: number;
  weaponAccentColor: number;
  weaponSpriteTint: number;
  trailColor: number;
  hasEnhancedTrail: boolean;
  auraTier: 0 | 1 | 2;
  auraColor: number;
}

export interface BuildSummary {
  stats: Record<StatKey, number>;
  combatPower: number;
  armorDrPreview: number;
  weaponArchetype: WeaponArchetype;
  weaponSpriteKey: string;
  visualLoadout: HeroVisualLoadout;
  activePet: PetDef | null;
  activeTitle: TitleDef | null;
  creditBonusPct: number;
  pickupRadiusBonus: number;
}

export interface FloorTransitionBanner {
  id: number;
  floor: number;
  maxFloors: number;
  floorName: string;
  subtitle: string;
  accentColor: number;
  isBoss: boolean;
}

export interface LibraryRunState {
  startFloor: number;
  currentFloor: number;
  maxFloors: number;
  floorName: string;
  floorSubtitle: string;
  /** Number of encounter segments triggered vs total on this floor */
  segmentsTriggered: number;
  segmentsTotal: number;
  /** Total non-summoned monsters spawned & defeated on this floor */
  floorKills: number;
  floorTargetKills: number;
  floorCleared: boolean;
  hasExtractionPoint: boolean;
  stairsPos: { x: number; y: number };
  extractPos: { x: number; y: number } | null;
  /** Floors cleared during this single run */
  floorsClearedThisRun: number[];
  /** Tutorial / guidance banner on Floor 1 */
  tutorialHint: string | null;
}

export interface RunLootTracker {
  chapterIndex: number;
  startFloor: number;
  reachedFloor: number;
  xpGained: number;
  levelsGained: number;
  creditsCollected: number;
  materialsCollected: Record<string, number>;
  gemsCollected: Array<{ color: GemColor; tier: number }>;
  kills: number;
  floorsCleared: number;
  newlyUnlockedStartFloors: number[];
  miniBossDefeated: boolean;
  bossDefeated: boolean;
  extractedCleanly: boolean;
  lostCredits: number;
  lostMaterials: Record<string, number>;
  lostGems: Array<{ color: GemColor; tier: number }>;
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
