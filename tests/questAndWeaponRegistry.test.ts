import { describe, expect, it } from 'vitest';
import { ACT1_CHAPTERS } from '../src/content/acts/act1_academy';
import { ALL_EQUIP_SLOTS } from '../src/content/items/items';
import { MAIN_QUESTS } from '../src/content/quests/quests';
import { WEAPON_ATTACK_DEFS } from '../src/content/weapons/attackDefs';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { claimMainQuestReward, isMainQuestReadyToClaim } from '../src/sim/rpg/progression';

describe('Chapter 1 Questline, Locked Chapters & 3-Weapon Registry', () => {
  it('provides two playable chapters and locks later entries', () => {
    expect(ACT1_CHAPTERS[0].lockedPlaceholder).toBe(false);
    expect(ACT1_CHAPTERS[1].lockedPlaceholder).toBe(false);
    expect(ACT1_CHAPTERS[2].lockedPlaceholder).toBe(true);
    expect(ACT1_CHAPTERS[3].lockedPlaceholder).toBe(true);
  });

  it('defines strictly 3 weapons (sword/gun/staff) and 6 slots including legs', () => {
    expect(Object.keys(WEAPON_ATTACK_DEFS).sort()).toEqual(['gun', 'staff', 'sword']);
    expect(ALL_EQUIP_SLOTS).toEqual(['weapon', 'head', 'body', 'legs', 'feet', 'accessory']);
  });

  it('progresses through all 4 Chapter 1 main quests cleanly', () => {
    const profile = createFreshRpgProfile('sword', true);
    expect(profile.activeMainQuestId).toBe(MAIN_QUESTS[0].id);
    expect(isMainQuestReadyToClaim(profile)).toBe(false);

    // Q1: Clear Floor 2
    profile.ch1MaxClearedFloor = 2;
    expect(isMainQuestReadyToClaim(profile)).toBe(true);
    expect(claimMainQuestReward(profile).ok).toBe(true);
    expect(profile.unlockedPets).toContain('pet_cat');

    // Q2: Enhance any item to +5
    profile.stats.maxEnhanceReached = 5;
    expect(claimMainQuestReward(profile).ok).toBe(true);

    // Q3: Clear Floor 4 Mini-Boss
    profile.ch1MaxClearedFloor = 4;
    expect(claimMainQuestReward(profile).ok).toBe(true);

    // Q4: Clear Floor 8 Final Boss
    profile.ch1MaxClearedFloor = 8;
    expect(claimMainQuestReward(profile).ok).toBe(true);
    expect(profile.completedQuests.length).toBe(4);
    expect(profile.activeMainQuestId).toBe(MAIN_QUESTS[4].id);
    expect(isMainQuestReadyToClaim(profile)).toBe(false);
    expect(profile.potions).toBe(2);
  });
});
