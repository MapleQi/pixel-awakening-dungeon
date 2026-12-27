import { describe, expect, it } from 'vitest';
import { buyCatalogGear, buyFeaturedGear, rollFeaturedGearStock } from '../src/content/shop/gearShop';
import { rollSpireChoices } from '../src/content/spire/spireEvents';
import { createFreshRpgProfile, SaveManager } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import {
  craftFromRecipe,
  enhanceEquipment,
  mergeThreeGems,
  socketGemIntoItem,
  unsocketGemFromItem,
} from '../src/sim/rpg/blacksmith';
import { computeCharacterBuild, previewEquipDelta } from '../src/sim/rpg/buildCalculator';
import { createGemInstance, createItemInstance, createRuneInstance } from '../src/sim/rpg/itemFactory';
import {
  allocateAttribute,
  claimMainQuestReward,
  equipInventoryItem,
  grantProfileXp,
  respecAttributes,
} from '../src/sim/rpg/progression';

describe('Starlight Anomaly RPG Progression, Forge & Save Systems', () => {
  it('computes consistent BuildCalculator CP, free attribute allocation, and free respec', () => {
    const profile = createFreshRpgProfile(101);
    const base = computeCharacterBuild(profile);
    expect(base.combatPower).toBeGreaterThan(80);
    expect(base.weaponArchetype).toBe('pen_blade');

    const lvlRes = grantProfileXp(profile, 600);
    expect(lvlRes.levelsGained).toBeGreaterThanOrEqual(2);
    expect(profile.statPoints).toBe(lvlRes.levelsGained * 4);

    allocateAttribute(profile, 'log', 4);
    allocateAttribute(profile, 'vit', 4);
    const upgraded = computeCharacterBuild(profile);
    expect(upgraded.combatPower).toBeGreaterThan(base.combatPower);
    expect(upgraded.stats.damage).toBeGreaterThan(base.stats.damage);
    expect(upgraded.stats.maxHp).toBeGreaterThan(base.stats.maxHp);

    expect(respecAttributes(profile)).toBe(true);
    expect(profile.allocated.log).toBe(0);
    expect(profile.statPoints).toBe(lvlRes.levelsGained * 4);
  });

  it('enforces steady pity enhancement (+1..+15 never breaks or downgrades) and crafts recipes cleanly', () => {
    const rng = new SeededRNG(42);
    const profile = createFreshRpgProfile(42);
    profile.credits = 150000;
    profile.materials.enhance_stone = 2000;
    profile.materials.mat_paper = 20;
    profile.materials.core_ch1 = 3;

    // Craft targeted rare pen blade
    const craft = craftFromRecipe(profile, 'rcp_pen_t1_rare', rng);
    expect(craft.ok).toBe(true);
    expect(craft.createdItem?.rarity).toBe('rare');
    expect(craft.createdItem?.socketCount).toBe(1);

    const wpn = craft.createdItem!;
    // +1 to +5 must be 100% guaranteed
    for (let i = 1; i <= 5; i++) {
      const r = enhanceEquipment(profile, wpn.uid, rng);
      expect(r.ok).toBe(true);
      expect(r.succeeded).toBe(true);
      expect(wpn.enhanceLevel).toBe(i);
    }

    // Push all the way to +15 and assert level NEVER decreases and pity stays in [0, 100]
    let guard = 0;
    let prevLevel = wpn.enhanceLevel;
    while (wpn.enhanceLevel < 15 && guard < 120) {
      guard++;
      const r = enhanceEquipment(profile, wpn.uid, rng);
      expect(r.ok).toBe(true);
      expect(wpn.enhanceLevel).toBeGreaterThanOrEqual(prevLevel);
      expect(wpn.enhancePity).toBeGreaterThanOrEqual(0);
      expect(wpn.enhancePity).toBeLessThanOrEqual(100);
      prevLevel = wpn.enhanceLevel;
    }
    expect(wpn.enhanceLevel).toBe(15);
  });

  it('supports lossless gem/rune socketing, 3-to-1 gem merge, set bonuses, and quest graduation', () => {
    const rng = new SeededRNG(77);
    const profile = createFreshRpgProfile(77);
    profile.level = 20;
    profile.credits = 5000;

    // Equip 4 pieces of Chronos set -> must activate 2pc and 4pc (mech_dash_echo)
    const wpn = createItemInstance('wpn_cube_t4', 'legendary', rng);
    const head = createItemInstance('head_t4', 'epic', rng);
    const body = createItemInstance('body_t4', 'epic', rng);
    const feet = createItemInstance('feet_t4', 'epic', rng);
    profile.inventory.push(wpn, head, body, feet);

    const preview = previewEquipDelta(profile, wpn);
    expect(preview.cpDelta).toBeGreaterThan(100);

    for (const it of [wpn, head, body, feet]) {
      expect(equipInventoryItem(profile, it.uid).ok).toBe(true);
    }

    // Socket a mechanism rune and unsocket it losslessly
    const rune = createRuneInstance('mech_chain_lightning');
    profile.gems.push(rune);
    expect(socketGemIntoItem(profile, wpn.uid, 0, rune.uid).ok).toBe(true);
    let build = computeCharacterBuild(profile);
    expect(build.activeMechanics).toContain('mech_overclock');
    expect(build.activeMechanics).toContain('mech_dash_echo');
    expect(build.activeMechanics).toContain('mech_chain_lightning');
    expect(build.activeSets.some((s) => s.setId === 'set_chronos' && s.count === 4)).toBe(true);

    expect(unsocketGemFromItem(profile, wpn.uid, 0).ok).toBe(true);
    expect(profile.gems.some((g) => g.uid === rune.uid)).toBe(true);

    // 3-to-1 gem synthesis
    profile.gems.push(createGemInstance('red', 1), createGemInstance('red', 1), createGemInstance('red', 1));
    const merged = mergeThreeGems(profile, 'red', 1);
    expect(merged.ok).toBe(true);
    expect(merged.createdGem?.tier).toBe(2);

    // Quest progression through Ch.1 clear grants Orange Academy Cat
    profile.clearedChapters.ch1 = ['normal'];
    const claim = claimMainQuestReward(profile);
    expect(claim.ok).toBe(true);
    expect(profile.unlockedPets).toContain('pet_cat');
  });

  it('round-trips SaveManager SLAC5 save codes cleanly', () => {
    const save = new SaveManager();
    save.profile.credits = 9876;
    save.profile.level = 12;
    const code = save.exportCode();
    expect(code.startsWith('SLAC5:')).toBe(true);

    const save2 = new SaveManager();
    const res = save2.importFromText(code);
    expect(res.ok).toBe(true);
    expect(save2.profile.credits).toBe(9876);
    expect(save2.profile.level).toBe(12);
  });

  it('supports dedicated Gear Merchant featured rolls and catalog purchases', () => {
    const rng = new SeededRNG(888);
    const profile = createFreshRpgProfile(888);
    profile.credits = 2000;

    const stock = rollFeaturedGearStock(profile, rng);
    expect(stock.length).toBe(6);

    const first = stock[0];
    const bought = buyFeaturedGear(profile, stock, first.item.uid);
    expect(bought.ok).toBe(true);
    expect(first.sold).toBe(true);
    expect(profile.inventory.some((i) => i.uid === first.item.uid)).toBe(true);

    const catRes = buyCatalogGear(profile, 'gear_wpn_cube_t1_unc', rng);
    expect(catRes.ok).toBe(true);
    expect(catRes.item?.templateId).toBe('wpn_cube_t1');

    // Early-game (Ch.0) featured gear rarity curve must keep high rarities genuinely rare
    let epicOrLeg = 0;
    let legCount = 0;
    const totalRolls = 50;
    for (let i = 0; i < totalRolls; i++) {
      const s = rollFeaturedGearStock(profile, new SeededRNG(1000 + i * 37));
      for (const entry of s) {
        if (entry.item.rarity === 'epic' || entry.item.rarity === 'legendary') epicOrLeg++;
        if (entry.item.rarity === 'legendary') legCount++;
      }
    }
    expect(legCount).toBe(0);
    expect(epicOrLeg / (totalRolls * 6)).toBeLessThan(0.06);

    // Spire Layer 2 choices must truly randomize across the expanded 9-event pool & avoid repeating prevEvent
    const seenTypes = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const cards = rollSpireChoices(2, 5, new Set(), 'swarm', new SeededRNG(2000 + i * 73));
      expect(cards.length).toBe(3);
      for (const c of cards) {
        expect(c.event.type).not.toBe('swarm');
        seenTypes.add(c.event.type);
      }
    }
    expect(seenTypes.size).toBeGreaterThanOrEqual(7);
  });

  it('derives deterministic visual loadout palettes, weapon tiers, trails, and auras from equipped gear', () => {
    const rng = new SeededRNG(4242);
    const profile = createFreshRpgProfile(4242);
    profile.level = 20;

    // 1. Fresh apprentice profile starts with classic academy_default uniform & zero aura
    let build = computeCharacterBuild(profile);
    expect(build.visualLoadout.paletteId).toBe('academy_default');
    expect(build.visualLoadout.auraTier).toBe(0);

    // 2. Equipping Alchemist coat + T2 boots activates alchemist emerald palette & enhanced sprint trail
    const bodyT2 = createItemInstance('body_t2', 'rare', rng);
    const feetT2 = createItemInstance('feet_t2', 'uncommon', rng);
    profile.inventory.push(bodyT2, feetT2);
    expect(equipInventoryItem(profile, bodyT2.uid).ok).toBe(true);
    expect(equipInventoryItem(profile, feetT2.uid).ok).toBe(true);
    build = computeCharacterBuild(profile);
    expect(build.visualLoadout.paletteId).toBe('alchemist');
    expect(build.visualLoadout.hasEnhancedTrail).toBe(true);
    expect(build.visualLoadout.trailColor).toBe(0x34d399);

    // 3. Equipping Iron Guard T3 armor switches to iron_guard charcoal-crimson armor
    const bodyT3 = createItemInstance('body_t3', 'rare', rng);
    profile.inventory.push(bodyT3);
    expect(equipInventoryItem(profile, bodyT3.uid).ok).toBe(true);
    build = computeCharacterBuild(profile);
    expect(build.visualLoadout.paletteId).toBe('iron_guard');

    // 4. Equipping Chronos T4 robe + Legendary staff activates chronos palette, gold weapon glow, and Tier-2 aura
    const bodyT4 = createItemInstance('body_t4', 'epic', rng);
    const wpnT4 = createItemInstance('wpn_staff_t4', 'legendary', rng);
    profile.inventory.push(bodyT4, wpnT4);
    expect(equipInventoryItem(profile, bodyT4.uid).ok).toBe(true);
    expect(equipInventoryItem(profile, wpnT4.uid).ok).toBe(true);
    build = computeCharacterBuild(profile);
    expect(build.weaponArchetype).toBe('star_staff');
    expect(build.visualLoadout.paletteId).toBe('chronos');
    expect(build.visualLoadout.weaponAccentColor).toBe(0xf7c954);
    expect(build.visualLoadout.auraTier).toBe(2);
  });
});
