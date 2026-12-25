import { GemColor, RecipeDef, ShopOffer } from '../../sim/rpg/types';
import { StatKey } from '../../sim/stats/statPipeline';

export interface GemSpec {
  color: GemColor;
  name: string;
  iconKey: string;
  hex: string;
  stat: StatKey;
  kind: 'flat' | 'pct';
  tierValues: [number, number, number, number, number]; // Lv.1..Lv.5
  statLabel: string;
}

export const GEM_SPECS: Record<GemColor, GemSpec> = {
  red: {
    color: 'red',
    name: '赤炎逻辑宝石',
    iconKey: 'icon_gem_red',
    hex: '#f87171',
    stat: 'damage',
    kind: 'flat',
    tierValues: [8, 18, 36, 68, 120],
    statLabel: '攻击力',
  },
  yellow: {
    color: 'yellow',
    name: '流光专注宝石',
    iconKey: 'icon_gem_yellow',
    hex: '#facc15',
    stat: 'attackSpeed',
    kind: 'pct',
    tierValues: [0.06, 0.11, 0.17, 0.24, 0.34],
    statLabel: '攻击速度',
  },
  green: {
    color: 'green',
    name: '翠玉体力宝石',
    iconKey: 'icon_gem_green',
    hex: '#4ade80',
    stat: 'maxHp',
    kind: 'flat',
    tierValues: [35, 78, 155, 290, 520],
    statLabel: '最大生命',
  },
  purple: {
    color: 'purple',
    name: '星渊灵能宝石',
    iconKey: 'icon_gem_purple',
    hex: '#c084fc',
    stat: 'lifesteal',
    kind: 'flat',
    tierValues: [0.025, 0.045, 0.07, 0.1, 0.14],
    statLabel: '生命偷取',
  },
};

export interface EnhanceStepRule {
  nextLevel: number; // 1..15
  successRate: number; // 0..1
  pityGainOnFail: number; // 0..100
  creditsCost: number;
  stoneCost: number;
}

/**
 * Steady Pity Enhancement (+1 ~ +15):
 * NEVER destroys or downgrades equipment!
 * +1..+5 are 100% guaranteed; +6..+15 accumulate pity blessing on fail until 100% guaranteed.
 */
export const ENHANCE_TABLE: EnhanceStepRule[] = [
  { nextLevel: 1, successRate: 1.0, pityGainOnFail: 100, creditsCost: 45, stoneCost: 1 },
  { nextLevel: 2, successRate: 1.0, pityGainOnFail: 100, creditsCost: 70, stoneCost: 2 },
  { nextLevel: 3, successRate: 1.0, pityGainOnFail: 100, creditsCost: 105, stoneCost: 3 },
  { nextLevel: 4, successRate: 1.0, pityGainOnFail: 100, creditsCost: 150, stoneCost: 4 },
  { nextLevel: 5, successRate: 1.0, pityGainOnFail: 100, creditsCost: 210, stoneCost: 5 },
  { nextLevel: 6, successRate: 0.8, pityGainOnFail: 40, creditsCost: 290, stoneCost: 6 },
  { nextLevel: 7, successRate: 0.72, pityGainOnFail: 35, creditsCost: 390, stoneCost: 8 },
  { nextLevel: 8, successRate: 0.64, pityGainOnFail: 34, creditsCost: 520, stoneCost: 10 },
  { nextLevel: 9, successRate: 0.56, pityGainOnFail: 30, creditsCost: 680, stoneCost: 12 },
  { nextLevel: 10, successRate: 0.48, pityGainOnFail: 28, creditsCost: 880, stoneCost: 15 },
  { nextLevel: 11, successRate: 0.42, pityGainOnFail: 26, creditsCost: 1150, stoneCost: 18 },
  { nextLevel: 12, successRate: 0.36, pityGainOnFail: 25, creditsCost: 1480, stoneCost: 22 },
  { nextLevel: 13, successRate: 0.32, pityGainOnFail: 25, creditsCost: 1880, stoneCost: 26 },
  { nextLevel: 14, successRate: 0.28, pityGainOnFail: 25, creditsCost: 2350, stoneCost: 30 },
  { nextLevel: 15, successRate: 0.25, pityGainOnFail: 25, creditsCost: 2950, stoneCost: 36 },
];

export const CRAFT_RECIPES: RecipeDef[] = [
  // Ch.1 targeted blue crafting (achievable after ~3-5 slow-burn runs of Ch.1!)
  {
    id: 'rcp_pen_t1_rare',
    templateId: 'wpn_pen_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 140,
    materials: { mat_paper: 8, core_ch1: 1 },
    desc: '定向打造 1 孔稀有光绘钢笔剑，平稳过渡到第一章精英与第二章。',
  },
  {
    id: 'rcp_cube_t1_rare',
    templateId: 'wpn_cube_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 140,
    materials: { mat_paper: 8, core_ch1: 1 },
    desc: '定向打造 1 孔稀有演算魔方枪，极速连射流起步武器。',
  },
  {
    id: 'rcp_body_t1_rare',
    templateId: 'body_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 125,
    materials: { mat_paper: 7, core_ch1: 1 },
    desc: '书库学者套装核心胸甲，自带 1 孔位。',
  },
  // Ch.2 targeted epic crafting
  {
    id: 'rcp_pen_t2_epic',
    templateId: 'wpn_pen_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 420,
    materials: { mat_paper: 10, mat_crystal: 12, core_ch2: 2 },
    desc: '打造 2 孔史诗二阶斩舰笔（书库学者套装部件），战力质变！',
  },
  {
    id: 'rcp_cube_t2_epic',
    templateId: 'wpn_cube_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 420,
    materials: { mat_crystal: 14, core_ch2: 2 },
    desc: '打造 2 孔史诗过载脉冲演算枪（炼金过载套装部件）。',
  },
  {
    id: 'rcp_cannon_t2_epic',
    templateId: 'wpn_cannon_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 440,
    materials: { mat_crystal: 14, core_ch2: 2 },
    desc: '打造 2 孔史诗反应釜重型轰鸣炮，爆裂清场核心。',
  },
  {
    id: 'rcp_staff_t2_epic',
    templateId: 'wpn_staff_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 420,
    materials: { mat_paper: 10, mat_crystal: 12, core_ch2: 2 },
    desc: '打造 2 孔史诗古籍星轨权杖，追踪穿透法球大成。',
  },
  {
    id: 'rcp_body_t2_epic',
    templateId: 'body_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 360,
    materials: { mat_crystal: 12, core_ch2: 1 },
    desc: '打造 2 孔史诗炼金大衣，扛住第三章重击的坚实防线。',
  },
  // Ch.3 targeted epic/legendary crafting
  {
    id: 'rcp_cube_t3_leg',
    templateId: 'wpn_cube_t3',
    targetRarity: 'legendary',
    unlockChapterCleared: 2,
    creditsCost: 1180,
    materials: { mat_iron: 18, core_ch3: 3, enhance_stone: 8 },
    desc: '打造 3 孔传说【铁血加特林魔方】，自带超频攻速破限特效！',
  },
  {
    id: 'rcp_pen_t3_leg',
    templateId: 'wpn_pen_t3',
    targetRarity: 'legendary',
    unlockChapterCleared: 2,
    creditsCost: 1180,
    materials: { mat_iron: 18, core_ch3: 3, enhance_stone: 8 },
    desc: '打造 3 孔传说【星铸碎空光刃笔】，自带暴击星辉新星特效！',
  },
  {
    id: 'rcp_body_t3_epic',
    templateId: 'body_t3',
    targetRarity: 'epic',
    unlockChapterCleared: 2,
    creditsCost: 780,
    materials: { mat_iron: 15, core_ch3: 2 },
    desc: '打造 2 孔三阶铁血配重训练甲，攻防一体。',
  },
  // Ch.4 Graduation Legendary crafting
  {
    id: 'rcp_pen_t4_leg',
    templateId: 'wpn_pen_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 2600,
    materials: { mat_stardust: 24, core_ch4: 3, enhance_stone: 16 },
    desc: '锻造第一幕终极毕业神器【时律断章光笔剑】，3孔+钟楼时律套装！',
  },
  {
    id: 'rcp_cube_t4_leg',
    templateId: 'wpn_cube_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 2600,
    materials: { mat_stardust: 24, core_ch4: 3, enhance_stone: 16 },
    desc: '锻造第一幕终极毕业神器【星界终末连射魔方】，3孔+攻速破限！',
  },
  {
    id: 'rcp_body_t4_leg',
    templateId: 'body_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 2200,
    materials: { mat_stardust: 20, core_ch4: 2, enhance_stone: 12 },
    desc: '锻造第一幕终极毕业胸甲【星象首席星辰法袍】，3孔+海量减伤！',
  },
];

export const SHOP_OFFERS: ShopOffer[] = [
  {
    id: 'shop_potion',
    kind: 'potion',
    name: '星辉浓缩活力剂',
    desc: '副本中按 Q（或点药瓶）立刻回复 45% 最大生命值，硬核开荒必备！',
    iconKey: 'icon_potion',
    creditsCost: 35,
    unlockChapterCleared: 0,
    qty: 1,
  },
  {
    id: 'shop_enhance_stone',
    kind: 'material',
    name: '星辉强化石 ×3',
    desc: '用于炼金工坊稳健强化装备的基础结晶。',
    iconKey: 'icon_enhance_stone',
    creditsCost: 110,
    unlockChapterCleared: 0,
    materialId: 'enhance_stone',
    qty: 3,
  },
  {
    id: 'shop_wpn_cube_t1',
    kind: 'item',
    name: '精良 · 演算魔方枪',
    desc: '想换连射枪械手感？直接入手一把精良底材过渡。',
    iconKey: 'icon_wpn_cube',
    creditsCost: 95,
    unlockChapterCleared: 0,
    templateId: 'wpn_cube_t1',
    rarity: 'uncommon',
  },
  {
    id: 'shop_wpn_cannon_t1',
    kind: 'item',
    name: '精良 · 炼金爆裂炮',
    desc: '重火力范围轰炸，适合喜欢一炮清群怪的见习生。',
    iconKey: 'icon_wpn_cannon',
    creditsCost: 105,
    unlockChapterCleared: 0,
    templateId: 'wpn_cannon_t1',
    rarity: 'uncommon',
  },
  {
    id: 'shop_wpn_staff_t1',
    kind: 'item',
    name: '精良 · 星辉见习教鞭',
    desc: '自动追踪穿透法球，风筝 Boss 极其省心。',
    iconKey: 'icon_wpn_staff',
    creditsCost: 100,
    unlockChapterCleared: 0,
    templateId: 'wpn_staff_t1',
    rarity: 'uncommon',
  },
  {
    id: 'shop_body_t1',
    kind: 'item',
    name: '精良 · 星辉制式学徒袍',
    desc: '扎实提升前期生命与护甲，稳过第一章旧书库。',
    iconKey: 'icon_body',
    creditsCost: 90,
    unlockChapterCleared: 0,
    templateId: 'body_t1',
    rarity: 'uncommon',
  },
  {
    id: 'shop_gem_red',
    kind: 'gem',
    name: 'Lv.1 赤炎逻辑宝石',
    desc: '镶嵌至带孔装备提供 +8 攻击力，3 颗可合成更高级宝石。',
    iconKey: 'icon_gem_red',
    creditsCost: 140,
    unlockChapterCleared: 0,
    gemColor: 'red',
    gemTier: 1,
  },
  {
    id: 'shop_gem_yellow',
    kind: 'gem',
    name: 'Lv.1 流光专注宝石',
    desc: '镶嵌至带孔装备提供 +6% 攻击速度。',
    iconKey: 'icon_gem_yellow',
    creditsCost: 140,
    unlockChapterCleared: 0,
    gemColor: 'yellow',
    gemTier: 1,
  },
  {
    id: 'shop_gem_green',
    kind: 'gem',
    name: 'Lv.1 翠玉体力宝石',
    desc: '镶嵌至带孔装备提供 +35 最大生命。',
    iconKey: 'icon_gem_green',
    creditsCost: 140,
    unlockChapterCleared: 0,
    gemColor: 'green',
    gemTier: 1,
  },
  {
    id: 'shop_body_t2',
    kind: 'item',
    name: '稀有 · 耐酸炼金实验大衣',
    desc: '自带 1 孔位的二阶防具，通关第一章后开放供应。',
    iconKey: 'icon_body',
    creditsCost: 340,
    unlockChapterCleared: 1,
    templateId: 'body_t2',
    rarity: 'rare',
  },
  {
    id: 'shop_acc_t2',
    kind: 'item',
    name: '稀有 · 嗜血炼金怀表',
    desc: '提供宝贵的吸血与暴击率，显著增强长线续航。',
    iconKey: 'icon_accessory',
    creditsCost: 380,
    unlockChapterCleared: 1,
    templateId: 'acc_t2',
    rarity: 'rare',
  },
];
