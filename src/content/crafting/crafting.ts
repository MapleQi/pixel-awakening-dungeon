import { GemColor, ShopOffer } from '../../sim/rpg/types';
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
    name: '赤炎攻击宝石',
    iconKey: 'icon_gem_red',
    hex: '#f87171',
    stat: 'damage',
    kind: 'flat',
    tierValues: [3, 6, 10, 15, 22],
    statLabel: '攻击力',
  },
  yellow: {
    color: 'yellow',
    name: '流光迅捷宝石',
    iconKey: 'icon_gem_yellow',
    hex: '#facc15',
    stat: 'attackSpeed',
    kind: 'pct',
    tierValues: [0.03, 0.06, 0.09, 0.13, 0.18],
    statLabel: '攻击速度',
  },
  green: {
    color: 'green',
    name: '翠玉生命宝石',
    iconKey: 'icon_gem_green',
    hex: '#4ade80',
    stat: 'maxHp',
    kind: 'flat',
    tierValues: [15, 32, 54, 82, 120],
    statLabel: '最大生命',
  },
  purple: {
    color: 'purple',
    name: '星渊护甲宝石',
    iconKey: 'icon_gem_purple',
    hex: '#c084fc',
    stat: 'armor',
    kind: 'flat',
    tierValues: [4, 9, 15, 23, 34],
    statLabel: '护甲值',
  },
};

export const MAX_ENHANCE_LEVEL = 20;
export const BREAKTHROUGH_SHARD_COST = 5;
export const ADVANCE_CREDITS_COST = 200;
export const ADVANCE_BLUEPRINT_COST = 5;

export interface EnhanceStepRule {
  fromLevel: number; // 0..19
  nextLevel: number; // 1..20
  creditsCost: number;
  materialCost: number;
  /** Extra category shard cost at +10->+11 and +15->+16 breakthrough milestones */
  shardCost: number;
}

/**
 * Exact Chapter 1 Enhancement Rules (100% deterministic success, no crafting, no random rolls):
 * - +1 ~ +10: 10 credits + 1 enhancement material per level
 * - +11 ~ +20: 25 credits + 2 enhancement materials per level
 * - Breakthroughs (+10 -> +11 and +15 -> +16): additionally require 5 matching-category shards
 */
export const ENHANCE_TABLE: EnhanceStepRule[] = Array.from({ length: MAX_ENHANCE_LEVEL }, (_, fromLevel) => {
  const nextLevel = fromLevel + 1;
  const isHighTier = nextLevel >= 11;
  const isBreakthrough = nextLevel === 11 || nextLevel === 16;
  return {
    fromLevel,
    nextLevel,
    creditsCost: isHighTier ? 25 : 10,
    materialCost: isHighTier ? 2 : 1,
    shardCost: isBreakthrough ? BREAKTHROUGH_SHARD_COST : 0,
  };
});

/**
 * Lina's Academy Supply Station:
 * Strictly potions & Lv.1 basic socketable gems (NO enhancement materials / NO gear shortcuts!).
 */
export const SHOP_OFFERS: ShopOffer[] = [
  {
    id: 'shop_potion',
    kind: 'potion',
    name: '星辉活力剂',
    desc: '探索旧书库时按 Q（或点击药瓶）立即回复 45% 最大生命值。',
    iconKey: 'icon_potion',
    creditsCost: 40,
    qty: 1,
  },
  {
    id: 'shop_potion_pack',
    kind: 'potion',
    name: '活力剂便携箱 ×3',
    desc: '一次补足 3 瓶活力剂，连续冲击 4/6/8 层更从容。',
    iconKey: 'icon_potion',
    creditsCost: 110,
    qty: 3,
  },
  {
    id: 'shop_gem_red',
    kind: 'gem',
    name: 'Lv.1 赤炎攻击宝石',
    desc: '镶嵌提供 +3 攻击力；随时可无损拆换，装备进阶自动继承！',
    iconKey: 'icon_gem_red',
    creditsCost: 180,
    gemColor: 'red',
    gemTier: 1,
  },
  {
    id: 'shop_gem_green',
    kind: 'gem',
    name: 'Lv.1 翠玉生命宝石',
    desc: '镶嵌提供 +15 最大生命；随时可无损拆换，装备进阶自动继承！',
    iconKey: 'icon_gem_green',
    creditsCost: 180,
    gemColor: 'green',
    gemTier: 1,
  },
  {
    id: 'shop_gem_yellow',
    kind: 'gem',
    name: 'Lv.1 流光迅捷宝石',
    desc: '镶嵌提供 +3% 攻击速度；3 颗同色同级可在霍克处合成高阶宝石。',
    iconKey: 'icon_gem_yellow',
    creditsCost: 180,
    gemColor: 'yellow',
    gemTier: 1,
  },
  {
    id: 'shop_gem_purple',
    kind: 'gem',
    name: 'Lv.1 星渊护甲宝石',
    desc: '镶嵌提供 +4 护甲值，有效减轻书架守卫砸地与弹幕伤害。',
    iconKey: 'icon_gem_purple',
    creditsCost: 180,
    gemColor: 'purple',
    gemTier: 1,
  },
];
