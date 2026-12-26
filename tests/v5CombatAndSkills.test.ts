import { describe, expect, it } from 'vitest';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { InputState } from '../src/sim/core/types';
import { reforgeItemAffixes, socketGemIntoItem } from '../src/sim/rpg/blacksmith';
import { computeCharacterBuild, LEECH_CAP_MAX_HP_RATIO, MAX_ACTIVE_MECHANICS } from '../src/sim/rpg/buildCalculator';
import { createItemInstance, createRuneInstance } from '../src/sim/rpg/itemFactory';
import { GameSimulation } from '../src/sim/simulation';
import { computeArmorMitigation } from '../src/sim/stats/statPipeline';
import { materializeEnemy } from '../src/sim/systems/roomDirector';
import { performTacticalSkill, performUltimateSkill } from '../src/sim/systems/skillSystem';

const IDLE_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  aimWorldX: 600,
  aimWorldY: 400,
  aimDirX: 1,
  aimDirY: 0,
  useAimDir: false,
  smartAutoAim: false,
  fireHeld: false,
  autoFire: false,
  dashPressed: false,
  skillPressed: false,
  ultPressed: false,
  interactPressed: false,
  potionPressed: false,
};

describe('V5 Anti-Collapse Math, Active Skills, Boss Ward, Reforge & Endless Abyss', () => {
  it('enforces hyperbolic armor cap (<=65%), attackSpeed ceiling (<=3.2), and 3-Core Mechanic cap', () => {
    expect(computeArmorMitigation(0, 1)).toBe(0);
    expect(computeArmorMitigation(9000, 1)).toBeLessThanOrEqual(0.65);
    expect(computeArmorMitigation(200, 4)).toBeLessThan(computeArmorMitigation(200, 1));

    const rng = new SeededRNG(505);
    const profile = createFreshRpgProfile(505);
    profile.level = 25;
    profile.allocated.foc = 80;
    const wpn = createItemInstance('wpn_cube_t4', 'legendary', rng);
    const body = createItemInstance('body_t4', 'legendary', rng);
    profile.equipped.weapon = wpn;
    profile.equipped.body = body;
    profile.gems.push(
      createRuneInstance('mech_multishot'),
      createRuneInstance('mech_chain_lightning'),
      createRuneInstance('mech_soul_orbs'),
      createRuneInstance('mech_titan_thorns')
    );
    socketGemIntoItem(profile, wpn.uid, 0, profile.gems[0].uid);
    socketGemIntoItem(profile, wpn.uid, 1, profile.gems[0].uid);
    socketGemIntoItem(profile, body.uid, 0, profile.gems[0].uid);
    socketGemIntoItem(profile, body.uid, 1, profile.gems[0].uid);

    const build = computeCharacterBuild(profile);
    expect(build.activeMechanics.length).toBe(MAX_ACTIVE_MECHANICS);
    expect(build.overflowMechanics.length).toBeGreaterThanOrEqual(1);
    expect(build.stats.attackSpeed).toBeLessThanOrEqual(3.2);
    expect(build.stats.lifesteal).toBeLessThanOrEqual(0.18);
    expect(build.leechCapPerSec).toBe(Math.round(build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO));
  });

  it('caps per-second lifesteal recovery strictly to 12% MaxHP/sec even under massive hits', () => {
    const profile = createFreshRpgProfile(707);
    profile.allocated.ins = 60;
    const sim = new GameSimulation(profile, 707);
    sim.startDungeon(1, 'normal', 707);
    // Simulate heavy damage taken and equip high lifesteal
    sim.build.stats.lifesteal = 0.18;
    sim.player.hp = sim.build.stats.maxHp * 0.25;
    const hpStart = sim.player.hp;
    const maxLeech = sim.build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO;

    materializeEnemy(sim, 0, 'boss_grimoire', sim.player.x + 40, sim.player.y, false);
    const boss = sim.enemies[0];
    // Deliver huge damage within 1 tick -> leech MUST NOT exceed 12% MaxHP leech budget!
    sim.damageEnemy(boss, 50000, { sourceId: 'test', tags: new Set(['primary']), procCoeff: 1, chainDepth: 0 }, false, sim.player.x, sim.player.y);
    expect(sim.player.hp - hpStart).toBeLessThanOrEqual(maxLeech + 1);
  });

  it('executes Tactical Skills & Ultimates to break Boss Arcane Ward (+45% staggered vulnerability)', () => {
    const profile = createFreshRpgProfile(909);
    profile.activeSkillId = 'starfall_cleave';
    profile.activeUltimateId = 'astral_judgment';
    const sim = new GameSimulation(profile, 909);
    sim.startDungeon(1, 'normal', 909);

    materializeEnemy(sim, 0, 'boss_grimoire', sim.player.x + 80, sim.player.y, false);
    const boss = sim.enemies[0];
    expect(boss.wardMax).toBeGreaterThan(0);
    expect(boss.ward).toBe(boss.wardMax);

    // Hit Boss with Starfall Cleave -> reduces Ward cleanly
    sim.player.aimAngle = 0;
    expect(performTacticalSkill(sim)).toBe(true);
    expect(sim.player.skillCd).toBeGreaterThan(0);
    expect(boss.ward).toBeLessThan(boss.wardMax);

    // Fire Astral Judgment Ultimate -> shatters remaining Boss Ward into 3.5s stagger!
    sim.player.ultCharge = 100;
    expect(performUltimateSkill(sim)).toBe(true);
    expect(sim.orbitalStrikes.length).toBe(7);
    for (let i = 0; i < 120; i++) {
      sim.step(1 / 60, IDLE_INPUT);
    }
    expect(boss.staggerTimer).toBeGreaterThan(0);

    // Test Chronos Domain & Singularity Well + Aegis Pulse
    profile.activeSkillId = 'singularity_well';
    sim.player.skillCd = 0;
    expect(performTacticalSkill(sim)).toBe(true);
    expect(sim.gravityWells.length).toBe(1);

    profile.activeSkillId = 'aegis_pulse';
    sim.player.skillCd = 0;
    sim.spawnEnemyProj(sim.player.x + 60, sim.player.y, Math.PI, 100, 10, 8, 0xff0000);
    expect(sim.enemyProjs.activeList.length).toBe(1);
    expect(performTacticalSkill(sim)).toBe(true);
    expect(sim.enemyProjs.activeList.length).toBe(0);
    expect(sim.player.shield).toBeGreaterThan(0);
  });

  it('reforges item affixes cleanly while honoring optional 1-affix lock', () => {
    const rng = new SeededRNG(303);
    const profile = createFreshRpgProfile(303);
    profile.credits = 2000;
    profile.materials.mat_crystal = 50;

    const item = createItemInstance('wpn_pen_t2', 'epic', rng);
    profile.inventory.push(item);
    expect(item.affixes.length).toBe(3);

    const lockedSnapshot = { ...item.affixes[0] };
    const res = reforgeItemAffixes(profile, item.uid, 0, rng);
    expect(res.ok).toBe(true);
    expect(item.affixes[0]).toEqual(lockedSnapshot);
    expect(item.affixes.length).toBe(3);
  });

  it('scales Endless Astral Abyss tiers and updates abyssBestTier on victory', () => {
    const profile = createFreshRpgProfile(404);
    profile.graduated = true;
    const sim = new GameSimulation(profile, 404);
    sim.startAbyssDungeon(3, 404);
    expect(sim.spire?.abyssTier).toBe(3);
    expect(sim.spire?.abyssAffixName).toBeTruthy();

    sim.finalizeDungeonRun('victory');
    expect(profile.abyssBestTier).toBe(3);

    // Verify defeat keeps player.hp strictly at 0 (no 5% bounce-back bug!)
    sim.startDungeon(1, 'normal', 405);
    sim.player.hp = 0;
    sim.finalizeDungeonRun('defeat');
    expect(sim.player.hp).toBe(0);
  });

  it('cycles 3-hit melee combo (Forehand -> Backhand -> Heavy Lunge Finisher) with forward footwork impulse', () => {
    const profile = createFreshRpgProfile(612);
    const sim = new GameSimulation(profile, 612);
    sim.startDungeon(1, 'normal', 612);
    expect(sim.build.weaponArchetype).toBe('pen_blade');
    expect(sim.player.comboStep).toBe(0);

    const fireInput: InputState = {
      ...IDLE_INPUT,
      aimWorldX: sim.player.x + 120,
      aimWorldY: sim.player.y,
      fireHeld: true,
    };

    // Hit 1: Forehand Cleave -> advances comboStep to 1 + triggers forward lunge
    sim.step(1 / 60, fireInput);
    expect(sim.player.comboStep).toBe(1);
    expect(sim.player.lungeVx).toBeGreaterThan(80);
    expect(sim.player.attackSwingTimer).toBeGreaterThan(0);

    // Wait out cooldown for Hit 2: Backhand Sweep -> advances comboStep to 2
    for (let i = 0; i < 45; i++) sim.step(1 / 60, IDLE_INPUT);
    sim.step(1 / 60, fireInput);
    expect(sim.player.comboStep).toBe(2);
    expect(sim.player.lungeVx).toBeGreaterThan(80);

    // Wait out cooldown for Hit 3: Heavy Finisher -> wraps comboStep to 0 with stronger lunge impulse!
    for (let i = 0; i < 45; i++) sim.step(1 / 60, IDLE_INPUT);
    sim.step(1 / 60, fireInput);
    expect(sim.player.comboStep).toBe(0);
    expect(sim.player.lungeVx).toBeGreaterThan(180);
  });
});
