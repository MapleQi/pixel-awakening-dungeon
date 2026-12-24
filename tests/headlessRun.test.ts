import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/content/cards';
import { InputState } from '../src/sim/core/types';
import { GameSimulation } from '../src/sim/simulation';

const idleInput = (x: number, y: number): InputState => ({
  moveX: 0,
  moveY: 0,
  aimWorldX: x + 100,
  aimWorldY: y,
  fireHeld: false,
  autoFire: false,
  dashPressed: false,
  interactPressed: false,
});

describe('Headless Multi-Room Dungeon Full Loop', () => {
  it('completes starter draft, room lock/clear, treasure chest, shrine, boss kill, and portal floor transition', () => {
    const sim = new GameSimulation();
    sim.startRun(2026);
    expect(sim.state).toBe('draft');
    expect(sim.currentDraftChoices.length).toBe(3);

    // 1. Starter pick
    sim.selectDraftCard(0);
    expect(sim.state).toBe('playing');
    expect(sim.player.cards.length).toBe(1);

    // 2. Step into a combat room -> gates must lock & portals must spawn
    const combatRoom = sim.floor.rooms.find((r) => r.type === 'combat')!;
    sim.player.x = combatRoom.cx;
    sim.player.y = combatRoom.cy;
    sim.step(1 / 60, idleInput(combatRoom.cx, combatRoom.cy));
    expect(combatRoom.state).toBe('locked');
    expect(sim.spawnPortals.length).toBeGreaterThan(0);

    // Wait for portals to materialize, then clear room enemies
    for (let i = 0; i < 60; i++) sim.step(1 / 60, idleInput(combatRoom.cx, combatRoom.cy));
    expect(sim.enemies.length).toBeGreaterThan(0);
    for (const e of [...sim.enemies]) {
      sim.damageEnemy(e, 999999, { sourceId: 'test', tags: new Set(['primary']), procCoeff: 0, chainDepth: 0 });
    }
    sim.step(1 / 60, idleInput(combatRoom.cx, combatRoom.cy));
    expect(combatRoom.state).toBe('cleared');

    // 3. Treasure room chest opens & triggers high-tier draft
    const chest = sim.chests[0];
    expect(chest).toBeDefined();
    sim.player.x = chest.x;
    sim.player.y = chest.y;
    sim.step(1 / 60, idleInput(chest.x, chest.y));
    expect(chest.opened).toBe(true);
    expect(sim.state).toBe('draft');
    sim.selectDraftCard(0);
    expect(sim.state).toBe('playing');

    // 4. Shrine interaction works cleanly (blood sacrifice grants draft!)
    expect(sim.shrine).not.toBeNull();
    sim.player.x = sim.shrine!.x;
    sim.player.y = sim.shrine!.y;
    sim.step(1 / 60, { ...idleInput(sim.shrine!.x, sim.shrine!.y), interactPressed: true });
    expect(sim.state).toBe('shrine');
    sim.chooseShrineOption('shrine_sacrifice');
    expect(sim.state).toBe('draft');
    sim.selectDraftCard(0);
    expect(sim.state).toBe('playing');

    // 5. Enter Boss Room -> kill Boss -> Portal activates -> descend to Floor 2!
    const bossRoom = sim.floor.rooms[sim.floor.bossRoomId];
    sim.player.x = bossRoom.cx;
    sim.player.y = bossRoom.cy;
    sim.step(1 / 60, idleInput(bossRoom.cx, bossRoom.cy));
    expect(bossRoom.state).toBe('locked');
    for (let i = 0; i < 80; i++) sim.step(1 / 60, idleInput(bossRoom.cx, bossRoom.cy));
    expect(sim.enemies.some((e) => e.isBoss)).toBe(true);

    // Wipe boss room enemies
    for (const e of [...sim.enemies]) {
      sim.damageEnemy(e, 999999, { sourceId: 'test', tags: new Set(['primary']), procCoeff: 0, chainDepth: 0 });
    }
    sim.step(1 / 60, idleInput(bossRoom.cx, bossRoom.cy));
    expect(bossRoom.state).toBe('cleared');
    expect(sim.portal?.active).toBe(true);

    // Step on portal & press interact -> Floor 2 (void_tomb)!
    sim.player.x = sim.portal!.x;
    sim.player.y = sim.portal!.y;
    sim.step(1 / 60, { ...idleInput(sim.portal!.x, sim.portal!.y), interactPressed: true });
    expect(sim.floorIndex).toBe(2);
    expect(sim.floor.biome).toBe('void_tomb');
    expect(CARDS.length).toBe(18);
  });
});
