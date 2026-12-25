import { describe, expect, it } from 'vitest';
import { createFreshRpgProfile } from '../src/platform/saveManager';
import { SeededRNG } from '../src/sim/core/rng';
import { InputState } from '../src/sim/core/types';
import { createItemInstance, createRuneInstance } from '../src/sim/rpg/itemFactory';
import { GameSimulation } from '../src/sim/simulation';

function emptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 600,
    aimWorldY: 400,
    aimDirX: 1,
    aimDirY: 0,
    useAimDir: false,
    smartAutoAim: true,
    fireHeld: false,
    autoFire: false,
    dashPressed: false,
    interactPressed: false,
    potionPressed: false,
  };
}

describe('Headless Dual-Scene ARPG Simulation', () => {
  it('runs Academy Town Plaza, detects NPCs, and settles Dungeon Extract & 30% Light-Hardcore Defeat cleanly', () => {
    const rng = new SeededRNG(2026);
    const profile = createFreshRpgProfile(2026);
    profile.unlockedPets.push('pet_cat');
    profile.activePetId = 'pet_cat';
    const sim = new GameSimulation(profile, 2026);

    // 1. Town Plaza verification
    sim.enterTown();
    expect(sim.sceneMode).toBe('town');
    expect(sim.town?.npcs.length).toBe(5);

    // Move player next to Mentor and interact
    const mentor = sim.town!.npcs.find((n) => n.id === 'mentor')!;
    sim.player.x = (mentor.tileX + 0.5) * 40;
    sim.player.y = (mentor.tileY + 0.5) * 40;
    let interactCount = 0;
    let interacted = '';
    sim.onTownNpcInteract = (id) => {
      interactCount += 1;
      interacted = id;
    };
    const inp = emptyInput();
    inp.interactPressed = true;
    sim.step(1 / 60, inp);
    expect(interacted).toBe('mentor');
    expect(interactCount).toBe(1);
    // Regression check: immediate subsequent ticks with stale interactPressed must NOT re-trigger modal!
    sim.step(1 / 60, inp);
    expect(interactCount).toBe(1);

    // 2. Equip Legendary Weapon + All 6 Mechanism Runes -> Chaos Stress Test inside Ch.1 Dungeon!
    profile.level = 15;
    const legWpn = createItemInstance('wpn_pen_t4', 'legendary', rng);
    legWpn.sockets[0] = createRuneInstance('mech_multishot');
    legWpn.sockets[1] = createRuneInstance('mech_chain_lightning');
    legWpn.sockets[2] = createRuneInstance('mech_soul_orbs');
    profile.equipped.weapon = legWpn;
    const legAcc = createItemInstance('acc_t3', 'legendary', rng);
    legAcc.sockets[0] = createRuneInstance('mech_explosive_burst');
    legAcc.sockets[1] = createRuneInstance('mech_overclock');
    profile.equipped.accessory = legAcc;

    sim.startDungeon(1, 'normal', 9999);
    expect(sim.sceneMode).toBe('dungeon');
    expect(sim.canSafeExtract()).toBe(true);

    // Teleport into a combat room to trigger lock & fight with all mechanics firing
    const combatRoom = sim.floor!.rooms.find((r) => r.type === 'combat')!;
    sim.player.x = combatRoom.cx;
    sim.player.y = combatRoom.cy;

    const fightInput = emptyInput();
    fightInput.fireHeld = true;
    fightInput.autoFire = true;
    for (let tick = 0; tick < 240; tick++) {
      fightInput.dashPressed = tick % 90 === 45;
      sim.step(1 / 60, fightInput);
      expect(Number.isFinite(sim.player.hp)).toBe(true);
      expect(Number.isFinite(sim.player.x)).toBe(true);
    }

    // 3. Test 30% Light-Hardcore Defeat rule on unextracted credits & materials
    const creditsBefore = profile.credits;
    sim.runLoot!.creditsCollected = 100;
    sim.runLoot!.materialsCollected = { mat_paper: 10, core_ch1: 1 };
    const foundEquip = createItemInstance('body_t2', 'epic', rng);
    profile.inventory.push(foundEquip);
    sim.runLoot!.itemsCollected.push(foundEquip);

    // Simulate lethal hit -> emergency teleport back to Academy
    sim.player.invulnTimer = 0;
    sim.player.shield = 0;
    sim.player.hp = 1;
    // Trigger defeat via direct enemy collision simulation or internal HP drop check
    (sim as unknown as { damagePlayer: (d: number) => void }).damagePlayer(9999);

    expect(sim.state).toBe('dungeon_defeat');
    expect(sim.runLoot!.lostCredits).toBe(30);
    expect(profile.credits).toBe(creditsBefore + 70);
    // Common material loses 30% (3 of 10), Boss Core preserved 100%, Equipment preserved 100%!
    expect(profile.materials.mat_paper).toBe(7);
    expect(profile.materials.core_ch1).toBe(1);
    expect(profile.inventory.some((i) => i.uid === foundEquip.uid)).toBe(true);

    // Regression check: returning to Town after dungeon defeat must clear hurtFlash & invulnTimer so hero never flickers white
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
    sim.enterTown();
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
    sim.step(1 / 60, emptyInput());
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
  });
});
