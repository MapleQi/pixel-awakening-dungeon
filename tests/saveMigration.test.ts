import { afterEach, describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  createFreshRpgProfile,
  LEGACY_V3_KEY,
  migrateSaveProfile,
  SAVE_KEY,
  SAVE_VERSION,
  SaveManager,
} from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { createGemInstance, createItemInstance, createRuneInstance } from '../src/sim/rpg/itemFactory';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeLegacyV3Snapshot(graduated = false): Record<string, unknown> {
  const rng = new SeededRNG(2026);
  const fresh = createFreshRpgProfile(2026);
  const wpn = createItemInstance('wpn_pen_t3', 'epic', rng);
  wpn.enhanceLevel = 7;
  wpn.enhancePity = 35;
  wpn.sockets[0] = createRuneInstance('mech_chain_lightning');
  const gem = createGemInstance('red', 2);

  // Strip V4-only fields to simulate an authentic V3 save persisted prior to V4 refactor
  const { flags: _f, stash: _s, unlockedActs: _u, ...rest } = fresh;
  return {
    ...rest,
    version: 3,
    level: 14,
    xp: 320,
    credits: 4321,
    potions: 5,
    allocated: { log: 20, foc: 15, vit: 10, ins: 5 },
    equipped: { ...fresh.equipped, weapon: wpn },
    inventory: [createItemInstance('body_t2', 'rare', rng)],
    gems: [gem],
    unlockedPets: ['pet_cat', 'pet_owl'],
    activePetId: 'pet_owl',
    clearedChapters: graduated
      ? { ch1: ['normal', 'elite'], ch2: ['normal'], ch3: ['normal'], ch4: ['normal'] }
      : { ch1: ['normal'], ch2: ['normal'] },
    graduated,
    stats: { ...fresh.stats, totalKills: 240, bossKills: 7, maxEnhanceReached: 7 },
  };
}

function encodeLegacySlac3(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `SLAC3:${btoa(bin)}`;
}

const originalLocalStorage = globalThis.localStorage;

afterEach(() => {
  if (originalLocalStorage === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  }
});

describe('Single-Slot SaveManager v5 & Lossless Migration', () => {
  it('migrates v3/v4 saves losslessly to v5, upgrades legacy armor affixes, and unlocks tower act when graduated', () => {
    const v3Normal = makeLegacyV3Snapshot(false);
    // Inject a legacy fractional armor affix to prove V5 migration upgrades it cleanly!
    (v3Normal.inventory as Array<{ affixes: Array<{ stat: string; kind: string; value: number; label: string }> }>)[0].affixes.push({
      stat: 'armor',
      kind: 'flat',
      value: 0.04,
      label: '护甲减伤',
    });
    const migrated = migrateSaveProfile(v3Normal);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.level).toBe(14);
    expect(migrated.credits).toBe(4321);
    expect(migrated.allocated.log).toBe(20);
    expect(migrated.equipped.weapon?.enhanceLevel).toBe(7);
    expect(migrated.equipped.weapon?.sockets[0]?.runeId).toBe('mech_chain_lightning');
    expect(migrated.inventory.length).toBe(1);
    const upgradedArmorAf = migrated.inventory[0].affixes.find((a) => a.stat === 'armor');
    expect(upgradedArmorAf?.value).toBeGreaterThanOrEqual(6);
    expect(migrated.activeSkillId).toBe('starfall_cleave');
    expect(migrated.activeUltimateId).toBe('astral_judgment');
    expect(migrated.abyssBestTier).toBe(0);
    expect(migrated.gems.length).toBe(1);
    expect(migrated.unlockedPets).toEqual(['pet_cat', 'pet_owl']);
    expect(migrated.flags).toEqual({});
    expect(migrated.stash).toEqual([]);
    expect(migrated.unlockedActs).toEqual(['academy']);

    const v3Graduated = makeLegacyV3Snapshot(true);
    const migratedGrad = migrateSaveProfile(v3Graduated);
    expect(migratedGrad.graduated).toBe(true);
    expect(migratedGrad.unlockedActs).toEqual(['academy', 'tower']);
    expect(migratedGrad.unlockedTitles).toContain('title_graduate');
  });

  it('imports legacy SLAC3/SLAC4 codes, exports SLAC5 codes with V5 fields, and rejects corrupt inputs safely', () => {
    const v3Code = encodeLegacySlac3(makeLegacyV3Snapshot(false));
    const manager = new SaveManager();
    const res = manager.importFromText(v3Code);
    expect(res.ok).toBe(true);
    expect(manager.profile.version).toBe(SAVE_VERSION);
    expect(manager.profile.credits).toBe(4321);
    expect(manager.profile.level).toBe(14);

    // Mutate V5 extensible fields and round-trip via SLAC5:
    manager.profile.flags = { met_dean_intro: true, act2_teaser_seen: 1 };
    manager.profile.unlockedActs = ['academy', 'tower'];
    manager.profile.activeSkillId = 'singularity_well';
    manager.profile.activeUltimateId = 'chronos_domain';
    manager.profile.abyssBestTier = 4;
    const v5Code = manager.exportCode();
    expect(v5Code.startsWith('SLAC5:')).toBe(true);

    const manager2 = new SaveManager();
    expect(manager2.importFromText(v5Code).ok).toBe(true);
    expect(manager2.profile.flags).toEqual({ met_dean_intro: true, act2_teaser_seen: 1 });
    expect(manager2.profile.unlockedActs).toEqual(['academy', 'tower']);
    expect(manager2.profile.activeSkillId).toBe('singularity_well');
    expect(manager2.profile.activeUltimateId).toBe('chronos_domain');
    expect(manager2.profile.abyssBestTier).toBe(4);

    // Corrupt / unsupported version inputs must fail gracefully without clobbering state
    const levelBefore = manager2.profile.level;
    expect(manager2.importFromText('SLAC5:!!!not_base64!!!').ok).toBe(false);
    expect(manager2.importFromText(JSON.stringify({ version: 1, level: 99 })).ok).toBe(false);
    expect(manager2.importFromText(JSON.stringify({ version: 99, level: 99 })).ok).toBe(false);
    expect(manager2.profile.level).toBe(levelBefore);
  });

  it('auto-migrates LEGACY_V3_KEY without wiping it and falls back to BACKUP_KEY when primary is corrupted', () => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });

    // Scenario A: Player returns with an existing v3 localStorage key
    const legacyPayload = JSON.stringify(makeLegacyV3Snapshot(false));
    storage.setItem(LEGACY_V3_KEY, legacyPayload);

    const mgrA = new SaveManager();
    expect(mgrA.profile.version).toBe(SAVE_VERSION);
    expect(mgrA.profile.credits).toBe(4321);
    // Upgraded save persisted to SAVE_KEY, legacy key kept intact for safety
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(storage.getItem(LEGACY_V3_KEY)).toBe(legacyPayload);

    // Scenario B: Primary SAVE_KEY gets corrupted; SaveManager recovers from BACKUP_KEY
    mgrA.profile.credits = 7777;
    mgrA.save(); // writes v5 to SAVE_KEY
    mgrA.profile.credits = 8888;
    mgrA.save(); // rotates 7777 into BACKUP_KEY, 8888 into SAVE_KEY

    storage.setItem(SAVE_KEY, '{corrupted_json_bytes...');
    const mgrB = new SaveManager();
    expect(mgrB.profile.version).toBe(SAVE_VERSION);
    expect(mgrB.profile.credits).toBe(7777);
  });
});
