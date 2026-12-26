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
    tierValues: [5, 11, 20, 32, 48],
    statLabel: '攻击力',
  },
  yellow: {
    color: 'yellow',
    name: '流光专注宝石',
    iconKey: 'icon_gem_yellow',
    hex: '#facc15',
    stat: 'attackSpeed',
    kind: 'pct',
    tierValues: [0.04, 0.07, 0.11, 0.16, 0.22],
    statLabel: '攻击速度',
  },
  green: {
    color: 'green',
    name: '翠玉体力宝石',
    iconKey: 'icon_gem_green',
    hex: '#4ade80',
    stat: 'maxHp',
    kind: 'flat',
    tierValues: [28, 56, 98, 155, 230],
    statLabel: '最大生命',
  },
  purple: {
    color: 'purple',
    name: '星渊灵能宝石',
    iconKey: 'icon_gem_purple',
    hex: '#c084fc',
    stat: 'lifesteal',
    kind: 'flat',
    tierValues: [0.015, 0.025, 0.038, 0.052, 0.07],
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
 * V5 Hardcore Slow-Burn pacing: +1..+5 steady early investment; +6..+15 long-term chase.
 */
export const ENHANCE_TABLE: EnhanceStepRule[] = [
  { nextLevel: 1, successRate: 1.0, pityGainOnFail: 100, creditsCost: 60, stoneCost: 1 },
  { nextLevel: 2, successRate: 1.0, pityGainOnFail: 100, creditsCost: 95, stoneCost: 2 },
  { nextLevel: 3, successRate: 1.0, pityGainOnFail: 100, creditsCost: 145, stoneCost: 3 },
  { nextLevel: 4, successRate: 1.0, pityGainOnFail: 100, creditsCost: 210, stoneCost: 5 },
  { nextLevel: 5, successRate: 1.0, pityGainOnFail: 100, creditsCost: 300, stoneCost: 7 },
  { nextLevel: 6, successRate: 0.78, pityGainOnFail: 35, creditsCost: 420, stoneCost: 9 },
  { nextLevel: 7, successRate: 0.68, pityGainOnFail: 34, creditsCost: 580, stoneCost: 12 },
  { nextLevel: 8, successRate: 0.58, pityGainOnFail: 30, creditsCost: 780, stoneCost: 15 },
  { nextLevel: 9, successRate: 0.5, pityGainOnFail: 28, creditsCost: 1040, stoneCost: 19 },
  { nextLevel: 10, successRate: 0.44, pityGainOnFail: 26, creditsCost: 1380, stoneCost: 24 },
  { nextLevel: 11, successRate: 0.38, pityGainOnFail: 25, creditsCost: 1800, stoneCost: 30 },
  { nextLevel: 12, successRate: 0.32, pityGainOnFail: 25, creditsCost: 2350, stoneCost: 36 },
  { nextLevel: 13, successRate: 0.28, pityGainOnFail: 25, creditsCost: 3000, stoneCost: 44 },
  { nextLevel: 14, successRate: 0.24, pityGainOnFail: 25, creditsCost: 3800, stoneCost: 52 },
  { nextLevel: 15, successRate: 0.2, pityGainOnFail: 25, creditsCost: 4800, stoneCost: 62 },
];

export const CRAFT_RECIPES: RecipeDef[] = [
  // Ch.1 targeted Rare crafting (primary early gear upgrade path)
  {
    id: 'rcp_pen_t1_rare',
    templateId: 'wpn_pen_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 220,
    materials: { mat_paper: 12, core_ch1: 2 },
    desc: '定向打造 1 孔稀有光绘钢笔剑，平稳过渡第一章与精英难度。',
  },
  {
    id: 'rcp_cube_t1_rare',
    templateId: 'wpn_cube_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 220,
    materials: { mat_paper: 12, core_ch1: 2 },
    desc: '定向打造 1 孔稀有演算魔方枪，极速连射流起步武器。',
  },
  {
    id: 'rcp_body_t1_rare',
    templateId: 'body_t1',
    targetRarity: 'rare',
    unlockChapterCleared: 0,
    creditsCost: 195,
    materials: { mat_paper: 10, core_ch1: 1 },
    desc: '书库学者套装核心胸甲，自带 1 孔位与扎实护甲值。',
  },
  // Ch.2 targeted Epic crafting (true set backbone — cannot be skipped at shop!)
  {
    id: 'rcp_pen_t2_epic',
    templateId: 'wpn_pen_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 680,
    materials: { mat_paper: 14, mat_crystal: 18, core_ch2: 3 },
    desc: '打造 2 孔史诗二阶斩舰笔（书库学者套装部件），二章攻坚主力！',
  },
  {
    id: 'rcp_cube_t2_epic',
    templateId: 'wpn_cube_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 680,
    materials: { mat_crystal: 20, core_ch2: 3 },
    desc: '打造 2 孔史诗过载脉冲演算枪（炼金过载套装部件）。',
  },
  {
    id: 'rcp_cannon_t2_epic',
    templateId: 'wpn_cannon_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 700,
    materials: { mat_crystal: 20, core_ch2: 3 },
    desc: '打造 2 孔史诗反应釜重型轰鸣炮，爆裂清场核心。',
  },
  {
    id: 'rcp_staff_t2_epic',
    templateId: 'wpn_staff_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 680,
    materials: { mat_paper: 14, mat_crystal: 18, core_ch2: 3 },
    desc: '打造 2 孔史诗古籍星轨权杖，追踪穿透法球大成。',
  },
  {
    id: 'rcp_body_t2_epic',
    templateId: 'body_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 590,
    materials: { mat_crystal: 18, core_ch2: 2 },
    desc: '打造 2 孔史诗炼金大衣，扛住第三章高压弹幕的防线。',
  },
  {
    id: 'rcp_head_t2_epic',
    templateId: 'head_t2',
    targetRarity: 'epic',
    unlockChapterCleared: 1,
    creditsCost: 520,
    materials: { mat_crystal: 16, core_ch2: 2 },
    desc: '打造 2 孔史诗防爆护目学者帽，凑齐炼金套装关键组件。',
  },
  // Ch.3 targeted Epic & Legendary crafting
  {
    id: 'rcp_body_t3_epic',
    templateId: 'body_t3',
    targetRarity: 'epic',
    unlockChapterCleared: 2,
    creditsCost: 1250,
    materials: { mat_iron: 24, core_ch3: 3 },
    desc: '打造 2 孔三阶铁血配重训练甲，攻防一体。',
  },
  {
    id: 'rcp_cube_t3_leg',
    templateId: 'wpn_cube_t3',
    targetRarity: 'legendary',
    unlockChapterCleared: 2,
    creditsCost: 2150,
    materials: { mat_iron: 30, core_ch3: 5, enhance_stone: 14 },
    desc: '锻造传说【铁血加特林魔方】，自带超频攻速破限特效！',
  },
  {
    id: 'rcp_pen_t3_leg',
    templateId: 'wpn_pen_t3',
    targetRarity: 'legendary',
    unlockChapterCleared: 2,
    creditsCost: 2150,
    materials: { mat_iron: 30, core_ch3: 5, enhance_stone: 14 },
    desc: '锻造传说【星铸碎空光刃笔】，自带暴击星辉新星特效！',
  },
  {
    id: 'rcp_cannon_t3_leg',
    templateId: 'wpn_cannon_t3',
    targetRarity: 'legendary',
    unlockChapterCleared: 2,
    creditsCost: 2200,
    materials: { mat_iron: 30, core_ch3: 5, enhance_stone: 14 },
    desc: '锻造传说【重力坍缩炼金炮】，自带巨神血牛反伤特性！',
  },
  // Ch.4 Graduation Legendary crafting (long-term endgame chase)
  {
    id: 'rcp_pen_t4_leg',
    templateId: 'wpn_pen_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 4200,
    materials: { mat_stardust: 38, core_ch4: 5, enhance_stone: 24 },
    desc: '锻造毕业神器【时律断章光笔剑】，钟楼时律套装核心！',
  },
  {
    id: 'rcp_cube_t4_leg',
    templateId: 'wpn_cube_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 4200,
    materials: { mat_stardust: 38, core_ch4: 5, enhance_stone: 24 },
    desc: '锻造毕业神器【星界终末连射魔方】，冲击无尽星渊利器！',
  },
  {
    id: 'rcp_cannon_t4_leg',
    templateId: 'wpn_cannon_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 4300,
    materials: { mat_stardust: 38, core_ch4: 5, enhance_stone: 24 },
    desc: '锻造毕业神器【星陨坍缩终审炮】，钟楼时律套装重炮！',
  },
  {
    id: 'rcp_staff_t4_leg',
    templateId: 'wpn_staff_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 4200,
    materials: { mat_stardust: 38, core_ch4: 5, enhance_stone: 24 },
    desc: '锻造毕业神器【天体时轨圣杖】，灵能星轨流毕业法杖！',
  },
  {
    id: 'rcp_body_t4_leg',
    templateId: 'body_t4',
    targetRarity: 'legendary',
    unlockChapterCleared: 3,
    creditsCost: 3600,
    materials: { mat_stardust: 32, core_ch4: 4, enhance_stone: 18 },
    desc: '锻造毕业胸甲【星象首席星辰法袍】，高额护甲值与减伤！',
  },
];

export const SHOP_OFFERS: ShopOffer[] = [
  {
    id: 'shop_potion',
    kind: 'potion',
    name: '星辉浓缩活力剂',
    desc: '试炼中按 Q（或点药瓶）立刻回复 45% 最大生命值，硬核深潜必备！',
    iconKey: 'icon_potion',
    creditsCost: 45,
    unlockChapterCleared: 0,
    qty: 1,
  },
  {
    id: 'shop_potion_pack',
    kind: 'potion',
    name: '星辉活力剂提箱 ×3',
    desc: '一次性备足 3 瓶活力剂，连续冲击 5 层试炼更从容。',
    iconKey: 'icon_potion',
    creditsCost: 120,
    unlockChapterCleared: 0,
    qty: 3,
  },
  {
    id: 'shop_enhance_stone',
    kind: 'material',
    name: '星辉强化石 ×3',
    desc: '用于炼金工坊稳健强化装备的基础结晶。',
    iconKey: 'icon_enhance_stone',
    creditsCost: 150,
    unlockChapterCleared: 0,
    materialId: 'enhance_stone',
    qty: 3,
  },
  {
    id: 'shop_enhance_stone_pack',
    kind: 'material',
    name: '星辉强化石礼盒 ×10',
    desc: '高阶冲刺 +8~+15 强化必备的大宗强化石补给。',
    iconKey: 'icon_enhance_stone',
    creditsCost: 460,
    unlockChapterCleared: 1,
    materialId: 'enhance_stone',
    qty: 10,
  },
  {
    id: 'shop_gem_red',
    kind: 'gem',
    name: 'Lv.1 赤炎逻辑宝石',
    desc: '镶嵌至带孔装备提供 +5 攻击力，3 颗可合成更高级宝石。',
    iconKey: 'icon_gem_red',
    creditsCost: 195,
    unlockChapterCleared: 0,
    gemColor: 'red',
    gemTier: 1,
  },
  {
    id: 'shop_gem_yellow',
    kind: 'gem',
    name: 'Lv.1 流光专注宝石',
    desc: '镶嵌至带孔装备提供 +4% 攻击速度。',
    iconKey: 'icon_gem_yellow',
    creditsCost: 195,
    unlockChapterCleared: 0,
    gemColor: 'yellow',
    gemTier: 1,
  },
  {
    id: 'shop_gem_green',
    kind: 'gem',
    name: 'Lv.1 翠玉体力宝石',
    desc: '镶嵌至带孔装备提供 +28 最大生命。',
    iconKey: 'icon_gem_green',
    creditsCost: 195,
    unlockChapterCleared: 0,
    gemColor: 'green',
    gemTier: 1,
  },
  {
    id: 'shop_gem_purple',
    kind: 'gem',
    name: 'Lv.1 星渊灵能宝石',
    desc: '镶嵌至带孔装备提供 +1.5% 生命偷取，长线深潜神石。',
    iconKey: 'icon_gem_purple',
    creditsCost: 230,
    unlockChapterCleared: 0,
    gemColor: 'purple',
    gemTier: 1,
  },
];
