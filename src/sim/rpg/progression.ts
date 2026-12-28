import { SHOP_OFFERS } from '../../content/crafting/crafting';
import { getUnlockedStartFloorsForMaxCleared } from '../../content/dungeon/ch1Floors';
import { getPetDef, PETS } from '../../content/pets';
import { getMainQuest, getNextMainQuest } from '../../content/quests/quests';
import { TITLES } from '../../content/titles';
import { WeaponArchetype } from '../core/types';
import { evaluateCondition, isChapterCleared } from './conditionEngine';
import { createGemInstance, createStarterEquipped } from './itemFactory';
import { AttributeKey, QuestDef, RpgSaveProfile } from './types';

export { isChapterCleared } from './conditionEngine';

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

export function selectStarterWeapon(profile: RpgSaveProfile, weapon: WeaponArchetype): void {
  profile.equipped = createStarterEquipped(weapon);
  profile.inventory = [];
  profile.starterWeaponChosen = true;
}

/**
 * Updates unlocked Chapter 1 starting floors strictly per directive:
 * - Floor 1 default
 * - Clearing Floor 4 unlocks Floor 3 start
 * - Clearing Floor 6 unlocks Floor 5 start
 * - Clearing Floor 8 unlocks Floor 7 start
 * - Clearing up to Floor 6 in one run unlocks BOTH 3 and 5 simultaneously!
 */
export function applyFloorClearUnlocks(profile: RpgSaveProfile, highestFloorClearedInRun: number): number[] {
  const prevUnlocked = new Set(profile.ch1UnlockedStartFloors ?? [1]);
  profile.ch1MaxClearedFloor = Math.max(profile.ch1MaxClearedFloor ?? 0, highestFloorClearedInRun);
  const nextUnlocked = getUnlockedStartFloorsForMaxCleared(profile.ch1MaxClearedFloor);
  profile.ch1UnlockedStartFloors = nextUnlocked;
  if (profile.ch1MaxClearedFloor >= 8) {
    profile.clearedChapters.ch1 = true;
  }
  return nextUnlocked.filter((f) => !prevUnlocked.has(f));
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
  if (idx < 0) return { ok: false, message: '行囊中未找到该装备' };
  const item = profile.inventory[idx];
  profile.inventory.splice(idx, 1);
  const old = profile.equipped[item.slot];
  if (old) {
    profile.inventory.unshift(old);
  }
  profile.equipped[item.slot] = item;
  return { ok: true, message: `已切换装备【${item.name}】` };
}

export function buyShopOffer(profile: RpgSaveProfile, offerId: string): { ok: boolean; message: string } {
  const offer = SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: '商品不存在' };
  if (profile.credits < offer.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${offer.creditsCost}）` };
  }

  profile.credits -= offer.creditsCost;
  if (offer.kind === 'potion') {
    profile.potions += offer.qty ?? 1;
    return { ok: true, message: `购买成功！活力剂 +${offer.qty ?? 1}` };
  }
  if (offer.kind === 'gem' && offer.gemColor) {
    profile.gems.unshift(createGemInstance(offer.gemColor, offer.gemTier ?? 1));
    return { ok: true, message: `购买成功！获得 ${offer.name}（可随时在霍克处镶嵌/拆换）` };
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
  message: string;
} {
  const q = getMainQuest(profile.activeMainQuestId);
  if (!q || !isMainQuestReadyToClaim(profile)) {
    return { ok: false, quest: q, message: '主线目标尚未达成' };
  }
  profile.completedQuests.push(q.id);
  profile.credits += q.rewards.credits;
  grantProfileXp(profile, q.rewards.xp);
  if (q.rewards.potions) profile.potions += q.rewards.potions;
  if (q.rewards.petId && !profile.unlockedPets.includes(q.rewards.petId)) {
    profile.unlockedPets.push(q.rewards.petId);
    if (!profile.activePetId) profile.activePetId = q.rewards.petId;
  }
  if (q.rewards.titleId && !profile.unlockedTitles.includes(q.rewards.titleId)) {
    profile.unlockedTitles.push(q.rewards.titleId);
    profile.activeTitleId = q.rewards.titleId;
  }

  const next = getNextMainQuest(q.id);
  if (next) {
    profile.activeMainQuestId = next.id;
  }
  syncAchievementTitles(profile);
  return {
    ok: true,
    quest: q,
    message: `已完成主线【${q.title}】，报酬已发放！`,
  };
}

/**
 * Modest credit-only bounty (30 kills -> 60 credits + 50 XP, ZERO free materials/shards/blueprints!)
 */
export function claimBountyReward(profile: RpgSaveProfile): { ok: boolean; message: string } {
  const target = 30;
  if (profile.bountyKills < target) {
    return { ok: false, message: `还需击败 ${target - profile.bountyKills} 只异象怪物` };
  }
  profile.bountyKills -= target;
  profile.credits += 60;
  grantProfileXp(profile, 50);
  return { ok: true, message: '外勤悬赏交付成功！+60 学分币，+50 经验' };
}

export function syncAchievementTitles(profile: RpgSaveProfile): string[] {
  const newlyUnlocked: string[] = [];
  for (const title of TITLES) {
    if (evaluateCondition(profile, title.condition)) {
      if (!profile.unlockedTitles.includes(title.id)) {
        profile.unlockedTitles.push(title.id);
        newlyUnlocked.push(title.id);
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
