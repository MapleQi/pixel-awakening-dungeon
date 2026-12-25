import { SeededRNG } from '../../sim/core/rng';
import { ItemRarity } from '../../sim/core/types';
import { getHighestClearedChapter } from '../../sim/rpg/blacksmith';
import { createItemInstance } from '../../sim/rpg/itemFactory';
import { ItemInstance, RpgSaveProfile } from '../../sim/rpg/types';
import { getItemTemplate, ITEM_TEMPLATES, RARITY_META } from '../items/items';

export interface GearCatalogOffer {
  id: string;
  templateId: string;
  rarity: ItemRarity;
  creditsCost: number;
  unlockChapterCleared: number;
  desc: string;
}

export interface FeaturedGearOffer {
  item: ItemInstance;
  creditsCost: number;
  sold: boolean;
}

/**
 * Permanent Academy Armory Catalog (sold exclusively by Armorer Baron in the Upper-Right Hall).
 * Dungeon runs no longer drop gear — farm Credits in the Astral Spire, then shop here or craft at the Forge!
 */
export const GEAR_CATALOG: GearCatalogOffer[] = [
  // Tier 1 (Available from start — all 4 weapon archetypes + full armor set)
  {
    id: 'gear_wpn_pen_t1_unc',
    templateId: 'wpn_pen_t1',
    rarity: 'uncommon',
    creditsCost: 90,
    unlockChapterCleared: 0,
    desc: '顺手好用的近中程宽弧剑气，带 1 条随机词条。',
  },
  {
    id: 'gear_wpn_cube_t1_unc',
    templateId: 'wpn_cube_t1',
    rarity: 'uncommon',
    creditsCost: 95,
    unlockChapterCleared: 0,
    desc: '轻巧高频连射魔方枪，攻速暴击流入门之选。',
  },
  {
    id: 'gear_wpn_cannon_t1_unc',
    templateId: 'wpn_cannon_t1',
    rarity: 'uncommon',
    creditsCost: 105,
    unlockChapterCleared: 0,
    desc: '高爆发范围炼金爆裂炮，一发清群怪爽感拉满。',
  },
  {
    id: 'gear_wpn_staff_t1_unc',
    templateId: 'wpn_staff_t1',
    rarity: 'uncommon',
    creditsCost: 100,
    unlockChapterCleared: 0,
    desc: '自动追踪穿透星辉法球，走位风筝 Boss 极其省心。',
  },
  {
    id: 'gear_head_t1_unc',
    templateId: 'head_t1',
    rarity: 'uncommon',
    creditsCost: 80,
    unlockChapterCleared: 0,
    desc: '提升专注与生命上限的一阶学院头饰。',
  },
  {
    id: 'gear_body_t1_unc',
    templateId: 'body_t1',
    rarity: 'uncommon',
    creditsCost: 90,
    unlockChapterCleared: 0,
    desc: '扎实提升前期生命与护甲，稳健挑战第一章 5 层试炼。',
  },
  {
    id: 'gear_hands_t1_unc',
    templateId: 'hands_t1',
    rarity: 'uncommon',
    creditsCost: 85,
    unlockChapterCleared: 0,
    desc: '提升攻速与命中暴击的书库护腕。',
  },
  {
    id: 'gear_feet_t1_unc',
    templateId: 'feet_t1',
    rarity: 'uncommon',
    creditsCost: 80,
    unlockChapterCleared: 0,
    desc: '轻便跑课战靴，提升移速助你轻松躲开轰炸圈。',
  },
  {
    id: 'gear_acc_t1_rare',
    templateId: 'acc_t1',
    rarity: 'rare',
    creditsCost: 180,
    unlockChapterCleared: 0,
    desc: '自带 1 孔的稀有学院徽章，可立刻镶嵌宝石或符文！',
  },

  // Tier 2 (Unlocked after clearing Ch.1)
  {
    id: 'gear_wpn_pen_t2_rare',
    templateId: 'wpn_pen_t2',
    rarity: 'rare',
    creditsCost: 340,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有光绘斩舰笔，书库学者套装组件。',
  },
  {
    id: 'gear_wpn_cube_t2_rare',
    templateId: 'wpn_cube_t2',
    rarity: 'rare',
    creditsCost: 340,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有脉冲魔方枪，炼金过载套装组件。',
  },
  {
    id: 'gear_wpn_cannon_t2_rare',
    templateId: 'wpn_cannon_t2',
    rarity: 'rare',
    creditsCost: 360,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有炼金重炮，范围轰炸火力再上台阶。',
  },
  {
    id: 'gear_wpn_staff_t2_rare',
    templateId: 'wpn_staff_t2',
    rarity: 'rare',
    creditsCost: 350,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有追踪星杖，高频触发电链与星爆。',
  },
  {
    id: 'gear_body_t2_rare',
    templateId: 'body_t2',
    rarity: 'rare',
    creditsCost: 310,
    unlockChapterCleared: 1,
    desc: '耐酸炼金实验大衣，自带 1 孔位与扎实护甲。',
  },
  {
    id: 'gear_acc_t2_rare',
    templateId: 'acc_t2',
    rarity: 'rare',
    creditsCost: 340,
    unlockChapterCleared: 1,
    desc: '嗜血炼金怀表，提供珍贵吸血与暴击属性。',
  },

  // Tier 3 (Unlocked after clearing Ch.2)
  {
    id: 'gear_wpn_pen_t3_epic',
    templateId: 'wpn_pen_t3',
    rarity: 'epic',
    creditsCost: 920,
    unlockChapterCleared: 2,
    desc: '三阶 2 孔史诗光刃笔，暴力清场核心武器。',
  },
  {
    id: 'gear_wpn_cube_t3_epic',
    templateId: 'wpn_cube_t3',
    rarity: 'epic',
    creditsCost: 920,
    unlockChapterCleared: 2,
    desc: '三阶 2 孔史诗高速魔方枪，极致连射输出。',
  },
  {
    id: 'gear_wpn_cannon_t3_epic',
    templateId: 'wpn_cannon_t3',
    rarity: 'epic',
    creditsCost: 960,
    unlockChapterCleared: 2,
    desc: '三阶 2 孔史诗超导裂变炮，毁灭级范围伤害。',
  },
  {
    id: 'gear_wpn_staff_t3_epic',
    templateId: 'wpn_staff_t3',
    rarity: 'epic',
    creditsCost: 940,
    unlockChapterCleared: 2,
    desc: '三阶 2 孔史诗天体法杖，追踪星潮统治全场。',
  },
  {
    id: 'gear_body_t3_epic',
    templateId: 'body_t3',
    rarity: 'epic',
    creditsCost: 840,
    unlockChapterCleared: 2,
    desc: '三阶 2 孔铁血配重训练甲，攻防兼备。',
  },

  // Tier 4 (Unlocked after clearing Ch.3)
  {
    id: 'gear_wpn_pen_t4_epic',
    templateId: 'wpn_pen_t4',
    rarity: 'epic',
    creditsCost: 1950,
    unlockChapterCleared: 3,
    desc: '四阶 2 孔钟楼时律光笔剑，毕业前终极主力！',
  },
  {
    id: 'gear_wpn_cube_t4_epic',
    templateId: 'wpn_cube_t4',
    rarity: 'epic',
    creditsCost: 1950,
    unlockChapterCleared: 3,
    desc: '四阶 2 孔终末连射魔方，配合攻速符文瞬间倾泻弹幕！',
  },
  {
    id: 'gear_body_t4_epic',
    templateId: 'body_t4',
    rarity: 'epic',
    creditsCost: 1750,
    unlockChapterCleared: 3,
    desc: '四阶 2 孔星辰法袍，直面终审时之钟魔的坚实防线。',
  },
  {
    id: 'gear_acc_t4_epic',
    templateId: 'acc_t4',
    rarity: 'epic',
    creditsCost: 1850,
    unlockChapterCleared: 3,
    desc: '四阶 2 孔终极星象徽章，全面拔高核心输出与续航。',
  },
];

export function getGearRefreshCost(profile: RpgSaveProfile): number {
  const maxCh = getHighestClearedChapter(profile);
  return 45 + maxCh * 25;
}

export function getFeaturedGearPrice(item: ItemInstance): number {
  const tpl = getItemTemplate(item.templateId);
  const tierBase = [0, 95, 290, 740, 1580][tpl.tier] ?? 150;
  const rarityPriceMult: Record<ItemRarity, number> = {
    common: 0.7,
    uncommon: 1.0,
    rare: 1.55,
    epic: 2.35,
    legendary: 3.6,
  };
  return Math.round((tierBase * rarityPriceMult[item.rarity]) / 5) * 5;
}

/**
 * Rolls 6 inspectable real-affix gear pieces for Baron's Featured Black-Market shelf.
 * Scales tier & Epic/Legendary rarity cleanly with the player's cleared chapter progress!
 */
export function rollFeaturedGearStock(profile: RpgSaveProfile, rng: SeededRNG): FeaturedGearOffer[] {
  const cleared = getHighestClearedChapter(profile);
  const maxTier = Math.min(4, cleared + 1);
  const minTier = Math.max(1, maxTier - 1);

  const pool = ITEM_TEMPLATES.filter((t) => t.tier >= minTier && t.tier <= maxTier);
  const weapons = pool.filter((t) => t.slot === 'weapon');
  const armors = pool.filter((t) => t.slot !== 'weapon');

  const rollRarity = (isSpotlight: boolean): ItemRarity => {
    const r = rng.next();
    if (cleared >= 3) {
      // Late-game Act I: Rare & Epic backbone, Legendary stays exciting & rare (10%~14%)
      if (r < (isSpotlight ? 0.14 : 0.08)) return 'legendary';
      if (r < (isSpotlight ? 0.58 : 0.44)) return 'epic';
      return 'rare';
    }
    if (cleared === 2) {
      // Ch.3 cleared: Uncommon/Rare mainstay, Epic occasional (14%~20%), Legendary very rare (2%)
      if (r < (isSpotlight ? 0.03 : 0.015)) return 'legendary';
      if (r < (isSpotlight ? 0.22 : 0.14)) return 'epic';
      if (r < 0.72) return 'rare';
      return 'uncommon';
    }
    if (cleared === 1) {
      // Ch.2 unlocked: Mostly Uncommon (58%) & Rare (35%), rare Epic sighting (6.5%)
      if (r < (isSpotlight ? 0.01 : 0.004)) return 'legendary';
      if (r < (isSpotlight ? 0.09 : 0.05)) return 'epic';
      if (r < (isSpotlight ? 0.46 : 0.36)) return 'rare';
      return 'uncommon';
    }
    // Ch.1 Fresh Trainee: Mostly Common (36%) & Uncommon (52%), Rare (11%) feels special, Epic 1%!
    if (r < (isSpotlight ? 0.02 : 0.005)) return 'epic';
    if (r < (isSpotlight ? 0.18 : 0.1)) return 'rare';
    if (r < 0.65) return 'uncommon';
    return 'common';
  };

  const stock: FeaturedGearOffer[] = [];
  for (let i = 0; i < 6; i++) {
    const pickPool = i < 2 ? weapons : armors;
    const tpl = rng.pick(pickPool.length > 0 ? pickPool : pool);
    const rarity = rollRarity(i === 0 || i === 5);
    const item = createItemInstance(tpl.id, rarity, rng);
    stock.push({
      item,
      creditsCost: getFeaturedGearPrice(item),
      sold: false,
    });
  }
  return stock;
}

export function buyCatalogGear(
  profile: RpgSaveProfile,
  offerId: string,
  rng: SeededRNG
): { ok: boolean; item?: ItemInstance; message: string } {
  const offer = GEAR_CATALOG.find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: '装备商品不存在' };
  if (getHighestClearedChapter(profile) < offer.unlockChapterCleared) {
    return { ok: false, message: `需通关第 ${offer.unlockChapterCleared} 章解锁该阶军械` };
  }
  if (profile.credits < offer.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${offer.creditsCost}）` };
  }
  if (profile.inventory.length >= 80) {
    return { ok: false, message: '行囊已满，请先分解多余装备' };
  }
  profile.credits -= offer.creditsCost;
  const item = createItemInstance(offer.templateId, offer.rarity, rng);
  if (item.rarity === 'legendary') profile.stats.legendariesFound += 1;
  profile.inventory.unshift(item);
  return {
    ok: true,
    item,
    message: `购买成功！[${RARITY_META[item.rarity].name}] ${item.name} 已入囊`,
  };
}

export function buyFeaturedGear(
  profile: RpgSaveProfile,
  stock: FeaturedGearOffer[],
  itemUid: string
): { ok: boolean; item?: ItemInstance; message: string } {
  const entry = stock.find((e) => e.item.uid === itemUid);
  if (!entry || entry.sold) return { ok: false, message: '该奇珍装备已售罄' };
  if (profile.credits < entry.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${entry.creditsCost}）` };
  }
  if (profile.inventory.length >= 80) {
    return { ok: false, message: '行囊已满，请先分解多余装备' };
  }
  profile.credits -= entry.creditsCost;
  entry.sold = true;
  if (entry.item.rarity === 'legendary') profile.stats.legendariesFound += 1;
  profile.inventory.unshift(entry.item);
  return {
    ok: true,
    item: entry.item,
    message: `购得奇珍 [${RARITY_META[entry.item.rarity].name}] ${entry.item.name}！`,
  };
}
