import { ActiveSkillDef, FixedSkillId, RpgSaveProfile, UltimateSkillDef, UltimateSkillId } from '../../sim/rpg/types';
import { isChapterCleared } from '../../sim/rpg/conditionEngine';

/**
 * Chapter Skill Damage Scaling: ×1.8 per chapter (Ch.1 = 1.0x, Ch.2 = 1.8x, Ch.3 = 3.24x ...).
 * Cooldowns NEVER change with chapter scaling.
 */
export function getSkillChapterMultiplier(chapterIndex: number): number {
  return Math.pow(1.8, Math.max(0, Math.floor(chapterIndex) - 1));
}

export const FIXED_SKILLS: Record<FixedSkillId, ActiveSkillDef> = {
  starlight_shock: {
    id: 'starlight_shock',
    slotIndex: 0,
    keyLabel: '1 / SHIFT',
    name: '星辉冲击',
    tag: '范围冲击 · 击退 2 米',
    iconKey: 'icon_ui_sword',
    accentColor: 0x66c7e8,
    cooldown: 8,
    wardBreak: 35,
    unlockHint: '击败第一章第 4 层小 Boss【目录管理员】解锁',
    desc: '以自身为中心爆发半径 3 米星辉冲击波，造成 80 点基础伤害（随章节 ×1.8 成长）并击退非 Boss 敌人 2 米；冷却 8 秒。',
  },
  gravity_trap: {
    id: 'gravity_trap',
    slotIndex: 1,
    keyLabel: '2',
    name: '引力陷阱',
    tag: '聚怪牵引 · 持续伤害',
    iconKey: 'icon_rune',
    accentColor: 0xa855f7,
    cooldown: 12,
    wardBreak: 24,
    unlockHint: '通关第二章解锁',
    desc: '在前方 4 米处布设持续 3 秒的引力陷阱，持续将周围怪物吸入中心并每秒造成 20 点伤害（随章节 ×1.8 成长）；冷却 12 秒。',
  },
  starlight_frenzy: {
    id: 'starlight_frenzy',
    slotIndex: 2,
    keyLabel: '3',
    name: '星辉狂暴',
    tag: '5 秒攻速伤害翻倍',
    iconKey: 'icon_ui_star',
    accentColor: 0xf7c954,
    cooldown: 20,
    wardBreak: 0,
    unlockHint: '通关第四章解锁',
    desc: '释放星辉狂暴：5 秒内武器攻速与攻击伤害全部翻倍；冷却 20 秒。',
  },
};

export const ULTIMATE_SKILLS: Record<UltimateSkillId, UltimateSkillDef> = {
  astral_judgment: {
    id: 'astral_judgment',
    name: '星穹审判',
    tag: '全屏轰炸 · 45 秒冷却',
    iconKey: 'icon_ui_crown',
    accentColor: 0xf6dc8d,
    cooldown: 45,
    wardBreak: 75,
    unlockHint: '击败第一章第 8 层大 Boss【未完结古籍魔导书】解锁',
    desc: '冷却制大招（不攒能量）：召唤星穹光柱降临全屏所有敌人，造成 300 点基础伤害（随章节 ×1.8 成长）；冷却 45 秒。',
  },
  meteor_wrath: {
    id: 'meteor_wrath',
    name: '星陨天罚',
    tag: '陨石重击 · 燃烧地面 3 秒',
    iconKey: 'icon_ui_wax_seal',
    accentColor: 0xf97316,
    cooldown: 45,
    wardBreak: 85,
    unlockHint: '通关第四章解锁',
    desc: '冷却制大招（与星穹审判二选一装备）：召唤巨型星陨轰击目标区域，造成 500 点高额范围伤害（随章节 ×1.8 成长）并留下燃烧地面 3 秒；冷却 45 秒。',
  },
};

export const FIXED_SKILL_LIST: ActiveSkillDef[] = [
  FIXED_SKILLS.starlight_shock,
  FIXED_SKILLS.gravity_trap,
  FIXED_SKILLS.starlight_frenzy,
];

export const ULTIMATE_SKILL_LIST: UltimateSkillDef[] = [
  ULTIMATE_SKILLS.astral_judgment,
  ULTIMATE_SKILLS.meteor_wrath,
];

export function isFixedSkillUnlocked(profile: RpgSaveProfile, id: FixedSkillId): boolean {
  if (id === 'starlight_shock') {
    return (profile.stats.miniBossKills ?? 0) > 0 || (profile.ch1MaxClearedFloor ?? 0) >= 4;
  }
  if (id === 'gravity_trap') {
    return isChapterCleared(profile, 2);
  }
  if (id === 'starlight_frenzy') {
    return isChapterCleared(profile, 4);
  }
  return false;
}

export function isUltimateSkillUnlocked(profile: RpgSaveProfile, id: UltimateSkillId): boolean {
  if (id === 'astral_judgment') {
    return (profile.stats.bossKills ?? 0) > 0 || (profile.ch1MaxClearedFloor ?? 0) >= 8 || isChapterCleared(profile, 1);
  }
  if (id === 'meteor_wrath') {
    return isChapterCleared(profile, 4);
  }
  return false;
}

export function getFixedSkill(id: FixedSkillId): ActiveSkillDef {
  return FIXED_SKILLS[id];
}

export function getUltimateSkill(id?: UltimateSkillId | null): UltimateSkillDef {
  return (id && ULTIMATE_SKILLS[id]) || ULTIMATE_SKILLS.astral_judgment;
}
