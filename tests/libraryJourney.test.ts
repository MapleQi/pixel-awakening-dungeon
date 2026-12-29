import { describe, expect, it } from 'vitest';
import { advanceItemAtBaron } from '../src/content/shop/gearShop';
import { ENHANCE_TABLE, ADVANCE_CREDITS_COST } from '../src/content/crafting/crafting';
import { ALL_EQUIP_SLOTS, getItemTemplate } from '../src/content/items/items';
import { CH1_FLOORS } from '../src/content/dungeon/ch1Floors';
import { ENEMIES } from '../src/content/enemies';
import { MAIN_QUESTS } from '../src/content/quests/quests';
import { PETS } from '../src/content/pets';
import { TITLES } from '../src/content/titles';
import { createFreshRpgProfile, migrateSaveProfile } from '../src/platform/saveManager';
import { GameSimulation } from '../src/sim/simulation';
import { createEffectContext, type InputState } from '../src/sim/core/types';
import { selectStarterWeapon, claimBountyReward, claimMainQuestReward } from '../src/sim/rpg/progression';
import { computeCharacterBuild } from '../src/sim/rpg/buildCalculator';
import { enhanceEquipment, mergeThreeGems, socketGemIntoItem } from '../src/sim/rpg/blacksmith';
import { materializeEnemy } from '../src/sim/systems/roomDirector';
import { spawnGemPickup, spawnMaterialPickup } from '../src/sim/systems/lootSystem';
import { inkGapDirection, INK_GAP_HALF_ANGLE, stepEnemyBrain } from '../src/sim/ai/brains';

const idle: InputState = {
  moveX: 0, moveY: 0, aimWorldX: 700, aimWorldY: 300, aimDirX: 1, aimDirY: 0,
  useAimDir: true, smartAutoAim: false, fireHeld: false, autoFire: false, dashPressed: false,
  skill1Pressed: false, skill2Pressed: false, skill3Pressed: false, ultPressed: false,
  interactPressed: false, potionPressed: false,
};
const dt = 1 / 60;

// Isolate the progression rules. Advance real portals and exits, resolve fights
// immediately, and never grant the test profile any currency, materials or gems.
function clearFloor(sim: GameSimulation) {
  const run = sim.libraryRun!;
  for (const seg of sim.floor!.segments) {
    sim.player.x = seg.triggerX + 1;
    for (let i = 0; i < 55; i++) sim.step(dt, idle);
    expect(seg.triggered).toBe(true);
    for (const enemy of sim.enemies) {
      sim.damageEnemy(enemy, enemy.maxHp, createEffectContext('test', ['primary']), false, 0, 0);
    }
    sim.step(dt, idle);
  }
  sim.step(dt, idle);
  expect(run.floorCleared).toBe(true);
  sim.drainEvents();
}

function leave(sim: GameSimulation, extract: boolean) {
  const run = sim.libraryRun!;
  const point = extract ? run.extractPos! : run.stairsPos;
  sim.player.x = point.x;
  sim.player.y = point.y;
  expect(sim.getNearbyDungeonInteractLabel()).toBeTruthy();
  sim.step(dt, { ...idle, interactPressed: true });
}

describe('Old Library progression, drops and battle feedback', () => {
  it('finishes a new save through F8, then pays for all six advancements with real drops', () => {
    const p = createFreshRpgProfile();
    selectStarterWeapon(p, 'staff');
    const sim = new GameSimulation(p);
    sim.startOldLibraryRun(8, 29);
    expect(sim.libraryRun!.currentFloor).toBe(1);
    sim.advanceToNextLibraryFloor();
    expect(sim.libraryRun!.currentFloor).toBe(1);
    for (let floor = 1; floor <= 8; floor++) {
      expect(sim.libraryRun!.currentFloor).toBe(floor);
      clearFloor(sim);
      expect(sim.canSafeExtract()).toBe([4,8].includes(floor));
      if (floor === 4 || floor === 8) {
        expect(migrateSaveProfile(p).ch1UnlockedStartFloors).toContain(floor);
        expect(p.credits).toBe(0);
      }
      leave(sim, false);
    }
    expect(sim.state).toBe('dungeon_victory');
    expect(sim.runLoot!.newlyUnlockedStartFloors).toEqual([4,8]);
    expect(p.clearedChapters.ch1).toBe(true);
    expect(p.stats.miniBossKills).toBe(1);
    expect(p.stats.bossKills).toBe(1);
    expect(p.materials.shard_armor_t1).toBeGreaterThanOrEqual(4);
    expect(p.materials.blueprint_armor_t1).toBeGreaterThanOrEqual(4);
    expect(p.credits).toBe(sim.runLoot!.creditsCollected);
    expect(p.gems.length).toBeGreaterThan(0);
    const credits = p.credits;
    sim.finalizeDungeonRun('victory');
    expect(p.credits).toBe(credits);

    const gem = p.gems[0];
    const weapon = p.equipped.weapon!;
    expect(socketGemIntoItem(p, weapon.uid, 0, gem.uid).ok).toBe(true);
    for (let i = 0; i < 5; i++) expect(enhanceEquipment(p, weapon.uid).ok).toBe(true);
    for (const q of MAIN_QUESTS) expect(claimMainQuestReward(p).quest?.id).toBe(q.id);
    expect(p.completedQuests).toHaveLength(4);
    // Repeat cleared checkpoints as a player would, until the actual loot suffices.
    let attempts = 0;
    const farm = (floor: 4 | 8) => {
      if (++attempts > 40) throw new Error('Progression stalled');
      sim.enterTown();
      sim.startOldLibraryRun(floor, 500 + attempts);
      expect(sim.libraryRun!.currentFloor).toBe(floor);
      clearFloor(sim);
      leave(sim, true);
      expect(sim.state).toBe('dungeon_extracted');
      while (p.bountyKills >= 30) expect(claimBountyReward(p).ok).toBe(true);
    };
    for (const slot of ALL_EQUIP_SLOTS) {
      const current = p.equipped[slot]!;
      while (current.enhanceLevel < 20) {
        if (!enhanceEquipment(p, current.uid).ok) farm(4);
      }
      const before = getItemTemplate(current.templateId);
      while (!advanceItemAtBaron(p, current.uid).ok) farm(8);
      const next = p.equipped[slot]!;
      expect(next.tier).toBe(2);
      expect(next.enhanceLevel).toBe(0);
      expect(enhanceEquipment(p, next.uid).ok).toBe(false);
      for (const stat of before.baseStats) {
        expect(getItemTemplate(next.templateId).baseStats.find(b => b.stat === stat.stat)!.value)
          .toBeGreaterThan(stat.value * 2);
      }
    }
    expect(p.equipped.weapon!.sockets[0]?.uid).toBe(gem.uid);
    expect(p.stats.advancesDone).toBe(6);
    expect(p.stats.enhancementsDone).toBe(120);
  });

  it('accounts for one full clear and the expected repeat visits needed for shards and plans', () => {
    const spend = 6 * (ADVANCE_CREDITS_COST + ENHANCE_TABLE.reduce((n,s) => n + s.creditsCost, 0));
    const materials = 6 * ENHANCE_TABLE.reduce((n,s) => n + s.materialCost, 0);
    expect([spend,materials]).toEqual([3300,180]);
    // Mean armor shard yield = 5.3, plan yield = 4.6. A representative
    // route has 8 catalogue kills and 5 grimoire kills including the first clear.
    const visits = [1,1,1,8,1,1,1,5];
    let credits = MAIN_QUESTS.reduce((n,q) => n+q.rewards.credits,0), mats = 0, kills = 0;
    for (const f of CH1_FLOORS) for (const seg of f.segments) for (const sp of seg.spawns) {
      const e = ENEMIES[sp.defId], count = visits[f.floor-1];
      credits += e.credits * count;
      kills += count;
      mats += (e.enhanceMaterials ?? (e.isElite ? 1 : 0.6)) * count;
    }
    credits += Math.floor(kills / 30)*60;
    expect(credits).toBeGreaterThan(spend);
    expect(credits).toBeLessThan(spend*1.1);
    expect(mats).toBeGreaterThan(materials);
    expect(mats).toBeLessThan(materials*1.1);
  });

  it('settles distant drops on both extraction paths and never grants the same reward twice', () => {
    for (const button of [false,true]) {
      const p = createFreshRpgProfile('gun', true);
      const sim = new GameSimulation(p);
      p.ch1MaxClearedFloor = 4;
      p.ch1UnlockedStartFloors = [1,4];
      sim.startOldLibraryRun(4, 303);
      clearFloor(sim);
      const start = sim.floor!;
      spawnMaterialPickup(sim, start.spawnX, start.spawnY, 'shard_weapon_t1', 7);
      for (let n=0; n<3; n++) spawnGemPickup(sim, start.spawnX, start.spawnY, 'blue', 3);
      if (button) expect(sim.extractFromDungeon()).toBe(true);
      else leave(sim,true);
      expect(sim.state).toBe('dungeon_extracted');
      expect(p.materials.shard_weapon_t1).toBeGreaterThanOrEqual(8);
      expect(sim.pickups).toHaveLength(0);
      expect(sim.extractFromDungeon()).toBe(false);
      const balance = p.credits;
      expect(mergeThreeGems(p,'blue',3).createdGem?.tier).toBe(4);
      expect(p.credits).toBe(balance);
    }
  });

  it('leaves pets and titles cosmetic and excludes summons from loot and bounties', () => {
    const p = createFreshRpgProfile('gun',true);
    const base = computeCharacterBuild(p);
    p.unlockedTitles = TITLES.map(t=>t.id);
    p.unlockedPets = PETS.map(p=>p.id);
    for (const pet of PETS) {
      p.activePetId = pet.id;
      expect(computeCharacterBuild(p).stats).toEqual(base.stats);
    }
    const sim = new GameSimulation(p);
    sim.startOldLibraryRun(1);
    materializeEnemy(sim,0,'paper_imp',sim.player.x+150,sim.player.y,false,true);
    sim.damageEnemy(sim.enemies[0],60,createEffectContext('test',[]),false,0,0);
    expect(sim.pickups).toHaveLength(0);
    expect(p.bountyKills).toBe(0);
    expect(p.stats.totalKills).toBe(0);
  });

  it('tracks the fatal source and stops the frame before any late pickup can be credited', () => {
    const p = createFreshRpgProfile('sword',true);
    const sim = new GameSimulation(p);
    sim.startOldLibraryRun(1);
    sim.player.hp=1;
    sim.player.invulnTimer=0;
    const { x,y } = sim.player;
    sim.spawnEnemyBombZone(x,y,96,dt,50,'书架守卫 · 砸地');
    spawnGemPickup(sim,x,y,'green');
    sim.step(dt,idle);
    expect(sim.state).toBe('dungeon_defeat');
    expect(sim.runLoot!.fatalHit?.source).toBe('书架守卫 · 砸地');
    expect(sim.runLoot!.gemsCollected).toHaveLength(0);
    expect(p.gems).toHaveLength(0);
  });

  it('preserves both advertised gaps on each of the two waves', () => {
    const sim = new GameSimulation(createFreshRpgProfile('sword',true));
    sim.startOldLibraryRun(1);
    materializeEnemy(sim,0,'boss_grimoire',sim.player.x+182,sim.player.y,false);
    const boss = sim.enemies[0];
    boss.phase = 3;
    boss.aiState='ink_wave_windup';
    boss.aiSubTimer=1.05;
    boss.aimAngle=2.91;
    for (const second of [false,true]) {
      sim.enemyProjs.releaseAll();
      for(let i=0;i<70 && sim.enemyProjs.activeList.length===0;i++) stepEnemyBrain(boss,dt,sim);
      const shots = sim.enemyProjs.activeList;
      expect(shots.length).toBeGreaterThan(15);
      const safe = inkGapDirection(boss.aimAngle,second);
      for(const p of shots) {
        const d=Math.atan2(p.vy,p.vx)-safe;
        expect(Math.acos(Math.abs(Math.cos(d)))).toBeGreaterThanOrEqual(INK_GAP_HALF_ANGLE);
      }
    }
  });
});
