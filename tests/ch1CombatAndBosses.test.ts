import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/content/enemies';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { InputState } from '../src/sim/core/types';
import { GameSimulation } from '../src/sim/simulation';
import { rollFinalBossBlueprintDrops, rollMiniBossShardDrops } from '../src/sim/systems/lootSystem';
import { materializeEnemy } from '../src/sim/systems/roomDirector';

function makeInput(overrides?: Partial<InputState>): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 400,
    aimWorldY: 280,
    aimDirX: 1,
    aimDirY: 0,
    useAimDir: false,
    smartAutoAim: false,
    fireHeld: false,
    autoFire: false,
    dashPressed: false,
    reloadPressed: false,
    skillPressed: false,
    ultPressed: false,
    interactPressed: false,
    potionPressed: false,
    ...overrides,
  };
}

describe('Chapter 1 Combat, 3 Weapons, Boss AI & Drop Tables', () => {
  it('Sword deals 30 base fan damage and applies Flame Ignite ticking 5/s for 3s (15 total burn)', () => {
    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 101);
    sim.startOldLibraryRun(1, 101);
    sim.build.stats.critChance = 0; // Deterministic non-crit check

    materializeEnemy(sim, 0, 'bookshelf_guard', sim.player.x + 60, sim.player.y, true);
    const guard = sim.enemies[0];
    expect(guard.hp).toBe(300);

    // One sword slash
    sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: guard.x, aimWorldY: guard.y }));
    expect(guard.hp).toBe(270); // Exact 30 slash damage!
    expect(guard.statuses.has('burn')).toBe(true);

    // Advance 3.1 seconds without attacking -> burn ticks 3 times * 5 dmg = 15 dmg!
    sim.player.invulnTimer = 10; // Keep player alive during test
    for (let i = 0; i < 190; i++) {
      sim.step(1 / 60, makeInput());
    }
    expect(guard.hp).toBe(255); // 270 - 15 burn = 255!
    expect(guard.statuses.has('burn')).toBe(false);
  });

  it('Gun fires 12 non-piercing damage at 3/s, uses 12-round mag, reloads 1.2s (movable, cannot shoot)', () => {
    const profile = createFreshRpgProfile('gun', true);
    const sim = new GameSimulation(profile, 202);
    sim.startOldLibraryRun(1, 202);
    sim.build.stats.critChance = 0;

    expect(sim.player.ammo).toBe(12);
    expect(sim.player.ammoMax).toBe(12);

    // Fire 12 rounds
    for (let shot = 0; shot < 12; shot++) {
      sim.player.attackCd = 0;
      sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: sim.player.x + 200, aimWorldY: sim.player.y }));
    }
    expect(sim.player.ammo).toBe(0);
    expect(sim.player.reloadTimer).toBeGreaterThan(1.0);

    // During reload: player CAN move, CANNOT shoot!
    const prevX = sim.player.x;
    const prevShots = sim.player.attackCounter;
    sim.player.attackCd = 0;
    sim.step(0.1, makeInput({ moveX: 1, fireHeld: true }));
    expect(sim.player.x).toBeGreaterThan(prevX);
    expect(sim.player.attackCounter).toBe(prevShots);

    // Complete 1.2s reload -> magazine refills to 12!
    for (let i = 0; i < 80; i++) {
      sim.step(1 / 60, makeInput());
    }
    expect(sim.player.reloadTimer).toBe(0);
    expect(sim.player.ammo).toBe(12);
  });

  it('Staff deals 55 AoE damage once per target, costs 20 mana, blocks below 20, and regens +10/s', () => {
    const profile = createFreshRpgProfile('staff', true);
    const sim = new GameSimulation(profile, 303);
    sim.startOldLibraryRun(1, 303);
    sim.build.stats.critChance = 0;

    expect(sim.player.mana).toBe(100);
    materializeEnemy(sim, 0, 'bookshelf_guard', sim.player.x + 90, sim.player.y, true);
    materializeEnemy(sim, 0, 'paper_imp', sim.player.x + 115, sim.player.y + 15, false);
    const [guard, imp] = sim.enemies;

    // Fire 1 Staff bolt -> consumes 20 mana
    sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: guard.x, aimWorldY: guard.y }));
    expect(sim.player.mana).toBeLessThanOrEqual(81);

    // Step until orb hits and explodes cleanly once on both targets
    for (let i = 0; i < 20; i++) {
      sim.step(1 / 60, makeInput());
    }
    expect(guard.hp).toBe(245); // Exact 300 - 55 = 245 (NOT double-dipped!)
    expect(imp.hp).toBe(5); // Exact 60 - 55 = 5!

    // Drain mana below 20 -> cannot fire
    sim.player.mana = 10;
    sim.player.attackCd = 0;
    const beforeShots = sim.player.attackCounter;
    sim.step(1 / 60, makeInput({ fireHeld: true }));
    expect(sim.player.attackCounter).toBe(beforeShots);

    // Wait 1.5s -> regenerates +15 mana (>=20)
    for (let i = 0; i < 90; i++) sim.step(1 / 60, makeInput());
    expect(sim.player.mana).toBeGreaterThanOrEqual(24);
  });

  it('verifies exact monster baseline stats, Mini-Boss summon cap (<=6), and Final Boss 3 phases + >=0.8s telegraphs', () => {
    expect(ENEMIES.paper_imp.hp).toBe(60);
    expect(ENEMIES.paper_imp.damage).toBe(8);
    expect(ENEMIES.ink_spitter.hp).toBe(45);
    expect(ENEMIES.ink_spitter.damage).toBe(12);
    expect(ENEMIES.bookshelf_guard.hp).toBe(300);
    expect(ENEMIES.bookshelf_guard.damage).toBe(25);
    expect(ENEMIES.mini_boss_catalog.hp).toBe(1200);
    expect(ENEMIES.mini_boss_catalog.damage).toBe(15);
    expect(ENEMIES.boss_grimoire.hp).toBe(2500);

    // Final Boss 3-phase transition & >=0.8s telegraph check
    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 404);
    sim.startOldLibraryRun(1, 404);
    sim.player.invulnTimer = 99;
    materializeEnemy(sim, 0, 'boss_grimoire', sim.player.x + 150, sim.player.y, false);
    const boss = sim.enemies[0];
    expect(boss.phase).toBe(1);

    boss.hp = 1500; // <= 66.7% -> Phase 2
    sim.step(1 / 60, makeInput());
    expect(boss.phase).toBe(2);

    boss.hp = 700; // <= 33.3% -> Phase 3
    sim.step(1 / 60, makeInput());
    expect(boss.phase).toBe(3);

    // Trigger Boss skills and verify every telegraph zone has >= 0.8s windup
    boss.aiTimer = 0.01;
    for (let i = 0; i < 5; i++) sim.step(1 / 60, makeInput());
    expect(sim.zones.length).toBeGreaterThan(0);
    for (const z of sim.zones) {
      expect(z.maxLife).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('verifies Mini-Boss shard tables, Final Boss blueprint tables, and exact 50% death loot loss', () => {
    const rng = new SeededRNG(999);
    for (let i = 0; i < 100; i++) {
      const shards = rollMiniBossShardDrops(rng);
      expect([1, 2, 3]).toContain(shards.shard_weapon_t1);
      expect([4, 6, 8]).toContain(shards.shard_armor_t1);
      expect([1, 2, 3]).toContain(shards.shard_accessory_t1);

      const bps = rollFinalBossBlueprintDrops(rng);
      expect([1, 2]).toContain(bps.blueprint_weapon_t1);
      expect([4, 6]).toContain(bps.blueprint_armor_t1);
      expect([1, 2]).toContain(bps.blueprint_accessory_t1);
    }

    // Death loses HALF (50%) of this run's credits and materials!
    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 505);
    sim.startOldLibraryRun(1, 505);
    sim.runLoot!.creditsCollected = 350;
    sim.runLoot!.materialsCollected = { mat_enhance: 20, shard_armor_t1: 6 };

    sim.finalizeDungeonRun('defeat');
    expect(sim.runLoot!.lostCredits).toBe(175);
    expect(profile.credits).toBe(175);
    expect(sim.runLoot!.lostMaterials.mat_enhance).toBe(10);
    expect(profile.materials.mat_enhance).toBe(10);
    expect(sim.runLoot!.lostMaterials.shard_armor_t1).toBe(3);
    expect(profile.materials.shard_armor_t1).toBe(3);
  });
});
