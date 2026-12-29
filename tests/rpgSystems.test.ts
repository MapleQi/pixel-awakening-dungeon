import { BASE_GEAR, buyBaseGear } from '../src/content/shop/gearShop';
import { describe, expect, it } from 'vitest';
import { BASE_HERO } from '../src/content/hero';
import { ALL_EQUIP_SLOTS, getItemTemplate, ITEM_TEMPLATES } from '../src/content/items/items';
import {
  advanceItemAtBaron,
  buyStarterWeaponFromBaron,
  checkCanAdvanceItem,
} from '../src/content/shop/gearShop';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { enhanceEquipment, mergeThreeGems, socketGemIntoItem } from '../src/sim/rpg/blacksmith';
import { computeCharacterBuild } from '../src/sim/rpg/buildCalculator';
import { createGemInstance } from '../src/sim/rpg/itemFactory';
import { applyFloorClearUnlocks, equipInventoryItem, selectStarterWeapon } from '../src/sim/rpg/progression';

describe('Chapter 1 Dual-Stat 6-Slot Gear, Stat Caps, Gems, Enhancement (+20), Advancement & 4/8 Checkpoints', () => {
  it('guarantees exact starting HP=110 and equipped HP=200, all 6 slots strictly dual-stat, 1 socket per piece, and hard percentage caps', () => {
    // Every equipment template has EXACTLY 2 base stats and EXACTLY 1 socket!
    for (const tpl of ITEM_TEMPLATES) {
      expect(tpl.baseStats.length).toBe(2);
      expect(tpl.socketCount).toBe(1);
    }

    // Body is HP-primary + DEF-secondary; Legs is DEF-primary + HP-secondary
    const bodyT1 = getItemTemplate('body_t1');
    const legsT1 = getItemTemplate('legs_t1');
    expect(bodyT1.baseStats[0].stat).toBe('maxHp');
    expect(bodyT1.baseStats[1].stat).toBe('armor');
    expect(legsT1.baseStats[0].stat).toBe('armor');
    expect(legsT1.baseStats[1].stat).toBe('maxHp');
    expect(bodyT1.baseStats[0].value).toBeGreaterThan(legsT1.baseStats[1].value);
    expect(legsT1.baseStats[0].value).toBeGreaterThan(bodyT1.baseStats[1].value);

    // Exact HP = 200 across all 3 starter weapons at Lv.1 T1 +0
    const pSword = createFreshRpgProfile('sword', true);
    const bSword = computeCharacterBuild(pSword);
    expect(bSword.stats.maxHp).toBe(110);
    expect(bSword.stats.damage).toBeCloseTo(20, 5); // 20 base * (1 + 4% accessory)
    expect(bSword.stats.attackSpeed).toBeCloseTo(1.03, 5);

    const pGun = createFreshRpgProfile('gun', true);
    const bGun = computeCharacterBuild(pGun);
    expect(bGun.stats.maxHp).toBe(110);
    expect(bGun.stats.damage).toBeCloseTo(8, 5);

    const pStaff = createFreshRpgProfile('staff', true);
    const bStaff = computeCharacterBuild(pStaff);
    expect(bStaff.stats.maxHp).toBe(110);
    expect(bStaff.stats.damage).toBeCloseTo(36, 5);

    // Hard percentage stat caps: attackSpeed <= 1.50 (+50%), critChance <= 0.80 (80%), moveSpeed <= 390 (+50%)
    const capProfile = createFreshRpgProfile('sword', true);
    capProfile.credits = 600;
    for (const [id] of BASE_GEAR) expect(buyBaseGear(capProfile, id).ok).toBe(true);
    expect(computeCharacterBuild(capProfile).stats.maxHp).toBe(200);
    expect(computeCharacterBuild(capProfile).stats.armor).toBe(18);
    expect(capProfile.credits).toBe(0);
    capProfile.allocated.foc = 4000; // Push attackSpeed, critChance, moveSpeed far beyond ceilings
    for (const slot of ALL_EQUIP_SLOTS) {
      const g = createGemInstance('green', 5);
      capProfile.gems.push(g);
      socketGemIntoItem(capProfile, capProfile.equipped[slot]!.uid, 0, g.uid);
    }
    const capped = computeCharacterBuild(capProfile);
    expect(capped.stats.attackSpeed).toBeLessThanOrEqual(1.5);
    expect(capped.stats.critChance).toBeLessThanOrEqual(0.8);
    expect(capped.stats.moveSpeed).toBeLessThanOrEqual(BASE_HERO.baseStats.moveSpeed * 1.5);
  });

  it('enforces exact +1..+20 enhance costs, dual-stat scaling, and +10/+15 5-shard breakthroughs', () => {
    const profile = createFreshRpgProfile('sword', true);
    const weapon = profile.equipped.weapon!;
    profile.credits = 1000;
    profile.materials.mat_enhance = 50;
    profile.materials.shard_weapon_t1 = 0;

    for (let i = 0; i < 10; i++) {
      expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    }
    expect(weapon.enhanceLevel).toBe(10);
    expect(profile.credits).toBe(900);
    expect(profile.materials.mat_enhance).toBe(40);
    // Both weapon stats scaled +50% (+10): dmg 20->30 (*1.04 acc = 31.2), attackSpeed +3% -> +4.5% (1.045)
    expect(computeCharacterBuild(profile).stats.damage).toBeCloseTo(30, 5);
    expect(computeCharacterBuild(profile).stats.attackSpeed).toBeCloseTo(1.045, 5);

    // +10 -> +11 blocked without 5 shards
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(false);
    profile.materials.shard_weapon_t1 = 5;
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    expect(weapon.enhanceLevel).toBe(11);

    for (let i = 0; i < 4; i++) expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    expect(weapon.enhanceLevel).toBe(15);

    // +15 -> +16 blocked without 5 shards
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(false);
    profile.materials.shard_weapon_t1 = 5;
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    for (let i = 0; i < 4; i++) expect(enhanceEquipment(profile, weapon.uid).ok).toBe(true);
    expect(weapon.enhanceLevel).toBe(20);
    expect(computeCharacterBuild(profile).stats.damage).toBeCloseTo(40, 5);
    expect(computeCharacterBuild(profile).stats.attackSpeed).toBeCloseTo(1.06, 5);
    expect(enhanceEquipment(profile, weapon.uid).ok).toBe(false);
  });

  it('advances +20 T1 -> T2 +0 (1 socket), inherits dual-stat gem, and supports 3-to-1 gem synthesis', () => {
    const profile = createFreshRpgProfile('sword', true);
    const weapon = profile.equipped.weapon!;
    const redGem = createGemInstance('red', 1); // +4% dmg & +5% critMult
    profile.gems.push(redGem);
    expect(socketGemIntoItem(profile, weapon.uid, 0, redGem.uid).ok).toBe(true);

    // Verify dual-stat gem merges 3x Lv.1 Blue -> 1x Lv.2 Blue
    profile.credits = 600;
    profile.gems.push(createGemInstance('blue', 1), createGemInstance('blue', 1), createGemInstance('blue', 1));
    const merged = mergeThreeGems(profile, 'blue', 1);
    expect(merged.ok).toBe(true);
    expect(merged.createdGem?.tier).toBe(2);
    expect(merged.createdGem?.gemColor).toBe('blue');

    profile.materials.blueprint_weapon_t1 = 5;
    expect(checkCanAdvanceItem(profile, weapon).ok).toBe(false);
    weapon.enhanceLevel = 20;
    const t1MaxDmg = computeCharacterBuild(profile).stats.damage;

    const adv = advanceItemAtBaron(profile, weapon.uid);
    expect(adv.ok).toBe(true);

    const newWpn = profile.equipped.weapon!;
    expect(newWpn.templateId).toBe('wpn_sword_t2');
    expect(newWpn.enhanceLevel).toBe(0);
    expect(newWpn.socketCount).toBe(1); // Strictly 1 socket per gear = 6 total!
    expect(newWpn.sockets[0]?.uid).toBe(redGem.uid); // Gem inherited!
    expect(computeCharacterBuild(profile).stats.damage).toBeGreaterThan(t1MaxDmg);
  });

  it('allows buying the other 2 T1 starter weapons from Baron with independent 3-line growth', () => {
    const profile = createFreshRpgProfile('sword', false);
    selectStarterWeapon(profile, 'sword');
    profile.credits = 400;

    expect(buyStarterWeaponFromBaron(profile, 'sword').ok).toBe(false);
    const gunBuy = buyStarterWeaponFromBaron(profile, 'gun');
    expect(gunBuy.ok).toBe(true);
    const staffBuy = buyStarterWeaponFromBaron(profile, 'staff');
    expect(staffBuy.ok).toBe(true);

    expect(equipInventoryItem(profile, gunBuy.item!.uid).ok).toBe(true);
    expect(computeCharacterBuild(profile).weaponArchetype).toBe('gun');
    expect(computeCharacterBuild(profile).stats.damage).toBeCloseTo(8, 5);
  });

  it('unlocks checkpoints strictly per 1 / 4 / 8 rules (no 3/5/7 unlocks)', () => {
    const p1 = createFreshRpgProfile('sword', true);
    expect(p1.ch1UnlockedStartFloors).toEqual([1]);

    // Clearing F2 or F3 unlocks no checkpoint
    expect(applyFloorClearUnlocks(p1, 2)).toEqual([]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1]);

    // Clearing F4 unlocks start floor 4
    expect(applyFloorClearUnlocks(p1, 4)).toEqual([4]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1, 4]);

    // Clearing F6 unlocks no additional checkpoint
    expect(applyFloorClearUnlocks(p1, 6)).toEqual([]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1, 4]);

    // Clearing F8 unlocks start floor 8
    expect(applyFloorClearUnlocks(p1, 8)).toEqual([8]);
    expect(p1.ch1UnlockedStartFloors).toEqual([1, 4, 8]);
  });
});
