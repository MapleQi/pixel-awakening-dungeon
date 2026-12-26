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
 * V5 Hardcore Armory Catalog (Armorer Baron in Upper-Right Hall):
 * Sells reliable Common/Uncommon/Rare base gear for trying weapon archetypes & filling weak slots.
 * Epic & Legendary Set gear must primarily be forged at Hawk's Alchemy Forge or hunted as rare expensive black-market finds!
 */
export const GEAR_CATALOG: GearCatalogOffer[] = [
  // Tier 1 (Available from start — all 4 weapon archetypes + full armor set, Uncommon base)
  {
    id: 'gear_wpn_pen_t1_unc',
    templateId: 'wpn_pen_t1',
    rarity: 'uncommon',
    creditsCost: 120,
    unlockChapterCleared: 0,
    desc: '顺手好用的近中程宽弧剑气，带 1 条随机词条。',
  },
  {
    id: 'gear_wpn_cube_t1_unc',
    templateId: 'wpn_cube_t1',
    rarity: 'uncommon',
    creditsCost: 125,
    unlockChapterCleared: 0,
    desc: '轻巧高频连射魔方枪，攻速暴击流入门之选。',
  },
  {
    id: 'gear_wpn_cannon_t1_unc',
    templateId: 'wpn_cannon_t1',
    rarity: 'uncommon',
    creditsCost: 135,
    unlockChapterCleared: 0,
    desc: '高爆发范围炼金爆裂炮，一发清群怪爽感拉满。',
  },
  {
    id: 'gear_wpn_staff_t1_unc',
    templateId: 'wpn_staff_t1',
    rarity: 'uncommon',
    creditsCost: 130,
    unlockChapterCleared: 0,
    desc: '自动追踪穿透星辉法球，走位风筝 Boss 极其省心。',
  },
  {
    id: 'gear_head_t1_unc',
    templateId: 'head_t1',
    rarity: 'uncommon',
    creditsCost: 105,
    unlockChapterCleared: 0,
    desc: '提升生命与护甲值的一阶学院头饰。',
  },
  {
    id: 'gear_body_t1_unc',
    templateId: 'body_t1',
    rarity: 'uncommon',
    creditsCost: 120,
    unlockChapterCleared: 0,
    desc: '扎实提升前期生命与护甲值，稳健挑战第一章 5 层试炼。',
  },
  {
    id: 'gear_hands_t1_unc',
    templateId: 'hands_t1',
    rarity: 'uncommon',
    creditsCost: 110,
    unlockChapterCleared: 0,
    desc: '提升攻速与攻击力的书库护腕。',
  },
  {
    id: 'gear_feet_t1_unc',
    templateId: 'feet_t1',
    rarity: 'uncommon',
    creditsCost: 105,
    unlockChapterCleared: 0,
    desc: '轻便跑课战靴，提升移速助你躲开轰炸圈。',
  },
  {
    id: 'gear_acc_t1_rare',
    templateId: 'acc_t1',
    rarity: 'rare',
    creditsCost: 260,
    unlockChapterCleared: 0,
    desc: '自带 1 孔的稀有学院徽章，可立刻镶嵌宝石或符文。',
  },

  // Tier 2 (Unlocked after clearing Ch.1 — Rare base transition gear)
  {
    id: 'gear_wpn_pen_t2_rare',
    templateId: 'wpn_pen_t2',
    rarity: 'rare',
    creditsCost: 540,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有光绘斩舰笔，刷二章打造史诗前的稳妥过渡。',
  },
  {
    id: 'gear_wpn_cube_t2_rare',
    templateId: 'wpn_cube_t2',
    rarity: 'rare',
    creditsCost: 540,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有脉冲魔方枪，高频率魔弹输出。',
  },
  {
    id: 'gear_wpn_cannon_t2_rare',
    templateId: 'wpn_cannon_t2',
    rarity: 'rare',
    creditsCost: 570,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有炼金重炮，范围轰炸火力再上台阶。',
  },
  {
    id: 'gear_wpn_staff_t2_rare',
    templateId: 'wpn_staff_t2',
    rarity: 'rare',
    creditsCost: 560,
    unlockChapterCleared: 1,
    desc: '二阶 1 孔稀有追踪星杖，高频触发电链与星爆。',
  },
  {
    id: 'gear_body_t2_rare',
    templateId: 'body_t2',
    rarity: 'rare',
    creditsCost: 480,
    unlockChapterCleared: 1,
    desc: '耐酸炼金实验大衣，自带 1 孔位与扎实护甲值。',
  },
  {
    id: 'gear_acc_t2_rare',
    templateId: 'acc_t2',
    rarity: 'rare',
    creditsCost: 520,
    unlockChapterCleared: 1,
    desc: '嗜血炼金怀表，提供续航吸血与暴击率。',
  },

  // Tier 3 (Unlocked after clearing Ch.2 — Rare base only! Epic/Legendary must be crafted!)
  {
    id: 'gear_wpn_pen_t3_rare',
    templateId: 'wpn_pen_t3',
    rarity: 'rare',
    creditsCost: 1180,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔制式光刃笔（史诗/传说高阶版请在炼金工坊亲手锻造）。',
  },
  {
    id: 'gear_wpn_cube_t3_rare',
    templateId: 'wpn_cube_t3',
    rarity: 'rare',
    creditsCost: 1180,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔制式高速魔方枪，平稳过渡第三章高危弹幕。',
  },
  {
    id: 'gear_wpn_cannon_t3_rare',
    templateId: 'wpn_cannon_t3',
    rarity: 'rare',
    creditsCost: 1220,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔制式重力炼金炮，高额单发与血量加成。',
  },
  {
    id: 'gear_wpn_staff_t3_rare',
    templateId: 'wpn_staff_t3',
    rarity: 'rare',
    creditsCost: 1200,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔制式天体法杖，追踪星潮统治全场。',
  },
  {
    id: 'gear_body_t3_rare',
    templateId: 'body_t3',
    rarity: 'rare',
    creditsCost: 1080,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔铁血配重训练甲，攻防兼备。',
  },
  {
    id: 'gear_feet_t3_rare',
    templateId: 'feet_t3',
    rarity: 'rare',
    creditsCost: 980,
    unlockChapterCleared: 2,
    desc: '三阶 1 孔弹簧冲刺靴，压缩翻滚冷却应对体育馆弹幕。',
  },

  // Tier 4 (Unlocked after clearing Ch.3 — Rare base transition; Epic/Leg crafted at Forge)
  {
    id: 'gear_body_t4_rare',
    templateId: 'body_t4',
    rarity: 'rare',
    creditsCost: 2200,
    unlockChapterCleared: 3,
    desc: '四阶 1 孔制式星辰法袍，为锻造毕业传说神装铺路。',
  },
  {
    id: 'gear_acc_t4_rare',
    templateId: 'acc_t4',
    rarity: 'rare',
    creditsCost: 2300,
    unlockChapterCleared: 3,
    desc: '四阶 1 孔星象圣徽，毕业前关键属性过渡。',
  },
];

export function getGearRefreshCost(profile: RpgSaveProfile): number {
  const maxCh = getHighestClearedChapter(profile);
  return 75 + maxCh * 45;
}

export function getFeaturedGearPrice(item: ItemInstance): number {
  const tpl = getItemTemplate(item.templateId);
  const tierBase = [0, 125, 390, 980, 2150][tpl.tier] ?? 200;
  const rarityPriceMult: Record<ItemRarity, number> = {
    common: 0.72,
    uncommon: 1.0,
    rare: 1.65,
    epic: 2.85,
    legendary: 4.8,
  };
  return Math.round((tierBase * rarityPriceMult[item.rarity]) / 5) * 5;
}

/**
 * Rolls 6 inspectable real-affix gear pieces for Baron's Featured Black-Market shelf.
 * V5 Hardcore Curve: keeps Epic & Legendary genuinely scarce & expensive so crafting remains king!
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
      // Late-game Act I: Rare backbone, Epic 22%~32%, Legendary ultra-rare (4%~6%)
      if (r < (isSpotlight ? 0.06 : 0.025)) return 'legendary';
      if (r < (isSpotlight ? 0.34 : 0.2)) return 'epic';
      if (r < 0.85) return 'rare';
      return 'uncommon';
    }
    if (cleared === 2) {
      // Ch.3 unlocked: Mostly Uncommon/Rare, Epic scarce (8%~12%), Legendary 0.8%
      if (r < (isSpotlight ? 0.01 : 0.004)) return 'legendary';
      if (r < (isSpotlight ? 0.13 : 0.07)) return 'epic';
      if (r < 0.62) return 'rare';
      return 'uncommon';
    }
    if (cleared === 1) {
      // Ch.2 unlocked: Uncommon (58%) & Rare (36%), rare Epic glimpse (4%)
      if (r < (isSpotlight ? 0.05 : 0.025)) return 'epic';
      if (r < (isSpotlight ? 0.42 : 0.32)) return 'rare';
      return 'uncommon';
    }
    // Ch.1 Fresh Trainee: Mostly Common (42%) & Uncommon (48%), Rare 10%, Epic 0%!
    if (r < (isSpotlight ? 0.14 : 0.07)) return 'rare';
    if (r < 0.58) return 'uncommon';
    return 'common';
  };

  const stock: FeaturedGearOffer[] = [];
  for (let i = 0; i < 6; i++) {
    const pickPool = i < 2 ? weapons : armors;
    const tpl = rng.pick(pickPool.length > 0 ? pickPool : pool);
    const rarity = rollRarity(i === 0);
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
