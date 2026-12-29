import { supplyOffers, POTION_LIMIT } from '../../content/crafting/crafting';
import { getUnlockedStartFloorsForMaxCleared } from '../../content/dungeon/ch1Floors';
import { getPetDef, PETS } from '../../content/pets';
import { getMainQuest, getNextMainQuest } from '../../content/quests/quests';
import { TITLES } from '../../content/titles';
import { WeaponArchetype } from '../core/types';
import { evaluateCondition, isChapterCleared } from './conditionEngine';
import { createStarterEquipped } from './itemFactory';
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

export function applyFloorClearUnlocks(profile: RpgSaveProfile, floor: number, chapter = 1): number[] {
  if (chapter !== 1 && chapter !== 2) return [];
  if (chapter === 2 && !isChapterCleared(profile, 1)) return [];
  const high = chapter === 1 ? 'ch1MaxClearedFloor' : 'ch2MaxClearedFloor';
  const starts = chapter === 1 ? 'ch1UnlockedStartFloors' : 'ch2UnlockedStartFloors';
  const previous = profile[starts];
  profile[high] = Math.max(profile[high], Math.min(8, floor));
  profile[starts] = getUnlockedStartFloorsForMaxCleared(profile[high]);
  if (profile[high] === 8) profile.clearedChapters['ch' + chapter] = true;
  return profile[starts].filter(f => !previous.includes(f));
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
  const offer = supplyOffers(isChapterCleared(profile, 1)).find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: '商品不存在' };
  if (profile.credits < offer.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${offer.creditsCost}）` };
  }

  if (profile.potions >= POTION_LIMIT) return { ok: false, message: '最多携带 5 瓶药水' };
  profile.credits -= offer.creditsCost;
  profile.potions++;
  return { ok: true, message: '已购买治疗药水 ×1' };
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
export function claimBountyReward(profile: RpgSaveProfile, chapter: 1 | 2 = 1): { ok: boolean; message: string } {
  const target = 30;
  const key = chapter === 2 ? 'labBountyKills' : 'bountyKills';
  const credits = chapter === 2 ? 120 : 60;
  if (profile[key] < target) {
    return { ok: false, message: `还需击败 ${target - profile[key]} 只异象怪物` };
  }
  profile[key] -= target;
  profile.credits += credits;
  grantProfileXp(profile, 50);
  return { ok: true, message: '悬赏已交付！+' + credits + ' 学分币，+50 经验' };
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
