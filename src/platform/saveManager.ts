import { getUnlockedStartFloorsForMaxCleared } from '../content/dungeon/ch1Floors';
import { ALL_EQUIP_SLOTS } from '../content/items/items';
import { createStarterEquipped } from '../sim/rpg/itemFactory';
import { syncAchievementTitles } from '../sim/rpg/progression';
import { RpgSaveProfile, TacticalSkillId, UltimateSkillId } from '../sim/rpg/types';
import { WeaponArchetype } from '../sim/core/types';

export const SAVE_VERSION = 6;
export const SAVE_KEY = 'starlight_anomaly_save_v6';
export const BACKUP_KEY = 'starlight_anomaly_save_v6_backup';

export function createFreshRpgProfile(starterWeapon: WeaponArchetype = 'sword', starterChosen = false): RpgSaveProfile {
  const profile: RpgSaveProfile = {
    version: SAVE_VERSION,
    act: 'academy',
    name: '星辉见习生',
    starterWeaponChosen: starterChosen,
    ch1MaxClearedFloor: 0,
    ch1UnlockedStartFloors: [1],
    level: 1,
    xp: 0,
    statPoints: 0,
    allocated: { log: 0, foc: 0, vit: 0, ins: 0 },
    credits: 0,
    potions: 2,
    materials: {
      mat_enhance: 0,
      shard_weapon_t1: 0,
      shard_armor_t1: 0,
      shard_accessory_t1: 0,
      blueprint_weapon_t1: 0,
      blueprint_armor_t1: 0,
      blueprint_accessory_t1: 0,
    },
    equipped: createStarterEquipped(starterWeapon),
    inventory: [],
    gems: [],
    unlockedPets: [],
    activePetId: null,
    unlockedTitles: ['title_freshman'],
    activeTitleId: 'title_freshman',
    activeMainQuestId: 'q1_library_extract',
    completedQuests: [],
    bountyKills: 0,
    clearedChapters: {},
    flags: {},
    activeSkillId: 'starfall_cleave',
    activeUltimateId: 'astral_judgment',
    stats: {
      totalKills: 0,
      miniBossKills: 0,
      bossKills: 0,
      runsCompleted: 0,
      runsExtracted: 0,
      runsDefeated: 0,
      enhancementsDone: 0,
      maxEnhanceReached: 0,
      advancesDone: 0,
      gemsSocketed: 0,
      highestHit: 0,
    },
  };
  syncAchievementTitles(profile);
  return profile;
}

/**
 * Clean Save Schema v6 Loader & Validator.
 * Old placeholder v3..v5 saves with conflicting Spire/Crafting/Affix/Ch2-4 fields
 * cleanly initialize into a fresh Chapter 1 Benchmark v6 profile so no legacy shortcuts survive!
 */
export function migrateSaveProfile(raw: unknown): RpgSaveProfile {
  const base = createFreshRpgProfile('sword', false);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<RpgSaveProfile> & { version?: number };
  if (obj.version !== SAVE_VERSION) {
    return base;
  }

  const maxFloor = typeof obj.ch1MaxClearedFloor === 'number' ? Math.max(0, Math.min(8, Math.floor(obj.ch1MaxClearedFloor))) : 0;
  const unlockedStartFloors = getUnlockedStartFloorsForMaxCleared(maxFloor);

  const validSkills: TacticalSkillId[] = ['starfall_cleave', 'singularity_well', 'aegis_pulse'];
  const validUlts: UltimateSkillId[] = ['astral_judgment', 'chronos_domain'];
  const activeSkillId: TacticalSkillId =
    obj.activeSkillId && validSkills.includes(obj.activeSkillId) ? obj.activeSkillId : 'starfall_cleave';
  const activeUltimateId: UltimateSkillId =
    obj.activeUltimateId && validUlts.includes(obj.activeUltimateId) ? obj.activeUltimateId : 'astral_judgment';

  const equipped: RpgSaveProfile['equipped'] = { ...base.equipped };
  if (obj.equipped && typeof obj.equipped === 'object') {
    for (const slot of ALL_EQUIP_SLOTS) {
      const it = obj.equipped[slot];
      if (it && typeof it.templateId === 'string') {
        equipped[slot] = {
          uid: it.uid,
          templateId: it.templateId,
          name: it.name,
          slot,
          rarity: it.rarity,
          tier: it.tier ?? 1,
          enhanceLevel: Math.max(0, Math.min(20, Math.floor(it.enhanceLevel ?? 0))),
          socketCount: it.socketCount ?? 1,
          sockets: Array.isArray(it.sockets) ? it.sockets.slice(0, it.socketCount ?? 1) : [null],
        };
      }
    }
  }

  const inventory = (Array.isArray(obj.inventory) ? obj.inventory : [])
    .filter((it) => it && typeof it.templateId === 'string' && ALL_EQUIP_SLOTS.includes(it.slot))
    .map((it) => ({
      uid: it.uid,
      templateId: it.templateId,
      name: it.name,
      slot: it.slot,
      rarity: it.rarity,
      tier: it.tier ?? 1,
      enhanceLevel: Math.max(0, Math.min(20, Math.floor(it.enhanceLevel ?? 0))),
      socketCount: it.socketCount ?? 1,
      sockets: Array.isArray(it.sockets) ? it.sockets.slice(0, it.socketCount ?? 1) : [null],
    }));

  const gems = (Array.isArray(obj.gems) ? obj.gems : []).filter(
    (g) => g && g.kind === 'gem' && typeof g.gemColor === 'string'
  );

  const merged: RpgSaveProfile = {
    ...base,
    ...obj,
    version: SAVE_VERSION,
    starterWeaponChosen: Boolean(obj.starterWeaponChosen),
    ch1MaxClearedFloor: maxFloor,
    ch1UnlockedStartFloors: unlockedStartFloors,
    allocated: { ...base.allocated, ...(obj.allocated ?? {}) },
    materials: { ...base.materials, ...(obj.materials ?? {}) },
    equipped,
    inventory,
    gems,
    unlockedPets: Array.isArray(obj.unlockedPets) ? obj.unlockedPets : [],
    unlockedTitles: Array.isArray(obj.unlockedTitles) ? obj.unlockedTitles : ['title_freshman'],
    completedQuests: Array.isArray(obj.completedQuests) ? obj.completedQuests : [],
    clearedChapters: { ...(obj.clearedChapters ?? {}) },
    flags: obj.flags && typeof obj.flags === 'object' ? { ...obj.flags } : {},
    activeSkillId,
    activeUltimateId,
    stats: { ...base.stats, ...(obj.stats ?? {}) },
  };
  syncAchievementTitles(merged);
  return merged;
}

export class SaveManager {
  profile: RpgSaveProfile;

  constructor() {
    this.profile = this.load();
  }

  private load(): RpgSaveProfile {
    if (typeof localStorage === 'undefined') return createFreshRpgProfile();
    const candidates = [SAVE_KEY, BACKUP_KEY];
    for (const key of candidates) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SAVE_VERSION) {
          return migrateSaveProfile(parsed);
        }
      } catch {
        // Fallback cleanly to backup or fresh save
      }
    }
    return createFreshRpgProfile();
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  exportJson(): string {
    return JSON.stringify(this.profile, null, 2);
  }

  exportCode(): string {
    const json = JSON.stringify(this.profile);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `SLAC6:${btoa(bin)}`;
  }

  importFromText(input: string): { ok: boolean; message: string } {
    try {
      const trimmed = input.trim();
      let jsonStr = trimmed;
      if (trimmed.startsWith('SLAC6:')) {
        const bin = atob(trimmed.slice(6));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
        return { ok: false, message: '存档版本号不匹配（仅支持第一章标杆版 v6 存档）' };
      }
      this.profile = migrateSaveProfile(parsed);
      this.save();
      return { ok: true, message: `存档导入成功！欢迎回来，Lv.${this.profile.level} ${this.profile.name}` };
    } catch {
      return { ok: false, message: '存档内容损坏或无法解析' };
    }
  }

  resetSave(): void {
    this.profile = createFreshRpgProfile('sword', false);
    this.save();
  }
}
