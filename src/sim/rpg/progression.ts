import { SHOP_OFFERS } from '../../content/crafting/crafting';
import { getItemTemplate } from '../../content/items/items';
import { getPetDef, PETS } from '../../content/pets';
import { getMainQuest, getNextMainQuest } from '../../content/quests/quests';
import { TITLES } from '../../content/titles';
import { SeededRNG } from '../core/rng';
import { ItemRarity } from '../core/types';
import { getHighestClearedChapter } from './blacksmith';
import { evaluateCondition, isChapterCleared } from './conditionEngine';
import { createGemInstance, createItemInstance, createRuneInstance, getSalvageValue } from './itemFactory';
import { AttributeKey, QuestDef, RpgSaveProfile } from './types';

export { isChapterCleared } from './conditionEngine';

/**
 * V5 Hardcore Slow-Burn XP curve (5-10 hour Act I pacing):
 * Steady early leveling (Lv.1->6 in Ch.1), deep RPG progression across Lv.1->30+.
 */
export function xpRequiredForNextLevel(level: number): number {
  return Math.round(120 + (level - 1) * 95 + Math.pow(level - 1, 2) * 32);
}

export function grantProfileXp(profile: RpgSaveProfile, amount: number): { levelsGained: number } {
  let levelsGained = 0;
  profile.xp += Math.max(0, Math.round(amount));
  while (profile.xp >= xpRequiredForNextLevel(profile.level) && profile.level < 60) {
    profile.xp -= xpRequiredForNextLevel(profile.level);
    profile.level += 1;
    profile.statPoints += 4;
    levelsGained += 1;
  }
  return { levelsGained };
}

export function allocateAttribute(profile: RpgSaveProfile, attr: AttributeKey, points = 1): boolean {
  const n = Math.min(points, profile.statPoints);
  if (n <= 0) return false;
  profile.allocated[attr] += n;
  profile.statPoints -= n;
  return true;
}

export function respecAttributes(profile: RpgSaveProfile): boolean {
  const total =
    profile.allocated.log + profile.allocated.foc + profile.allocated.vit + profile.allocated.ins;
  if (total <= 0) return false;
  profile.allocated = { log: 0, foc: 0, vit: 0, ins: 0 };
  profile.statPoints += total;
  return true;
}

export function equipInventoryItem(profile: RpgSaveProfile, itemUid: string): { ok: boolean; message: string } {
  const idx = profile.inventory.findIndex((i) => i.uid === itemUid);
  if (idx < 0) return { ok: false, message: '背包中未找到该装备' };
  const item = profile.inventory[idx];
  const tpl = getItemTemplate(item.templateId);
  if (profile.level < tpl.reqLevel) {
    return { ok: false, message: `需要等级 Lv.${tpl.reqLevel} 才能穿戴` };
  }
  profile.inventory.splice(idx, 1);
  const old = profile.equipped[item.slot];
  if (old) {
    profile.inventory.unshift(old);
  }
  profile.equipped[item.slot] = item;
  return { ok: true, message: `已装备【${item.name}】` };
}

export function salvageItem(profile: RpgSaveProfile, itemUid: string): { ok: boolean; message: string } {
  const idx = profile.inventory.findIndex((i) => i.uid === itemUid);
  if (idx < 0) return { ok: false, message: '仅可分解背包中的未穿戴装备' };
  const item = profile.inventory[idx];
  if (item.locked) return { ok: false, message: '该装备已锁定，请先解锁' };

  for (const g of item.sockets) {
    if (g) profile.gems.unshift(g);
  }
  const val = getSalvageValue(item);
  profile.inventory.splice(idx, 1);
  profile.credits += val.credits;
  profile.materials.enhance_stone = (profile.materials.enhance_stone ?? 0) + val.enhanceStones;
  return {
    ok: true,
    message: `分解【${item.name}】：+${val.credits} 学分币，+${val.enhanceStones} 强化石`,
  };
}

export function batchSalvageByRarity(
  profile: RpgSaveProfile,
  maxRarity: 'common' | 'uncommon'
): { count: number; credits: number; stones: number } {
  const allowed = new Set<ItemRarity>(maxRarity === 'common' ? ['common'] : ['common', 'uncommon']);
  let count = 0;
  let credits = 0;
  let stones = 0;
  for (let i = profile.inventory.length - 1; i >= 0; i--) {
    const it = profile.inventory[i];
    if (it.locked || !allowed.has(it.rarity)) continue;
    for (const g of it.sockets) {
      if (g) profile.gems.unshift(g);
    }
    const v = getSalvageValue(it);
    credits += v.credits;
    stones += v.enhanceStones;
    count += 1;
    profile.inventory.splice(i, 1);
  }
  profile.credits += credits;
  profile.materials.enhance_stone = (profile.materials.enhance_stone ?? 0) + stones;
  return { count, credits, stones };
}

export function buyShopOffer(
  profile: RpgSaveProfile,
  offerId: string,
  rng: SeededRNG
): { ok: boolean; message: string } {
  const offer = SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: '商品不存在' };
  if (getHighestClearedChapter(profile) < offer.unlockChapterCleared) {
    return { ok: false, message: `需通关第 ${offer.unlockChapterCleared} 章解锁供应` };
  }
  if (profile.credits < offer.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${offer.creditsCost}）` };
  }

  profile.credits -= offer.creditsCost;
  if (offer.kind === 'potion') {
    profile.potions += offer.qty ?? 1;
    return { ok: true, message: `购买成功！活力剂 +${offer.qty ?? 1}` };
  }
  if (offer.kind === 'material' && offer.materialId) {
    profile.materials[offer.materialId] = (profile.materials[offer.materialId] ?? 0) + (offer.qty ?? 1);
    return { ok: true, message: `购买成功！获得 ${offer.name}` };
  }
  if (offer.kind === 'gem' && offer.gemColor) {
    profile.gems.unshift(createGemInstance(offer.gemColor, offer.gemTier ?? 1));
    return { ok: true, message: `购买成功！获得 ${offer.name}` };
  }
  if (offer.kind === 'item' && offer.templateId) {
    const item = createItemInstance(offer.templateId, offer.rarity ?? 'uncommon', rng);
    profile.inventory.unshift(item);
    return { ok: true, message: `购买成功！【${item.name}】已存入背包` };
  }
  return { ok: false, message: '无效商品' };
}

export function adoptShopPet(profile: RpgSaveProfile, petId: string): { ok: boolean; message: string } {
  const pet = getPetDef(petId);
  if (!pet || !pet.shopCost) return { ok: false, message: '该宠物无法直接购买' };
  if (profile.unlockedPets.includes(petId)) return { ok: false, message: '已领养该跟班' };
  if (pet.unlockCondition && !evaluateCondition(profile, pet.unlockCondition)) {
    return { ok: false, message: `尚未达成领养条件：${pet.unlockHint}` };
  }
  if (profile.credits < pet.shopCost) return { ok: false, message: `学分币不足（需要 ${pet.shopCost}）` };

  profile.credits -= pet.shopCost;
  profile.unlockedPets.push(petId);
  profile.activePetId = petId;
  return { ok: true, message: `领养成功！【${pet.name}】已加入随行！` };
}

export function isMainQuestReadyToClaim(profile: RpgSaveProfile): boolean {
  const q = getMainQuest(profile.activeMainQuestId);
  if (!q || profile.completedQuests.includes(q.id)) return false;
  return evaluateCondition(profile, q.objective);
}

export function claimMainQuestReward(profile: RpgSaveProfile): {
  ok: boolean;
  quest: QuestDef | null;
  graduatedNow: boolean;
  message: string;
} {
  const q = getMainQuest(profile.activeMainQuestId);
  if (!q || !isMainQuestReadyToClaim(profile)) {
    return { ok: false, quest: q, graduatedNow: false, message: '主线目标尚未达成' };
  }
  profile.completedQuests.push(q.id);
  profile.credits += q.rewards.credits;
  grantProfileXp(profile, q.rewards.xp);
  if (q.rewards.potions) profile.potions += q.rewards.potions;
  if (q.rewards.materials) {
    for (const [m, qty] of Object.entries(q.rewards.materials)) {
      profile.materials[m] = (profile.materials[m] ?? 0) + qty;
    }
  }
  if (q.rewards.petId && !profile.unlockedPets.includes(q.rewards.petId)) {
    profile.unlockedPets.push(q.rewards.petId);
    if (!profile.activePetId) profile.activePetId = q.rewards.petId;
  }
  if (q.rewards.titleId && !profile.unlockedTitles.includes(q.rewards.titleId)) {
    profile.unlockedTitles.push(q.rewards.titleId);
    profile.activeTitleId = q.rewards.titleId;
  }
  if (q.rewards.runeId) {
    profile.gems.unshift(createRuneInstance(q.rewards.runeId));
  }

  let graduatedNow = false;
  if (q.grantsGraduation) {
    profile.graduated = true;
    graduatedNow = true;
  }
  const next = getNextMainQuest(q.id);
  if (next) {
    profile.activeMainQuestId = next.id;
  }
  syncAchievementTitles(profile);
  return {
    ok: true,
    quest: q,
    graduatedNow,
    message: graduatedNow
      ? '【毕业达成】恭喜获得【星辉荣誉毕业生】与第 99 号异象大厦推荐函！'
      : `已完成主线【${q.title}】，奖励已发放！`,
  };
}

export function claimBountyReward(profile: RpgSaveProfile): { ok: boolean; message: string } {
  const target = 30;
  if (profile.bountyKills < target) {
    return { ok: false, message: `还需击败 ${target - profile.bountyKills} 只异象怪物` };
  }
  profile.bountyKills -= target;
  const maxCh = Math.max(1, getHighestClearedChapter(profile));
  const credits = 70 + maxCh * 45;
  const stones = 2 + Math.floor(maxCh * 0.75);
  profile.credits += credits;
  profile.materials.enhance_stone = (profile.materials.enhance_stone ?? 0) + stones;
  grantProfileXp(profile, 65 + maxCh * 40);
  return { ok: true, message: `悬赏交付成功！+${credits} 学分币，+${stones} 星辉强化石` };
}

export function syncAchievementTitles(profile: RpgSaveProfile): string[] {
  const newlyUnlocked: string[] = [];
  for (const title of TITLES) {
    if (evaluateCondition(profile, title.condition)) {
      if (!profile.unlockedTitles.includes(title.id)) {
        profile.unlockedTitles.push(title.id);
        newlyUnlocked.push(title.id);
      }
      if (title.grantsGraduation) {
        profile.graduated = true;
      }
    }
  }

  const validIds = new Set(TITLES.map((t) => t.id));
  profile.unlockedTitles = profile.unlockedTitles.filter((t) => validIds.has(t));
  if (!profile.activeTitleId || !profile.unlockedTitles.includes(profile.activeTitleId)) {
    profile.activeTitleId = profile.unlockedTitles[profile.unlockedTitles.length - 1] ?? 'title_freshman';
  }
  const validPets = new Set(PETS.map((p) => p.id));
  profile.unlockedPets = profile.unlockedPets.filter((p) => validPets.has(p));
  return newlyUnlocked;
}

export function hasClearedChapter(profile: RpgSaveProfile, ch: number): boolean {
  return isChapterCleared(profile, ch);
}
