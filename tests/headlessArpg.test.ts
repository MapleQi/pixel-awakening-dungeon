import { describe, expect, it } from 'vitest';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { InputState } from '../src/sim/core/types';
import { enhanceEquipment } from '../src/sim/rpg/blacksmith';
import { selectStarterWeapon } from '../src/sim/rpg/progression';
import { GameSimulation } from '../src/sim/simulation';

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
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    ultPressed: false,
    interactPressed: false,
    potionPressed: false,
    ...overrides,
  };
}

describe('End-to-End Headless Chapter 1 Loop (Starter -> Floors 1..4 -> F4 Extract & Unlock -> Enhance)', () => {
  it('clears Floors 1..4, only allows extraction at Floor 4 (not F1..F3), extracts 100%, unlocks F4 start, and enhances gear', () => {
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
        for (let t = 0; t < 60; t++) sim.step(1 / 60, idleInput());
        for (const e of sim.enemies.slice()) {
          sim.damageEnemy(
            e,
            9999,
            { chainDepth: 0, procCoeff: 1, tags: new Set(['primary']), sourceId: 'test' },
            false,
            sim.player.x,
            sim.player.y
          );
        }
        for (const pk of sim.pickups) {
          pk.x = sim.player.x;
          pk.y = sim.player.y;
        }
        sim.step(1 / 60, idleInput());
      }
      sim.step(1 / 60, idleInput());
      expect(sim.libraryRun?.floorCleared).toBe(true);
    };

    // Clear Floors 1, 2, 3 -> NO extraction allowed on F1/F2/F3!
    for (const fNum of [1, 2, 3]) {
      expect(sim.libraryRun?.currentFloor).toBe(fNum);
      clearCurrentFloor();
      expect(sim.canSafeExtract()).toBe(false);
      sim.player.x = sim.libraryRun!.stairsPos.x;
      sim.player.y = sim.libraryRun!.stairsPos.y;
      expect(sim.interactDungeonExit()).toBe(true);
    }

    // Clear Floor 4 (Mini-Boss) -> Extraction Altar activates!
    expect(sim.libraryRun?.currentFloor).toBe(4);
    clearCurrentFloor();
    expect(sim.canSafeExtract()).toBe(true);
    expect(sim.extractFromDungeon()).toBe(true);
    expect(sim.state).toBe('dungeon_extracted');

    // Unlocked Floor 4 start + Skill 1 (miniBossKills >= 1) + collected shards & credits & materials
    expect(profile.ch1UnlockedStartFloors).toEqual([1, 4]);
    expect(profile.stats.miniBossKills).toBeGreaterThanOrEqual(1);
    expect(profile.credits).toBeGreaterThan(300);
    expect(profile.materials.mat_enhance).toBeGreaterThan(20);
    expect(profile.materials.shard_weapon_t1).toBeGreaterThanOrEqual(1);

    // Enhance starter weapon at Hawk
    const enh = enhanceEquipment(profile, profile.equipped.weapon!.uid);
    expect(enh.ok).toBe(true);
    expect(profile.equipped.weapon!.enhanceLevel).toBe(1);
  });
});
