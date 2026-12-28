import { ENHANCE_TABLE, GEM_SPECS, MAX_ENHANCE_LEVEL } from '../../content/crafting/crafting';
import { getItemTemplate, getShardMaterialForCategory } from '../../content/items/items';
import { getMaterialDef } from '../../content/registry/actRegistry';
import { createGemInstance } from './itemFactory';
import { GemColor, GemInstance, ItemInstance, RpgSaveProfile } from './types';

export interface ForgeActionResult {
  ok: boolean;
  message: string;
  succeeded?: boolean;
  createdGem?: GemInstance;
}

export function findItemAnywhere(profile: RpgSaveProfile, uid: string): ItemInstance | null {
  for (const item of Object.values(profile.equipped)) {
    if (item && item.uid === uid) return item;
  }
  return profile.inventory.find((i) => i.uid === uid) ?? null;
}

export interface EnhanceCostInfo {
  canEnhance: boolean;
  reason?: string;
  nextLevel: number;
  creditsCost: number;
  materialCost: number;
  shardId: string | null;
  shardName: string | null;
  shardCost: number;
  isBreakthrough: boolean;
}

export function getEnhanceCostInfo(profile: RpgSaveProfile, item: ItemInstance): EnhanceCostInfo {
  const tpl = getItemTemplate(item.templateId);
  if (item.enhanceLevel >= MAX_ENHANCE_LEVEL) {
    return {
      canEnhance: false,
      reason: `已达强化上限 +${MAX_ENHANCE_LEVEL}（可前往巴伦处进阶）`,
      nextLevel: MAX_ENHANCE_LEVEL,
      creditsCost: 0,
      materialCost: 0,
      shardId: null,
      shardName: null,
      shardCost: 0,
      isBreakthrough: false,
    };
  }

  const rule = ENHANCE_TABLE[item.enhanceLevel];
  const shardId = rule.shardCost > 0 ? getShardMaterialForCategory(tpl.category) : null;
  const shardName = shardId ? (getMaterialDef(shardId)?.name ?? shardId) : null;
  const haveCredits = profile.credits;
  const haveMat = profile.materials.mat_enhance ?? 0;
  const haveShard = shardId ? (profile.materials[shardId] ?? 0) : 0;

  let canEnhance = true;
  let reason: string | undefined;
  if (haveCredits < rule.creditsCost) {
    canEnhance = false;
    reason = `学分币不足（需 ${rule.creditsCost}）`;
  } else if (haveMat < rule.materialCost) {
    canEnhance = false;
    reason = `强化材料不足（需 ${rule.materialCost}）`;
  } else if (shardId && haveShard < rule.shardCost) {
    canEnhance = false;
    reason = `${shardName}不足（突破需 ${rule.shardCost} 个）`;
  }

  return {
    canEnhance,
    reason,
    nextLevel: rule.nextLevel,
    creditsCost: rule.creditsCost,
    materialCost: rule.materialCost,
    shardId,
    shardName,
    shardCost: rule.shardCost,
    isBreakthrough: rule.shardCost > 0,
  };
}

/**
 * Hawk's Forge — Deterministic 100% Success Enhancement (+1 ~ +20):
 * - +1..+10: 10 credits + 1 mat_enhance
 * - +11..+20: 25 credits + 2 mat_enhance
 * - Breakthroughs (+10->+11 and +15->+16): +5 matching-category shards
 * - NO crafting, NO random affixes, NO reforging!
 */
export function enhanceEquipment(profile: RpgSaveProfile, itemUid: string): ForgeActionResult {
  const item = findItemAnywhere(profile, itemUid);
  if (!item) return { ok: false, message: '未找到目标装备' };

  const info = getEnhanceCostInfo(profile, item);
  if (!info.canEnhance) {
    return { ok: false, message: info.reason ?? '无法强化' };
  }

  profile.credits -= info.creditsCost;
  profile.materials.mat_enhance = Math.max(0, (profile.materials.mat_enhance ?? 0) - info.materialCost);
  if (info.shardId && info.shardCost > 0) {
    profile.materials[info.shardId] = Math.max(0, (profile.materials[info.shardId] ?? 0) - info.shardCost);
  }

  item.enhanceLevel = info.nextLevel;
  profile.stats.enhancementsDone += 1;
  profile.stats.maxEnhanceReached = Math.max(profile.stats.maxEnhanceReached, item.enhanceLevel);

  const btText = info.isBreakthrough ? '突破成功！' : '强化成功！';
  return {
    ok: true,
    succeeded: true,
    message: `${btText}【${item.name}】提升至 +${item.enhanceLevel}`,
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
  if (gemIdx < 0) return { ok: false, message: '宝石库中未找到该宝石' };

  const gem = profile.gems[gemIdx];
  profile.gems.splice(gemIdx, 1);

  const existing = item.sockets[socketIndex];
  if (existing) {
    profile.gems.push(existing);
  }
  item.sockets[socketIndex] = gem;
  profile.stats.gemsSocketed += 1;

  return { ok: true, succeeded: true, message: '宝石镶嵌成功！随时可免费拆卸，进阶自动继承。' };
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
  const cost = tier * 60;
  if (profile.credits < cost) {
    return { ok: false, message: `合成费不足（需要 ${cost} 学分币）` };
  }
  profile.credits -= cost;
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
