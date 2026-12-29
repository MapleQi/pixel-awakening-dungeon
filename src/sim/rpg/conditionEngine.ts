import { ConditionExpr, RpgSaveProfile } from './types';

export function isChapterCleared(profile: RpgSaveProfile, chapterIndex: number): boolean {
  if (chapterIndex === 1) {
    return Boolean(profile.clearedChapters.ch1 || profile.ch1MaxClearedFloor >= 8);
  }
  return Boolean(profile.clearedChapters[`ch${chapterIndex}`]);
}

export function evaluateCondition(profile: RpgSaveProfile, cond: ConditionExpr): boolean {
  switch (cond.type) {
    case 'always':
      return true;
    case 'clear_floor':
      return (cond.chapter === 2 ? profile.ch2MaxClearedFloor : profile.ch1MaxClearedFloor) >= cond.floor;
    case 'clear_chapter':
      return isChapterCleared(profile, cond.chapterIndex);
    case 'kill_enemies':
      return profile.stats.totalKills >= cond.count;
    case 'enhance_any':
      if (cond.tier === 2) return [...Object.values(profile.equipped), ...profile.inventory].some(item => item && (item.tier > 2 || (item.tier === 2 && item.enhanceLevel >= cond.targetLevel)));
      return profile.stats.maxEnhanceReached >= cond.targetLevel;
    case 'advance_any':
      return profile.stats.advancesDone >= cond.count;
    case 'socket_any':
      return profile.stats.gemsSocketed >= cond.count;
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
    default:
      return false;
  }
}
