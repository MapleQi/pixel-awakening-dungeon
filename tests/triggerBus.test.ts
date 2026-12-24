import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/content/cards';
import { InputState } from '../src/sim/core/types';
import { GameSimulation } from '../src/sim/simulation';

describe('TriggerBus & All-Cards Chaos Stress Test', () => {
  it('equips ALL 18 cards + ALL 4 awakenings simultaneously without infinite loops or NaN', () => {
    const sim = new GameSimulation();
    sim.startRun(424242);
    sim.selectDraftCard(0);

    // Equip EVERY single card in the game at once!
    for (const card of CARDS) {
      sim.grantCard(card);
    }

    expect(sim.player.awakenings.size).toBe(4);
    expect(sim.getEffectiveOrbCount()).toBeGreaterThanOrEqual(6);

    // Walk into first combat room to trigger battle
    const combatRoom = sim.floor.rooms.find((r) => r.type === 'combat')!;
    sim.player.x = combatRoom.cx;
    sim.player.y = combatRoom.cy;

    const input: InputState = {
      moveX: 0.4,
      moveY: 0.2,
      aimWorldX: combatRoom.cx + 120,
      aimWorldY: combatRoom.cy + 40,
      fireHeld: true,
      autoFire: true,
      dashPressed: false,
      interactPressed: false,
    };

    const t0 = performance.now();
    for (let tick = 0; tick < 360; tick++) {
      input.dashPressed = tick % 40 === 0;
      if (sim.state === 'draft') sim.selectDraftCard(0);
      sim.step(1 / 60, input);
      sim.drainEvents();

      // Trigger player damage periodically to stress Thorn Nova + Titan Counter + Blood Shield Loop!
      if (tick % 60 === 30 && sim.state === 'playing') {
        sim.player.invulnTimer = 0;
        sim.damagePlayer(15);
      }

      expect(Number.isFinite(sim.player.hp)).toBe(true);
      expect(Number.isFinite(sim.player.shield)).toBe(true);
      expect(Number.isFinite(sim.player.x)).toBe(true);
      expect(Number.isFinite(sim.player.y)).toBe(true);
      expect(sim.bus.getEventCountThisTick()).toBeLessThanOrEqual(320);
    }
    const elapsedMs = performance.now() - t0;
    // 6 seconds of max-chaos 18-card gameplay should simulate in well under 250ms headless!
    expect(elapsedMs).toBeLessThan(500);
  });
});
