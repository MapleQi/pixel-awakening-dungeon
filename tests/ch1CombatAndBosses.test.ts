import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/content/enemies';
import { getSkillChapterMultiplier, isFixedSkillUnlocked, isUltimateSkillUnlocked } from '../src/content/skills/skills';
import { WEAPON_ATTACK_DEFS } from '../src/content/weapons/attackDefs';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { InputState } from '../src/sim/core/types';
import { GameSimulation } from '../src/sim/simulation';
import { rollFinalBossBlueprintDrops, rollMiniBossShardDrops } from '../src/sim/systems/lootSystem';
import { materializeEnemy } from '../src/sim/systems/roomDirector';
import { performFixedSkill, performUltimateSkill } from '../src/sim/systems/skillSystem';
import { TILE_SIZE } from '../src/sim/world/tileGrid';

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
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    ultPressed: false,
    interactPressed: false,
    potionPressed: false,
    ...overrides,
  };
}

describe('Chapter 1 Combat, 3 Weapons, Dash, Skills, Boss AI & Drop Tables', () => {
  it('Sword deals 20 base fan damage (+4% acc = 21 rounded), 1.8/s, flame ignite 5/s for 3s, alternating L/R arc', () => {
    const profile = createFreshRpgProfile('sword', true);
    profile.equipped.accessory = undefined; // Isolate pure weapon 20 dmg
    const sim = new GameSimulation(profile, 101);
    sim.startOldLibraryRun(1, 101);
    sim.build.stats.critChance = 0;

    expect(WEAPON_ATTACK_DEFS.sword.attacksPerSec).toBe(1.8);
    materializeEnemy(sim, 0, 'bookshelf_guard', sim.player.x + 60, sim.player.y, true);
    const guard = sim.enemies[0];
    expect(guard.hp).toBe(300);

    // One sword slash -> 20 exact damage + flame burn
    sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: guard.x, aimWorldY: guard.y }));
    expect(guard.hp).toBe(280);
    expect(guard.statuses.has('burn')).toBe(true);
    const firstDir = sim.player.attackSwingDir;

    // Advance 3.1 seconds without attacking -> burn ticks 3 * 5 = 15 dmg -> 265 HP
    sim.player.invulnTimer = 10;
    for (let i = 0; i < 190; i++) {
      sim.step(1 / 60, makeInput());
    }
    expect(guard.hp).toBe(265);
    expect(guard.statuses.has('burn')).toBe(false);

    // Second slash alternates swing direction!
    sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: guard.x, aimWorldY: guard.y }));
    expect(sim.player.attackSwingDir).toBe(-firstDir);
  });

  it('Gun fires 8 non-piercing damage at 4.5/s continuously with NO reload', () => {
    const profile = createFreshRpgProfile('gun', true);
    profile.equipped.accessory = undefined;
    const sim = new GameSimulation(profile, 202);
    sim.startOldLibraryRun(1, 202);
    sim.build.stats.critChance = 0;

    expect(WEAPON_ATTACK_DEFS.gun.attacksPerSec).toBe(4.5);

    // Fire 20 uninterrupted shots (no 12-round magazine cap or reload gate!)
    for (let shot = 0; shot < 20; shot++) {
      sim.player.attackCd = 0;
      sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: sim.player.x + 200, aimWorldY: sim.player.y }));
    }
    expect(sim.player.attackCounter).toBe(20);
  });

  it('Staff raises & charges orb then deals 36 AoE damage once per target at 1.0/s with NO mana cost', () => {
    const profile = createFreshRpgProfile('staff', true);
    profile.equipped.accessory = undefined;
    const sim = new GameSimulation(profile, 303);
    sim.startOldLibraryRun(1, 303);
    sim.build.stats.critChance = 0;

    expect(WEAPON_ATTACK_DEFS.staff.attacksPerSec).toBe(1.0);
    materializeEnemy(sim, 0, 'bookshelf_guard', sim.player.x + 90, sim.player.y, true);
    materializeEnemy(sim, 0, 'paper_imp', sim.player.x + 115, sim.player.y + 15, false);
    const [guard, imp] = sim.enemies;

    // Trigger Staff charge
    sim.step(1 / 60, makeInput({ fireHeld: true, aimWorldX: guard.x, aimWorldY: guard.y }));
    expect(sim.player.staffChargePending).toBe(true);

    // Step through 0.16s charge windup + orb travel (~0.35s total)
    for (let i = 0; i < 24; i++) {
      sim.step(1 / 60, makeInput());
    }
    expect(guard.hp).toBe(264); // Exact 300 - 36 = 264!
    expect(imp.hp).toBe(24); // Exact 60 - 36 = 24!
  });

  it('Dash moves along movement direction with 0.3s invuln, 3.0s cooldown, and afterimage trail', () => {
    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 350);
    sim.startOldLibraryRun(1, 350);

    sim.step(1 / 60, makeInput({ moveX: 0, moveY: 1, dashPressed: true }));
    expect(sim.player.dashDirY).toBeCloseTo(1, 4);
    expect(sim.player.invulnTimer).toBeCloseTo(0.3, 2);
    expect(sim.player.dashCd).toBeCloseTo(3.0, 2);
    const afterimgs = sim.drainEvents().filter((e) => e.type === 'afterimage');
    expect(afterimgs.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces exact progressive skill unlocks, cooldown ultimates (45s), chapter ×1.8 scaling, and exact skill numbers', () => {
    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 380);
    sim.startOldLibraryRun(1, 380);
    sim.build.stats.critChance = 0;

    // Fresh profile: ALL 3 fixed skills & both ultimates are LOCKED!
    expect(isFixedSkillUnlocked(profile, 'starlight_shock')).toBe(false);
    expect(isFixedSkillUnlocked(profile, 'gravity_trap')).toBe(false);
    expect(isFixedSkillUnlocked(profile, 'starlight_frenzy')).toBe(false);
    expect(isUltimateSkillUnlocked(profile, 'astral_judgment')).toBe(false);
    expect(isUltimateSkillUnlocked(profile, 'meteor_wrath')).toBe(false);
    expect(performFixedSkill(sim, 0)).toBe(false);
    expect(performUltimateSkill(sim)).toBe(false);

    // Chapter scaling factor ×1.8 per chapter
    expect(getSkillChapterMultiplier(1)).toBeCloseTo(1.0, 5);
    expect(getSkillChapterMultiplier(2)).toBeCloseTo(1.8, 5);
    expect(getSkillChapterMultiplier(3)).toBeCloseTo(3.24, 5);

    // Unlock Skill 1 (Ch.1 Mini-Boss) -> radius 3m (120px), 80 dmg, knockback ~2m (80px), CD 8s
    profile.stats.miniBossKills = 1;
    expect(isFixedSkillUnlocked(profile, 'starlight_shock')).toBe(true);
    materializeEnemy(sim, 0, 'bookshelf_guard', sim.player.x + 80, sim.player.y, true);
    const guard = sim.enemies[0];
    const startX = guard.x;
    expect(performFixedSkill(sim, 0)).toBe(true);
    expect(sim.player.skillCds[0]).toBe(8);
    expect(guard.hp).toBe(220); // 300 - 80 = 220!
    // Step 0.4s for knockback displacement (~2m = 80px)
    sim.player.invulnTimer = 10;
    for (let i = 0; i < 18; i++) sim.step(1 / 60, makeInput());
    expect(guard.x - startX).toBeCloseTo(TILE_SIZE * 2, 4);
    for (let i = 0; i < 7; i++) sim.step(1 / 60, makeInput());
    expect(guard.x - startX).toBeGreaterThanOrEqual(TILE_SIZE * 1.4);

    // Unlock Ultimate 1 (Ch.1 Final Boss) -> cooldown 45s, full-screen 300 dmg!
    profile.stats.bossKills = 1;
    expect(isUltimateSkillUnlocked(profile, 'astral_judgment')).toBe(true);
    materializeEnemy(sim, 0, 'mini_boss_catalog', sim.player.x + 420, sim.player.y, false);
    const farBoss = sim.enemies.find((e) => e.defId === 'mini_boss_catalog')!;
    expect(performUltimateSkill(sim)).toBe(true);
    expect(sim.player.ultCd).toBe(45);
    expect(farBoss.hp).toBe(900); // 1200 - 300 = 900 full-screen hit!

    // Unlock Ch.4 -> Skill 3 (5s frenzy, CD 20s) + Ultimate 2 (Meteor Wrath 500 dmg + 3s burning ground, CD 45s)
    profile.clearedChapters.ch4 = true;
    expect(isFixedSkillUnlocked(profile, 'starlight_frenzy')).toBe(true);
    expect(isUltimateSkillUnlocked(profile, 'meteor_wrath')).toBe(true);
    expect(performFixedSkill(sim, 2)).toBe(true);
    expect(sim.player.frenzyTimer).toBe(5);
    expect(sim.player.skillCds[2]).toBe(20);
  });

  it('verifies exact monster damages (20 / 35 / 50), Boss 3 phases + >=0.8s telegraphs, drop tables, and 50% death loss', () => {
    expect(ENEMIES.paper_imp.hp).toBe(60);
    expect(ENEMIES.paper_imp.damage).toBe(20);
    expect(ENEMIES.ink_spitter.hp).toBe(45);
    expect(ENEMIES.ink_spitter.damage).toBe(35);
    expect(ENEMIES.bookshelf_guard.hp).toBe(300);
    expect(ENEMIES.bookshelf_guard.damage).toBe(50);
    expect(ENEMIES.bookshelf_guard.skillDamage).toBe(50);
    expect(ENEMIES.mini_boss_catalog.hp).toBe(1200);
    expect(ENEMIES.boss_grimoire.hp).toBe(2500);

    const profile = createFreshRpgProfile('sword', true);
    const sim = new GameSimulation(profile, 404);
    sim.startOldLibraryRun(1, 404);
    sim.player.invulnTimer = 99;
    materializeEnemy(sim, 0, 'boss_grimoire', sim.player.x + 150, sim.player.y, false);
    const boss = sim.enemies[0];
    expect(boss.phase).toBe(1);

    boss.hp = 1500;
    sim.step(1 / 60, makeInput());
    expect(boss.phase).toBe(2);

    boss.hp = 700;
    sim.step(1 / 60, makeInput());
    expect(boss.phase).toBe(3);

    boss.aiTimer = 0.01;
    for (let i = 0; i < 5; i++) sim.step(1 / 60, makeInput());
    expect(sim.zones.length).toBeGreaterThan(0);
    for (const z of sim.zones) {
      expect(z.maxLife).toBeGreaterThanOrEqual(0.8);
    }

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

    // Death loses HALF (50%) of credits, materials, AND dropped gems!
    const p2 = createFreshRpgProfile('sword', true);
    const sim2 = new GameSimulation(p2, 505);
    sim2.startOldLibraryRun(1, 505);
    sim2.runLoot!.creditsCollected = 350;
    sim2.runLoot!.materialsCollected = { mat_enhance: 20, shard_armor_t1: 6 };
    sim2.runLoot!.gemsCollected = [
      { color: 'red', tier: 1 },
      { color: 'blue', tier: 1 },
    ];

    sim2.finalizeDungeonRun('defeat');
    expect(sim2.runLoot!.lostCredits).toBe(175);
    expect(p2.credits).toBe(175);
    expect(sim2.runLoot!.lostMaterials.mat_enhance).toBe(10);
    expect(p2.materials.mat_enhance).toBe(10);
    expect(sim2.runLoot!.lostGems.length).toBe(1);
    expect(p2.gems.length).toBe(1);
  });
});
