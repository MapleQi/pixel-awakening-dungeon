import { SeededRNG } from '../sim/core/rng';
import { createStarterEquipped } from '../sim/rpg/itemFactory';
import { syncAchievementTitles } from '../sim/rpg/progression';
import { ActId, ItemInstance, RpgSaveProfile, TacticalSkillId, UltimateSkillId } from '../sim/rpg/types';

export const SAVE_VERSION = 5;
export const SAVE_KEY = 'starlight_anomaly_save_v5';
export const BACKUP_KEY = 'starlight_anomaly_save_v5_backup';
export const LEGACY_V4_KEY = 'starlight_anomaly_save_v4';
export const LEGACY_V4_BACKUP_KEY = 'starlight_anomaly_save_v4_backup';
export const LEGACY_V3_KEY = 'starlight_anomaly_save_v3';
export const LEGACY_V3_BACKUP_KEY = 'starlight_anomaly_save_v3_backup';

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
    credits: 100,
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
    flags: {},
    stash: [],
    unlockedActs: ['academy'],
    activeSkillId: 'starfall_cleave',
    activeUltimateId: 'astral_judgment',
    abyssBestTier: 0,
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
 * Upgrades pre-V5 fractional armor affixes (e.g. +0.04) cleanly into V5 Armor Rating (e.g. +15),
 * and trims Legendary socket arrays cleanly if needed (without ever deleting socketed gems —
 * any extra socketed gem is safely returned to profile.gems!).
 */
function migrateItemToV5(item: ItemInstance, gemReturnBag: RpgSaveProfile['gems']): ItemInstance {
  const affixes = (item.affixes ?? []).map((af) => {
    if (af.stat === 'armor' && af.kind === 'flat' && af.value > 0 && af.value < 1) {
      return { ...af, value: Math.max(6, Math.round(af.value * 380)), label: '护甲值' };
    }
    return { ...af };
  });
  const sockets = Array.isArray(item.sockets) ? [...item.sockets] : [];
  const maxAllowed = item.rarity === 'legendary' || item.rarity === 'epic' ? 2 : item.rarity === 'rare' ? 1 : 0;
  while (sockets.length > maxAllowed) {
    const popped = sockets.pop();
    if (popped) gemReturnBag.unshift(popped);
  }
  return {
    ...item,
    affixes,
    socketCount: maxAllowed,
    sockets,
  };
}

/**
 * Lossless versioned schema migration pipeline (v3 -> v4 -> v5).
 * Strictly single-slot save: preserves all progress, gear, gems, and materials across versions.
 */
export function migrateSaveProfile(raw: unknown): RpgSaveProfile {
  const base = createFreshRpgProfile(1337);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<RpgSaveProfile> & { version?: number };
  if (typeof obj.version !== 'number' || obj.version < 3 || obj.version > SAVE_VERSION) {
    return base;
  }

  const wasPreV5 = obj.version < 5;
  const graduated = Boolean(obj.graduated);
  const unlockedActs: ActId[] =
    Array.isArray(obj.unlockedActs) && obj.unlockedActs.length > 0
      ? [...obj.unlockedActs]
      : graduated
        ? ['academy', 'tower']
        : ['academy'];

  const gems = Array.isArray(obj.gems) ? [...obj.gems] : [];
  const rawEquipped = { ...(obj.equipped ?? base.equipped) };
  const equipped: RpgSaveProfile['equipped'] = {};
  for (const [k, v] of Object.entries(rawEquipped)) {
    if (!v) continue;
    equipped[k as keyof RpgSaveProfile['equipped']] = wasPreV5 ? migrateItemToV5(v, gems) : v;
  }
  const inventory = (Array.isArray(obj.inventory) ? obj.inventory : []).map((it) =>
    wasPreV5 ? migrateItemToV5(it, gems) : it
  );
  const stash = (Array.isArray(obj.stash) ? obj.stash : []).map((it) =>
    wasPreV5 ? migrateItemToV5(it, gems) : it
  );

  const validSkills: TacticalSkillId[] = ['starfall_cleave', 'singularity_well', 'aegis_pulse'];
  const validUlts: UltimateSkillId[] = ['astral_judgment', 'chronos_domain'];
  const activeSkillId: TacticalSkillId =
    obj.activeSkillId && validSkills.includes(obj.activeSkillId) ? obj.activeSkillId : 'starfall_cleave';
  const activeUltimateId: UltimateSkillId =
    obj.activeUltimateId && validUlts.includes(obj.activeUltimateId) ? obj.activeUltimateId : 'astral_judgment';

  const merged: RpgSaveProfile = {
    ...base,
    ...obj,
    version: SAVE_VERSION,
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
    stash,
    unlockedActs,
    activeSkillId,
    activeUltimateId,
    abyssBestTier: typeof obj.abyssBestTier === 'number' ? Math.max(0, Math.floor(obj.abyssBestTier)) : 0,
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
    const candidates = [
      SAVE_KEY,
      BACKUP_KEY,
      LEGACY_V4_KEY,
      LEGACY_V4_BACKUP_KEY,
      LEGACY_V3_KEY,
      LEGACY_V3_BACKUP_KEY,
    ];
    for (const key of candidates) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const migrated = migrateSaveProfile(parsed);
        // Auto-persist upgraded v3/v4 saves to v5 key without wiping legacy keys
        if (key !== SAVE_KEY && key !== BACKUP_KEY) {
          try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
          } catch {
            // Ignore quota errors on auto-migration write
          }
        }
        return migrated;
      } catch {
        // Fallback cleanly to next candidate / backup slot if primary is corrupted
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
    return `SLAC5:${btoa(bin)}`;
  }

  importFromText(input: string): { ok: boolean; message: string } {
    try {
      const trimmed = input.trim();
      let jsonStr = trimmed;
      if (trimmed.startsWith('SLAC5:') || trimmed.startsWith('SLAC4:') || trimmed.startsWith('SLAC3:')) {
        const bin = atob(trimmed.slice(6));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonStr);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.version !== 'number' ||
        parsed.version < 3 ||
        parsed.version > SAVE_VERSION
      ) {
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
