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

describe('Headless Dual-Scene ARPG & Astral Trial Spire Simulation', () => {
  it('runs Town Plaza, Astral Spire Layer 1->2 choice + blessing boost, and 30% Light-Hardcore Defeat cleanly', () => {
    const rng = new SeededRNG(2026);
    const profile = createFreshRpgProfile(2026);
    profile.unlockedPets.push('pet_cat');
    profile.activePetId = 'pet_cat';
    const sim = new GameSimulation(profile, 2026);

    // 1. Town Plaza verification (6 NPCs including Upper-Right Armorer Baron + South Act II Gate)
    sim.enterTown();
    expect(sim.sceneMode).toBe('town');
    expect(sim.town?.npcs.length).toBe(6);
    expect(sim.town?.npcs.some((n) => n.id === 'armorer')).toBe(true);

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
    sim.step(1 / 60, inp);
    expect(interactCount).toBe(1);

    // 2. Equip Legendary Weapon + All 5 Mechanism Runes -> Stress Test inside Chapter 1 Astral Trial Spire!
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
    expect(sim.spire?.currentLayer).toBe(1);
    expect(sim.spire?.maxLayers).toBe(5);
    expect(sim.canSafeExtract()).toBe(false);

    // Fight continuously until Layer 1 clears and spawns the interactive Spire Portal!
    const fightInput = emptyInput();
    fightInput.fireHeld = true;
    fightInput.autoFire = true;
    let ticks = 0;
    while (!sim.spire?.spirePortal?.active && ticks < 1500) {
      ticks++;
      fightInput.dashPressed = ticks % 120 === 60;
      sim.step(1 / 60, fightInput);
      expect(Number.isFinite(sim.player.hp)).toBe(true);
      expect(Number.isFinite(sim.player.x)).toBe(true);
    }

    // Layer 1 clears -> spawns portal in center WITHOUT forcing modal open until player interacts!
    expect(sim.state).toBe('dungeon_playing');
    expect(sim.spire!.spirePortal?.active).toBe(true);
    expect(sim.spire!.spirePortal?.kind).toBe('ascend');
    expect(sim.canSafeExtract()).toBe(true);
    // Dungeons no longer drop equipment!
    expect(sim.runLoot!.itemsCollected.length).toBe(0);

    // Move hero to the Spire Portal and press E -> opens between-layers gambler's choice screen!
    sim.player.x = sim.spire!.spirePortal!.x;
    sim.player.y = sim.spire!.spirePortal!.y;
    const portalInp = emptyInput();
    portalInp.interactPressed = true;
    sim.step(1 / 60, portalInp);
    expect(sim.state).toBe('spire_choice');
    expect(sim.spire!.pendingChoices.length).toBe(3);

    // Closing modal returns cleanly to arena while keeping portal active
    sim.closeSpireChoice();
    expect(sim.state).toBe('dungeon_playing');
    expect(sim.spire!.spirePortal?.active).toBe(true);
    sim.setInteractCooldown(0);
    expect(sim.interactSpirePortal()).toBe(true);
    expect(sim.state).toBe('spire_choice');

    // Pick a Layer 2 contract -> Run Blessing applies, lootMult rises, combat resumes on Layer 2!
    const multBefore = sim.spire!.lootMult;
    const picked = sim.spire!.pendingChoices[1];
    expect(sim.selectSpireChoice(picked.id)).toBe(true);
    expect(sim.state).toBe('dungeon_playing');
    expect(sim.spire!.currentLayer).toBe(2);
    expect(sim.spire!.lootMult).toBeGreaterThan(multBefore);
    expect(sim.spire!.activeBlessings.length).toBe(1);

    // 3. Test 30% Light-Hardcore Defeat rule on unextracted credits & materials
    const creditsBefore = profile.credits;
    sim.runLoot!.creditsCollected = 100;
    sim.runLoot!.materialsCollected = { mat_paper: 10, core_ch1: 1 };
    const foundEquip = createItemInstance('body_t2', 'epic', rng);
    profile.inventory.push(foundEquip);
    sim.runLoot!.itemsCollected.push(foundEquip);

    sim.player.invulnTimer = 0;
    sim.player.shield = 0;
    sim.player.hp = 1;
    (sim as unknown as { damagePlayer: (d: number) => void }).damagePlayer(9999);

    expect(sim.state).toBe('dungeon_defeat');
    expect(sim.runLoot!.lostCredits).toBe(30);
    expect(profile.credits).toBe(creditsBefore + 70);
    expect(profile.materials.mat_paper).toBe(7);
    expect(profile.materials.core_ch1).toBe(1);
    expect(profile.inventory.some((i) => i.uid === foundEquip.uid)).toBe(true);

    // Regression check: defeat + returning to Town must clear hurtFlash, invulnTimer, and temporary Spire state
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
    sim.enterTown();
    expect(sim.spire).toBeNull();
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
    sim.step(1 / 60, emptyInput());
    expect(sim.player.hurtFlash).toBe(0);
    expect(sim.player.invulnTimer).toBe(0);
  });
});
