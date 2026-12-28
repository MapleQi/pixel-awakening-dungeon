import { describe, expect, it } from 'vitest';
import {
  advanceItemAtBaron,
  buyStarterWeaponFromBaron,
  checkCanAdvanceItem,
} from '../src/content/shop/gearShop';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { enhanceEquipment, socketGemIntoItem } from '../src/sim/rpg/blacksmith';
import { computeCharacterBuild } from '../src/sim/rpg/buildCalculator';
import { createGemInstance } from '../src/sim/rpg/itemFactory';
import { applyFloorClearUnlocks, equipInventoryItem, selectStarterWeapon } from '../src/sim/rpg/progression';

describe('Chapter 1 Equipment, Enhancement (+20), Breakthrough, Advancement & Unlock Systems', () => {
  it('guarantees exact baseline stats at Lv.1 with T1 starter set (HP=200, Sword=30, Gun=12, Staff=55)', () => {
    const pSword = createFreshRpgProfile('sword', true);
    const bSword = computeCharacterBuild(pSword);
    expect(bSword.stats.maxHp).toBe(200);
    expect(bSword.stats.damage).toBe(30);

    const pGun = createFreshRpgProfile('gun', true);
    const bGun = computeCharacterBuild(pGun);
    expect(bGun.stats.maxHp).toBe(200);
    expect(bGun.stats.damage).toBe(12);

    const pStaff = createFreshRpgProfile('staff', true);
    const bStaff = computeCharacterBuild(pStaff);
    expect(bStaff.stats.maxHp).toBe(200);
    expect(bStaff.stats.damage).toBe(55);
  });

  it('enforces exact +1..+20 enhance costs (10c+1m / 25c+2m), +10->11 & +15->16 5-shard breakthroughs, and +5%/lvl', () => {
    const profile = createFreshRpgProfile('sword', true);
    const weapon = profile.equipped.weapon!;
    profile.credits = 1000;
    profile.materials.mat_enhance = 50;
    profile.materials.shard_weapon_t1 = 0;

    // Enhance +0 -> +10: 10 steps * (10 credits + 1 mat) = 100 credits, 10 mats
    for (let i = 0; i < 10; i++) {
      const r = enhanceEquipment(profile, weapon.uid);
      expect(r.ok).toBe(true);
    }
    expect(weapon.enhanceLevel).toBe(10);
    expect(profile.credits).toBe(900);
    expect(profile.materials.mat_enhance).toBe(40);
    expect(computeCharacterBuild(profile).stats.damage).toBeCloseTo(45, 5); // 30 * 1.5 = 45

    // +10 -> +11 MUST fail without 5 weapon shards!
    const blocked11 = enhanceEquipment(profile, weapon.uid);
    expect(blocked11.ok).toBe(false);
    expect(weapon.enhanceLevel).toBe(10);

    // Grant 5 shards -> +10 -> +11 succeeds (costs 25c + 2m + 5 shards)
    profile.materials.shard_weapon_t1 = 5;
    const bt11 = enhanceEquipment(profile, weapon.uid);
    expect(bt11.ok).toBe(true);
    expect(weapon.enhanceLevel).toBe(11);
    expect(profile.materials.shard_weapon_t1).toBe(0);
    expect(profile.credits).toBe(875);
    expect(profile.materials.mat_enhance).toBe(38);

    // Enhance +11 -> +15 (4 steps * 25c + 2m = 100c + 8m)
    for (let i = 0; i < 4; i++) {
      expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    }
    expect(weapon.enhanceLevel).toBe(15);

    // +15 -> +16 MUST fail without 5 weapon shards!
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(false);
    profile.materials.shard_weapon_t1 = 5;
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    expect(weapon.enhanceLevel).toBe(16);

    // Enhance +16 -> +20
    for (let i = 0; i < 4; i++) {
      expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    }
    expect(weapon.enhanceLevel).toBe(20);
    expect(computeCharacterBuild(profile).stats.damage).toBeCloseTo(60, 5); // 30 * 2.0 = 60

    // Cannot enhance beyond +20
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(false);
  });

  it('advances +20 T1 item at Baron (+5 BPs + 200 credits) -> T2 +0 stronger than T1 +20 and inherits gems', () => {
    const profile = createFreshRpgProfile('sword', true);
    const weapon = profile.equipped.weapon!;
    // Socket a Lv.1 Red Gem (+3 dmg) into T1 weapon first
    const gem = createGemInstance('red', 1);
    profile.gems.push(gem);
    expect(socketGemIntoItem(profile, weapon.uid, 0, gem.uid).ok).toBe(true);

    // Cannot advance below +20
    profile.credits = 500;
    profile.materials.blueprint_weapon_t1 = 5;
    expect(checkCanAdvanceItem(profile, weapon).ok).toBe(false);

    // Raise to +20
    weapon.enhanceLevel = 20;
    const t1MaxDmg = computeCharacterBuild(profile).stats.damage; // 60 + 3 gem = 63
    expect(t1MaxDmg).toBe(63);

    // Advance at Baron
    const adv = advanceItemAtBaron(profile, weapon.uid);
    expect(adv.ok).toBe(true);
    expect(profile.credits).toBe(300);
    expect(profile.materials.blueprint_weapon_t1).toBe(0);

    const newWpn = profile.equipped.weapon!;
    expect(newWpn.templateId).toBe('wpn_sword_t2');
    expect(newWpn.enhanceLevel).toBe(0);
    expect(newWpn.socketCount).toBe(2);
    expect(newWpn.sockets[0]?.uid).toBe(gem.uid); // Gem inherited!

    const t2BaseDmg = computeCharacterBuild(profile).stats.damage; // 66 + 3 gem = 69 > 63!
    expect(t2BaseDmg).toBeGreaterThan(t1MaxDmg);
    expect(t2BaseDmg).toBe(69);
  });

  it('allows buying the other 2 T1 starter weapons from Baron with independent 3-line growth', () => {
    const profile = createFreshRpgProfile('sword', false);
    selectStarterWeapon(profile, 'sword');
    profile.credits = 400;

    // Cannot re-buy already-owned sword line
    expect(buyStarterWeaponFromBaron(profile, 'sword').ok).toBe(false);

    // Can buy Gun & Staff
    const gunBuy = buyStarterWeaponFromBaron(profile, 'gun');
    expect(gunBuy.ok).toBe(true);
    const staffBuy = buyStarterWeaponFromBaron(profile, 'staff');
    expect(staffBuy.ok).toBe(true);
    expect(profile.credits).toBe(100);

    // Switching to Gun switches build archetype & base damage cleanly
    expect(equipInventoryItem(profile, gunBuy.item!.uid).ok).toBe(true);
    expect(computeCharacterBuild(profile).weaponArchetype).toBe('gun');
    expect(computeCharacterBuild(profile).stats.damage).toBe(12);
  });

  it('unlocks starting floors strictly per 1/3/5/7 rules (clearing up to F6 unlocks BOTH 3 and 5)', () => {
    const p1 = createFreshRpgProfile('sword', true);
    expect(p1.ch1UnlockedStartFloors).toEqual([1]);

    // Clearing F2 unlocks no new start floor
    expect(applyFloorClearUnlocks(p1, 2)).toEqual([]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1]);

    // Single push reaching & clearing F6 unlocks BOTH 3 and 5 simultaneously!
    const newly = applyFloorClearUnlocks(p1, 6);
    expect(newly).toEqual([3, 5]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1, 3, 5]);

    // Clearing F8 unlocks 7
    expect(applyFloorClearUnlocks(p1, 8)).toEqual([7]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1, 3, 5, 7]);
  });
});
