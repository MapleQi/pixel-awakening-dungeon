import { GemColor, ShopOffer } from '../../sim/rpg/types';
import { StatKey } from '../../sim/stats/statPipeline';

export interface GemStatBonus {
  stat: StatKey;
  kind: 'flat' | 'pct';
  statLabel: string;
  tierValues: [number, number, number, number, number]; // Lv.1..Lv.5
}

export interface GemSpec {
  color: GemColor;
  name: string;
  roleTag: string;
  iconKey: string;
  hex: string;
  bonuses: [GemStatBonus, GemStatBonus];
}

/**
 * 3 Dual-Stat Gem Colors (Lv.1..Lv.5, 3-to-1 merge at Hawk, drop ONLY from monsters/Bosses):
 * - 红 (red): 攻击 + 暴击伤害
 * - 蓝 (blue): 生命 + 防御
 * - 绿 (green): 暴击率 + 移速
 */
export const GEM_SPECS: Record<GemColor, GemSpec> = {
  red: {
    color: 'red',
    name: '赤炎红宝石',
    roleTag: '输出',
    iconKey: 'icon_gem_red',
    hex: '#f87171',
    bonuses: [
      {
        stat: 'damage',
        kind: 'pct',
        statLabel: '攻击力',
        tierValues: [0.04, 0.08, 0.13, 0.19, 0.26],
      },
      {
        stat: 'critMult',
        kind: 'flat',
        statLabel: '暴击伤害',
        tierValues: [0.05, 0.1, 0.16, 0.23, 0.32],
      },
    ],
  },
  blue: {
    color: 'blue',
    name: '星海蓝宝石',
    roleTag: '生存',
    iconKey: 'icon_gem_blue',
    hex: '#60a5fa',
    bonuses: [
      {
        stat: 'maxHp',
        kind: 'flat',
        statLabel: '最大生命',
        tierValues: [18, 38, 64, 96, 140],
      },
      {
        stat: 'armor',
        kind: 'flat',
        statLabel: '防御力',
        tierValues: [4, 9, 15, 23, 34],
      },
    ],
  },
  green: {
    color: 'green',
    name: '翠风绿宝石',
    roleTag: '迅捷',
    iconKey: 'icon_gem_green',
    hex: '#4ade80',
    bonuses: [
      {
        stat: 'critChance',
        kind: 'flat',
        statLabel: '暴击率',
        tierValues: [0.03, 0.06, 0.09, 0.13, 0.18],
      },
      {
        stat: 'moveSpeed',
        kind: 'pct',
        statLabel: '移动速度',
        tierValues: [0.03, 0.06, 0.09, 0.13, 0.17],
      },
    ],
  },
};

export const GEM_COLOR_LIST: GemColor[] = ['red', 'blue', 'green'];

export function formatGemBonusText(bonus: GemStatBonus, tier: number): string {
  const val = bonus.tierValues[Math.max(0, Math.min(4, tier - 1))];
  const isPct = bonus.kind === 'pct' || bonus.stat === 'critChance' || bonus.stat === 'critMult';
  return `${bonus.statLabel} ${isPct ? `+${Math.round(val * 100)}%` : `+${Math.round(val)}`}`;
}

export function formatGemAllBonuses(color: GemColor, tier: number): string {
  const spec = GEM_SPECS[color];
  return spec.bonuses.map((b) => formatGemBonusText(b, tier)).join(' · ');
}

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

export const POTION_LIMIT = 5;
export const POTION_COOLDOWN = 30;
export const POTION_HEAL = 0.3;

export function supplyOffers(secondChapter: boolean): ShopOffer[] {
  return [{
    id: 'shop_potion', kind: 'potion', name: '治疗药水', iconKey: 'icon_potion',
    desc: '回复最大生命的 30% · 冷却 30 秒 · 最多携带 5 瓶',
    creditsCost: secondChapter ? 80 : 40,
  }];
}

export function tierEconomy(tier: number) {
  if (tier === 1) return { material: 'mat_enhance', costScale: 1, shards: BREAKTHROUGH_SHARD_COST, plans: ADVANCE_BLUEPRINT_COST, advance: ADVANCE_CREDITS_COST };
  if (tier === 2) return { material: 'mat_alchemy', costScale: 2, shards: 6, plans: 6, advance: 400 };
  throw new RangeError('尚未开放的装备阶数');
}
