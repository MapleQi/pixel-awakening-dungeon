import { describe, expect, it } from 'vitest';
import { createFreshRpgProfile, migrateSaveProfile, SAVE_VERSION, SaveManager } from '../src/platform/saveManager';
import { applyFloorClearUnlocks } from '../src/sim/rpg/progression';

describe('Save Schema v6 Migration & Serialization', () => {
  it('preserves full v6 Chapter 1 progress including unlocked start floors and materials', () => {
    const p = createFreshRpgProfile('gun', true);
    p.credits = 420;
    p.materials.mat_enhance = 24;
    p.materials.shard_weapon_t1 = 7;
    p.materials.blueprint_weapon_t1 = 5;
    p.equipped.weapon!.enhanceLevel = 14;
    applyFloorClearUnlocks(p, 6);

    const restored = migrateSaveProfile(JSON.parse(JSON.stringify(p)));
    expect(restored.version).toBe(SAVE_VERSION);
    expect(restored.starterWeaponChosen).toBe(true);
    expect(restored.credits).toBe(420);
    expect(restored.ch1MaxClearedFloor).toBe(6);
    expect(restored.ch1UnlockedStartFloors).toEqual([1, 3, 5]);
    expect(restored.equipped.weapon?.enhanceLevel).toBe(14);
    expect(restored.materials.shard_weapon_t1).toBe(7);
  });

  it('cleanly resets incompatible legacy v3..v5 placeholder saves into fresh v6 profiles', () => {
    const legacyV5 = { version: 5, credits: 999999, abyssBestTier: 20, graduated: true };
    const migrated = migrateSaveProfile(legacyV5);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.starterWeaponChosen).toBe(false);
    expect(migrated.credits).toBe(0);
    expect(migrated.ch1UnlockedStartFloors).toEqual([1]);
  });

  it('exports and imports SLAC6 save codes losslessly', () => {
    const sm = new SaveManager();
    sm.profile = createFreshRpgProfile('staff', true);
    sm.profile.credits = 315;
    applyFloorClearUnlocks(sm.profile, 4);

    const code = sm.exportCode();
    expect(code.startsWith('SLAC6:')).toBe(true);

    sm.resetSave();
    expect(sm.profile.credits).toBe(0);

    const res = sm.importFromText(code);
    expect(res.ok).toBe(true);
    expect(sm.profile.credits).toBe(315);
    expect(sm.profile.ch1UnlockedStartFloors).toEqual([1, 3]);
  });
});
