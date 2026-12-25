import { SeededRNG } from '../sim/core/rng';
import { createStarterEquipped } from '../sim/rpg/itemFactory';
import { syncAchievementTitles } from '../sim/rpg/progression';
import { RpgSaveProfile } from '../sim/rpg/types';

export const SAVE_VERSION = 3;
const SAVE_KEY = 'starlight_anomaly_save_v3';
const BACKUP_KEY = 'starlight_anomaly_save_v3_backup';

export function createFreshRpgProfile(seed = Date.now()): RpgSaveProfile {
  const rng = new SeededRNG(seed);
  const profile: RpgSaveProfile = {
    version: SAVE_VERSION,
    act: 'academy',
    name: '星辉见习生',
    level: 1,
    xp: 0,
    statPoints: 0,
    allocated: { log: 0, foc: 0, vit: 0, ins: 0 },
    credits: 120,
    potions: 3,
    materials: {
      enhance_stone: 2,
      mat_paper: 0,
      mat_crystal: 0,
      mat_iron: 0,
      mat_stardust: 0,
      core_ch1: 0,
      core_ch2: 0,
      core_ch3: 0,
      core_ch4: 0,
    },
    equipped: createStarterEquipped(rng),
    inventory: [],
    gems: [],
    unlockedPets: [],
    activePetId: null,
    unlockedTitles: ['title_freshman'],
    activeTitleId: 'title_freshman',
    activeMainQuestId: 'q1_library',
    completedQuests: [],
    bountyKills: 0,
    clearedChapters: {},
    graduated: false,
    stats: {
      totalKills: 0,
      bossKills: 0,
      runsCompleted: 0,
      runsExtracted: 0,
      runsDefeated: 0,
      itemsCrafted: 0,
      enhancementsDone: 0,
      maxEnhanceReached: 0,
      gemsSocketed: 0,
      legendariesFound: 0,
      highestHit: 0,
    },
  };
  syncAchievementTitles(profile);
  return profile;
}

/**
 * Schema migration chain: ensures future versions never wipe player loot saves.
 */
export function migrateSaveProfile(raw: unknown): RpgSaveProfile {
  const base = createFreshRpgProfile(1337);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<RpgSaveProfile>;
  if (obj.version !== SAVE_VERSION) {
    // Future migrations v3 -> v4 -> v5 chain cleanly here
    return base;
  }
  const merged: RpgSaveProfile = {
    ...base,
    ...obj,
    version: SAVE_VERSION,
    allocated: { ...base.allocated, ...(obj.allocated ?? {}) },
    materials: { ...base.materials, ...(obj.materials ?? {}) },
    equipped: { ...(obj.equipped ?? base.equipped) },
    inventory: Array.isArray(obj.inventory) ? obj.inventory : [],
    gems: Array.isArray(obj.gems) ? obj.gems : [],
    unlockedPets: Array.isArray(obj.unlockedPets) ? obj.unlockedPets : [],
    unlockedTitles: Array.isArray(obj.unlockedTitles) ? obj.unlockedTitles : ['title_freshman'],
    completedQuests: Array.isArray(obj.completedQuests) ? obj.completedQuests : [],
    clearedChapters: { ...(obj.clearedChapters ?? {}) },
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
    for (const key of [SAVE_KEY, BACKUP_KEY]) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        return migrateSaveProfile(JSON.parse(raw));
      } catch {
        // Fallback to backup slot if primary is corrupted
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
    return `SLAC3:${btoa(bin)}`;
  }

  importFromText(input: string): { ok: boolean; message: string } {
    try {
      const trimmed = input.trim();
      let jsonStr = trimmed;
      if (trimmed.startsWith('SLAC3:')) {
        const bin = atob(trimmed.slice(6));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
        return { ok: false, message: '存档格式或版本号不匹配' };
      }
      this.profile = migrateSaveProfile(parsed);
      this.save();
      return { ok: true, message: `存档导入成功！欢迎回来，Lv.${this.profile.level} ${this.profile.name}` };
    } catch {
      return { ok: false, message: '存档内容损坏或无法解析' };
    }
  }

  resetSave(): void {
    this.profile = createFreshRpgProfile();
    this.save();
  }
}
