import { Difficulty } from '../core/types';
import { ConditionExpr, ItemInstance, RpgSaveProfile } from './types';

export function isChapterCleared(profile: RpgSaveProfile, chapterIndex: number, difficulty?: Difficulty): boolean {
  const list = profile.clearedChapters[`ch${chapterIndex}`] ?? [];
  if (!difficulty) return list.length > 0;
  if (difficulty === 'normal') return list.length > 0; // Elite/Nightmare clears satisfy normal prerequisite
  return list.includes(difficulty);
}

/**
 * Pure declarative condition evaluator shared across Main Quests, Side Quests,
 * Achievement Titles, Pet Adoptions, and future Act II unlocks.
 */
export function evaluateCondition(profile: RpgSaveProfile, cond: ConditionExpr): boolean {
  switch (cond.type) {
    case 'always':
      return true;
    case 'clear_chapter':
      return isChapterCleared(profile, cond.chapterIndex, cond.difficulty);
    case 'kill_enemies':
      return profile.stats.totalKills >= cond.count;
    case 'enhance_any': {
      if (profile.stats.maxEnhanceReached >= cond.targetLevel) return true;
      if (cond.allowCraftFallback && profile.stats.itemsCrafted >= 1) return true;
      const allItems: ItemInstance[] = [
        ...Object.values(profile.equipped).filter((x): x is ItemInstance => Boolean(x)),
        ...profile.inventory,
      ];
      return allItems.some((i) => i.enhanceLevel >= cond.targetLevel);
    }
    case 'craft_any':
      return profile.stats.itemsCrafted >= cond.count;
    case 'socket_any':
      return profile.stats.gemsSocketed >= cond.count;
    case 'legendary_found':
      return profile.stats.legendariesFound >= cond.count;
    case 'collect_material':
      return (profile.materials[cond.materialId] ?? 0) >= cond.count;
    case 'level_reach':
      return profile.level >= cond.level;
    case 'flag_set':
      return Boolean(profile.flags?.[cond.key]);
    case 'all_of':
      return cond.conditions.every((c) => evaluateCondition(profile, c));
    case 'any_of':
      return cond.conditions.some((c) => evaluateCondition(profile, c));
  }
}
