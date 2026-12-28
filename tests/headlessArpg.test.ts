import { describe, expect, it } from 'vitest';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { InputState } from '../src/sim/core/types';
import { GameSimulation } from '../src/sim/simulation';
import { enhanceEquipment } from '../src/sim/rpg/blacksmith';
import { selectStarterWeapon } from '../src/sim/rpg/progression';

function idleInput(overrides?: Partial<InputState>): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 500,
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

describe('End-to-End Headless Chapter 1 Loop (Starter -> Floor 1 -> Stairs -> Floor 2 -> Extract -> Enhance)', () => {
  it('completes a full 2-floor Old Library run, extracts ~350 credits & ~20 mats, and enhances gear cleanly', () => {
    const profile = createFreshRpgProfile('sword', false);
    selectStarterWeapon(profile, 'sword');
    const sim = new GameSimulation(profile, 20261228);

    sim.startOldLibraryRun(1, 20261228);
    expect(sim.libraryRun?.currentFloor).toBe(1);
    expect(sim.build.stats.maxHp).toBe(200);

    const clearCurrentFloor = () => {
      const floor = sim.floor!;
      for (const seg of floor.segments) {
        sim.player.x = seg.triggerX + 20;
        sim.step(1 / 60, idleInput());
        // Let spawn portals materialize
        for (let t = 0; t < 40; t++) sim.step(1 / 60, idleInput());
        // Defeat every enemy in segment
        for (const e of sim.enemies.slice()) {
          sim.damageEnemy(e, 9999, { chainDepth: 0, procCoeff: 1, tags: new Set(['primary']), sourceId: 'test' }, false, sim.player.x, sim.player.y);
        }
        // Scoop pickups
        for (const pk of sim.pickups) {
          pk.x = sim.player.x;
          pk.y = sim.player.y;
        }
        sim.step(1 / 60, idleInput());
      }
      // Final tick to mark floor cleared
      sim.step(1 / 60, idleInput());
      expect(sim.libraryRun?.floorCleared).toBe(true);
    };

    // Clear Floor 1 -> interact with East Stairs -> descend to Floor 2
    clearCurrentFloor();
    expect(sim.canSafeExtract()).toBe(false); // No extraction on Floor 1!
    sim.player.x = sim.libraryRun!.stairsPos.x;
    sim.player.y = sim.libraryRun!.stairsPos.y;
    expect(sim.interactDungeonExit()).toBe(true);
    expect(sim.libraryRun?.currentFloor).toBe(2);

    // Clear Floor 2 -> Extraction Altar becomes active!
    clearCurrentFloor();
    expect(sim.canSafeExtract()).toBe(true);
    expect(sim.extractFromDungeon()).toBe(true);
    expect(sim.state).toBe('dungeon_extracted');

    // Verify 2-floor economy ballpark (~350 credits, ~20 mats)
    expect(profile.credits).toBeGreaterThanOrEqual(250);
    expect(profile.credits).toBeLessThanOrEqual(460);
    expect(profile.materials.mat_enhance).toBeGreaterThanOrEqual(12);
    expect(profile.materials.mat_enhance).toBeLessThanOrEqual(28);

    // Enhance starter weapon at Hawk using collected coins & materials
    const enh = enhanceEquipment(profile, profile.equipped.weapon!.uid);
    expect(enh.ok).toBe(true);
    expect(profile.equipped.weapon!.enhanceLevel).toBe(1);
  });
});
