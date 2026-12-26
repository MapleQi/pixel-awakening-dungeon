import { CRAFT_RECIPES, ENHANCE_TABLE, GEM_SPECS } from '../../content/crafting/crafting';
import { getItemTemplate } from '../../content/items/items';
import { SeededRNG } from '../core/rng';
import { createGemInstance, createItemInstance, rollAffixesForItem } from './itemFactory';
import { GemColor, GemInstance, ItemInstance, RpgSaveProfile } from './types';

export interface ForgeActionResult {
  ok: boolean;
  message: string;
  succeeded?: boolean;
  createdItem?: ItemInstance;
  createdGem?: GemInstance;
}

export function findItemAnywhere(profile: RpgSaveProfile, uid: string): ItemInstance | null {
  for (const item of Object.values(profile.equipped)) {
    if (item && item.uid === uid) return item;
  }
  return profile.inventory.find((i) => i.uid === uid) ?? null;
}

export function getHighestClearedChapter(profile: RpgSaveProfile): number {
  let maxCh = 0;
  for (const [k, diffs] of Object.entries(profile.clearedChapters)) {
    if (diffs && diffs.length > 0) {
      const n = Number(k.replace('ch', ''));
      if (Number.isFinite(n)) maxCh = Math.max(maxCh, n);
    }
  }
  return maxCh;
}

export function canCraftRecipe(profile: RpgSaveProfile, recipeId: string): { ok: boolean; reason?: string } {
  const rcp = CRAFT_RECIPES.find((r) => r.id === recipeId);
  if (!rcp) return { ok: false, reason: '图纸不存在' };
  const maxCleared = getHighestClearedChapter(profile);
  if (maxCleared < rcp.unlockChapterCleared) {
    return { ok: false, reason: `需先通关第 ${rcp.unlockChapterCleared} 章解锁` };
  }
  if (profile.credits < rcp.creditsCost) {
    return { ok: false, reason: `学分币不足（需 ${rcp.creditsCost}）` };
  }
  for (const [matId, qty] of Object.entries(rcp.materials)) {
    if ((profile.materials[matId] ?? 0) < qty) {
      return { ok: false, reason: '锻造材料不足' };
    }
  }
  return { ok: true };
}

export function craftFromRecipe(profile: RpgSaveProfile, recipeId: string, rng: SeededRNG): ForgeActionResult {
  const check = canCraftRecipe(profile, recipeId);
  if (!check.ok) return { ok: false, message: check.reason ?? '无法打造' };
  const rcp = CRAFT_RECIPES.find((r) => r.id === recipeId)!;

  profile.credits -= rcp.creditsCost;
  for (const [matId, qty] of Object.entries(rcp.materials)) {
    profile.materials[matId] = Math.max(0, (profile.materials[matId] ?? 0) - qty);
  }

  const crafted = createItemInstance(rcp.templateId, rcp.targetRarity, rng);
  profile.inventory.unshift(crafted);
  profile.stats.itemsCrafted += 1;
  if (crafted.rarity === 'legendary') profile.stats.legendariesFound += 1;

  return {
    ok: true,
    succeeded: true,
    createdItem: crafted,
    message: `打造成功！获得【${crafted.name}】`,
  };
}

/**
 * Steady Pity Enhancement (+1 ~ +15):
 * NEVER destroys or downgrades equipment!
 */
export function enhanceEquipment(profile: RpgSaveProfile, itemUid: string, rng: SeededRNG): ForgeActionResult {
  const item = findItemAnywhere(profile, itemUid);
  if (!item) return { ok: false, message: '未找到目标装备' };
  if (item.enhanceLevel >= 15) return { ok: false, message: '该装备已达到最高强化等级 +15' };

  const rule = ENHANCE_TABLE[item.enhanceLevel];
  if (!rule) return { ok: false, message: '已达强化上限' };

  if (profile.credits < rule.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${rule.creditsCost}）` };
  }
  const haveStones = profile.materials.enhance_stone ?? 0;
  if (haveStones < rule.stoneCost) {
    return { ok: false, message: `星辉强化石不足（需要 ${rule.stoneCost}）` };
  }

  profile.credits -= rule.creditsCost;
  profile.materials.enhance_stone = haveStones - rule.stoneCost;
  profile.stats.enhancementsDone += 1;

  const guaranteedByPity = item.enhancePity >= 100;
  const success = guaranteedByPity || rng.next() <= rule.successRate;

  if (success) {
    item.enhanceLevel += 1;
    item.enhancePity = 0;
    profile.stats.maxEnhanceReached = Math.max(profile.stats.maxEnhanceReached, item.enhanceLevel);
    return {
      ok: true,
      succeeded: true,
      message: guaranteedByPity
        ? `保底必成！【${item.name}】成功强化至 +${item.enhanceLevel}！`
        : `强化成功！【${item.name}】提升至 +${item.enhanceLevel}！`,
    };
  }

  item.enhancePity = Math.min(100, item.enhancePity + rule.pityGainOnFail);
  return {
    ok: true,
    succeeded: false,
    message: `强化未成（装备完好不掉级），祝福保底值 +${rule.pityGainOnFail}%（当前 ${item.enhancePity}%）`,
  };
}

export function socketGemIntoItem(
  profile: RpgSaveProfile,
  itemUid: string,
  socketIndex: number,
  gemUid: string
): ForgeActionResult {
  const item = findItemAnywhere(profile, itemUid);
  if (!item) return { ok: false, message: '未找到目标装备' };
  if (socketIndex < 0 || socketIndex >= item.socketCount) {
    return { ok: false, message: '无效孔位' };
  }
  const gemIdx = profile.gems.findIndex((g) => g.uid === gemUid);
  if (gemIdx < 0) return { ok: false, message: '背包中未找到该宝石/符文' };

  const gem = profile.gems[gemIdx];
  profile.gems.splice(gemIdx, 1);

  const existing = item.sockets[socketIndex];
  if (existing) {
    profile.gems.push(existing);
  }
  item.sockets[socketIndex] = gem;
  profile.stats.gemsSocketed += 1;

  return { ok: true, succeeded: true, message: '镶嵌成功！战力与机制已同步更新。' };
}

export function unsocketGemFromItem(
  profile: RpgSaveProfile,
  itemUid: string,
  socketIndex: number
): ForgeActionResult {
  const item = findItemAnywhere(profile, itemUid);
  if (!item) return { ok: false, message: '未找到目标装备' };
  const existing = item.sockets[socketIndex];
  if (!existing) return { ok: false, message: '该孔位当前为空' };

  item.sockets[socketIndex] = null;
  profile.gems.unshift(existing);
  return { ok: true, succeeded: true, message: '已无损拆卸回宝石库。' };
}

/**
 * 3-to-1 Gem Synthesis: combines 3 identical-color, identical-tier gems into 1 tier+1 gem.
 */
export function mergeThreeGems(profile: RpgSaveProfile, color: GemColor, tier: number): ForgeActionResult {
  if (tier >= 5) return { ok: false, message: '该宝石已达最高 5 级' };
  const matchingIndices: number[] = [];
  for (let i = 0; i < profile.gems.length; i++) {
    const g = profile.gems[i];
    if (g.kind === 'gem' && g.gemColor === color && g.tier === tier) {
      matchingIndices.push(i);
      if (matchingIndices.length === 3) break;
    }
  }
  if (matchingIndices.length < 3) {
    return { ok: false, message: `至少需要 3 颗 Lv.${tier} ${GEM_SPECS[color].name}` };
  }
  const cost = tier * 80;
  if (profile.credits < cost) {
    return { ok: false, message: `合成费不足（需要 ${cost} 学分币）` };
  }
  profile.credits -= cost;
  // Remove highest indices first
  for (let i = matchingIndices.length - 1; i >= 0; i--) {
    profile.gems.splice(matchingIndices[i], 1);
  }
  const created = createGemInstance(color, tier + 1);
  profile.gems.unshift(created);
  return {
    ok: true,
    succeeded: true,
    createdGem: created,
    message: `合成成功！获得 Lv.${tier + 1} ${GEM_SPECS[color].name}！`,
  };
}

const TIER_REFORGE_MATS = ['mat_paper', 'mat_paper', 'mat_crystal', 'mat_iron', 'mat_stardust'];

export function getReforgeCost(item: ItemInstance, hasLockedAffix: boolean): {
  credits: number;
  materialId: string;
  materialQty: number;
} {
  const tpl = getItemTemplate(item.templateId);
  const lockMult = hasLockedAffix ? 2 : 1;
  return {
    credits: Math.round(65 * tpl.tier * lockMult),
    materialId: TIER_REFORGE_MATS[tpl.tier] ?? 'mat_stardust',
    materialQty: Math.max(2, tpl.tier * 2) * lockMult,
  };
}

/**
 * V5 Affix Reforging: Rerolls random affixes on Uncommon+ gear, with optional 1-affix lock
 * for long-term god-roll chasing at Hawk's Alchemy Forge!
 */
export function reforgeItemAffixes(
  profile: RpgSaveProfile,
  itemUid: string,
  lockedAffixIndex: number | null,
  rng: SeededRNG
): ForgeActionResult {
  const item = findItemAnywhere(profile, itemUid);
  if (!item) return { ok: false, message: '未找到目标装备' };
  if (item.affixes.length === 0) return { ok: false, message: '普通白装没有可洗练的随机词条' };

  const validLock =
    lockedAffixIndex !== null && lockedAffixIndex >= 0 && lockedAffixIndex < item.affixes.length
      ? lockedAffixIndex
      : -1;
  if (validLock >= 0 && item.affixes.length <= 1) {
    return { ok: false, message: '仅有 1 条词条时无法锁定洗练' };
  }

  const cost = getReforgeCost(item, validLock >= 0);
  if (profile.credits < cost.credits) {
    return { ok: false, message: `学分币不足（需要 ${cost.credits}）` };
  }
  const haveMat = profile.materials[cost.materialId] ?? 0;
  if (haveMat < cost.materialQty) {
    return { ok: false, message: `洗练材料不足（需要 ${cost.materialQty}）` };
  }

  profile.credits -= cost.credits;
  profile.materials[cost.materialId] = haveMat - cost.materialQty;

  const tpl = getItemTemplate(item.templateId);
  const locked = validLock >= 0 ? item.affixes[validLock] : null;
  item.affixes = rollAffixesForItem(tpl.tier, item.rarity, item.affixes.length, rng, locked, validLock);

  return {
    ok: true,
    succeeded: true,
    message:
      validLock >= 0
        ? `词条重铸完成！（已保留锁定词条：${locked!.label}）`
        : `【${item.name}】词条重铸完成！`,
  };
}
