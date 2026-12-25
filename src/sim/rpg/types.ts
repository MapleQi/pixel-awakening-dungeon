import { BiomeId, Difficulty, EquipSlot, ItemRarity, WeaponArchetype } from '../core/types';
import { StatKey } from '../stats/statPipeline';

export type ActId = 'academy' | 'tower';
export type AttributeKey = 'log' | 'foc' | 'vit' | 'ins';
export type GemColor = 'red' | 'yellow' | 'green' | 'purple';

export type MechanicId =
  | 'mech_multishot'
  | 'mech_chain_lightning'
  | 'mech_soul_orbs'
  | 'mech_titan_thorns'
  | 'mech_explosive_burst'
  | 'mech_overclock'
  | 'mech_crit_nova'
  | 'mech_dash_echo';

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
  shopCost?: number;
}

export interface TitleDef {
  id: string;
  name: string;
  color: string;
  desc: string;
  conditionDesc: string;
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
  title: string;
  kind: 'main' | 'bounty';
  summary: string;
  introDialogue: DialogueLine[];
  completeDialogue: DialogueLine[];
  objective:
    | { type: 'clear_chapter'; chapterIndex: number; difficulty?: Difficulty }
    | { type: 'kill_enemies'; count: number }
    | { type: 'enhance_any'; targetLevel: number }
    | { type: 'craft_any'; count: number }
    | { type: 'socket_any'; count: number };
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
}

export interface BuildSummary {
  stats: Record<StatKey, number>;
  combatPower: number;
  weaponArchetype: WeaponArchetype;
  weaponSpriteKey: string;
  activeSets: Array<{ setId: string; name: string; count: number; activeTiers: number[] }>;
  activeMechanics: MechanicId[];
  activePet: PetDef | null;
  activeTitle: TitleDef | null;
  creditBonusPct: number;
  pickupRadiusBonus: number;
}

export interface RunLootTracker {
  chapterIndex: number;
  difficulty: Difficulty;
  xpGained: number;
  levelsGained: number;
  creditsCollected: number;
  materialsCollected: Record<string, number>;
  itemsCollected: ItemInstance[];
  gemsCollected: GemInstance[];
  kills: number;
  bossDefeated: boolean;
  extractedCleanly: boolean;
  lostCredits: number;
  lostMaterials: Record<string, number>;
  recentToasts: Array<{ id: number; text: string; color: string }>;
}

export interface TownNpcDef {
  id: 'mentor' | 'blacksmith' | 'merchant' | 'portal_dungeon' | 'portal_tower';
  name: string;
  roleTag: string;
  spriteKey: string;
  tileX: number;
  tileY: number;
  glowColor: number;
}
