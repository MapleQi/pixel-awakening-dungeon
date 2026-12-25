import { describe, expect, it } from 'vitest';
import { getItemTemplate } from '../src/content/items/items';
import { resolveWeaponAttackDef, WEAPON_ATTACK_DEFS } from '../src/content/weapons/attackDefs';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { InputState, SimPresentationEvent, WeaponArchetype } from '../src/sim/core/types';
import { evaluateCondition } from '../src/sim/rpg/conditionEngine';
import { createItemInstance } from '../src/sim/rpg/itemFactory';
import { syncAchievementTitles } from '../src/sim/rpg/progression';
import { GameSimulation } from '../src/sim/simulation';

function fireInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 900,
    aimWorldY: 400,
    aimDirX: 1,
    aimDirY: 0,
    useAimDir: true,
    smartAutoAim: false,
    fireHeld: true,
    autoFire: false,
    dashPressed: false,
    interactPressed: false,
    potionPressed: false,
  };
}

describe('Declarative Condition Engine & Data-Driven Weapon Attack Registry', () => {
  it('evaluates simple and compound ConditionExpr trees and drives achievement titles + graduation', () => {
    const profile = createFreshRpgProfile(303);
    expect(evaluateCondition(profile, { type: 'always' })).toBe(true);
    expect(evaluateCondition(profile, { type: 'level_reach', level: 5 })).toBe(false);

    // Elite clear satisfies normal prerequisite, but normal does NOT satisfy elite
    profile.clearedChapters.ch1 = ['normal'];
    expect(evaluateCondition(profile, { type: 'clear_chapter', chapterIndex: 1, difficulty: 'normal' })).toBe(true);
    expect(evaluateCondition(profile, { type: 'clear_chapter', chapterIndex: 1, difficulty: 'elite' })).toBe(false);

    profile.clearedChapters.ch2 = ['elite'];
    expect(evaluateCondition(profile, { type: 'clear_chapter', chapterIndex: 2, difficulty: 'normal' })).toBe(true);
    expect(evaluateCondition(profile, { type: 'clear_chapter', chapterIndex: 2, difficulty: 'elite' })).toBe(true);

    // Enhance fallback & material/flag conditions
    profile.stats.itemsCrafted = 1;
    expect(evaluateCondition(profile, { type: 'enhance_any', targetLevel: 3, allowCraftFallback: false })).toBe(false);
    expect(evaluateCondition(profile, { type: 'enhance_any', targetLevel: 3, allowCraftFallback: true })).toBe(true);

    profile.materials.mat_paper = 12;
    profile.flags = { met_archmage: true };
    expect(
      evaluateCondition(profile, {
        type: 'all_of',
        conditions: [
          { type: 'collect_material', materialId: 'mat_paper', count: 10 },
          { type: 'flag_set', key: 'met_archmage' },
          {
            type: 'any_of',
            conditions: [
              { type: 'level_reach', level: 99 },
              { type: 'craft_any', count: 1 },
            ],
          },
        ],
      })
    ).toBe(true);

    // Achievement titles + graduation flag driven purely by TITLES data
    profile.stats.totalKills = 160;
    profile.clearedChapters.ch4 = ['normal'];
    const newlyUnlocked = syncAchievementTitles(profile);
    expect(newlyUnlocked).toContain('title_slayer');
    expect(newlyUnlocked).toContain('title_graduate');
    expect(profile.graduated).toBe(true);
  });

  it('executes all 4 weapon archetypes and custom beam attackOverride cleanly inside headless GameSimulation', () => {
    const rng = new SeededRNG(404);
    const archetypes: Array<{ archetype: WeaponArchetype; templateId: string }> = [
      { archetype: 'pen_blade', templateId: 'wpn_pen_t1' },
      { archetype: 'cube_gun', templateId: 'wpn_cube_t1' },
      { archetype: 'alch_cannon', templateId: 'wpn_cannon_t1' },
      { archetype: 'star_staff', templateId: 'wpn_staff_t1' },
    ];

    for (const { archetype, templateId } of archetypes) {
      const def = resolveWeaponAttackDef(archetype, templateId);
      expect(def.archetype).toBe(WEAPON_ATTACK_DEFS[archetype].archetype);

      const profile = createFreshRpgProfile(404);
      profile.equipped.weapon = createItemInstance(templateId, 'rare', rng);
      const sim = new GameSimulation(profile, 404);
      sim.startDungeon(1, 'normal', 404);

      const events: SimPresentationEvent[] = [];
      sim.step(1 / 60, fireInput());
      events.push(...sim.drainEvents());

      expect(sim.player.attackCounter).toBe(1);
      expect(sim.player.attackCd).toBeGreaterThan(0);
      expect(sim.playerProjs.activeCount).toBeGreaterThanOrEqual(1);
      if (archetype === 'pen_blade') {
        expect(events.some((e) => e.type === 'slash')).toBe(true);
      }
      if (archetype === 'alch_cannon') {
        expect(sim.playerProjs.activeList[0].explosive).toBeGreaterThan(0);
      }
      if (archetype === 'star_staff') {
        expect(sim.playerProjs.activeList[0].homing).toBeGreaterThan(0);
      }
    }

    // Verify template-level `attackOverride` (exotic 'beam' delivery) works with ZERO engine edits
    const tpl = getItemTemplate('wpn_staff_t1');
    const prevOverride = tpl.attackOverride;
    try {
      tpl.attackOverride = { delivery: 'beam', color: 0xfde047, damageMult: 1.4 };
      const resolved = resolveWeaponAttackDef('star_staff', 'wpn_staff_t1');
      expect(resolved.delivery).toBe('beam');
      expect(resolved.damageMult).toBe(1.4);

      const profile = createFreshRpgProfile(505);
      profile.equipped.weapon = createItemInstance('wpn_staff_t1', 'legendary', rng);
      const sim = new GameSimulation(profile, 505);
      sim.startDungeon(1, 'normal', 505);
      sim.step(1 / 60, fireInput());
      const events = sim.drainEvents();
      expect(events.some((e) => e.type === 'beam')).toBe(true);
    } finally {
      tpl.attackOverride = prevOverride;
    }
  });
});
