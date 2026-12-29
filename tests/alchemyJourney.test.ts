import { describe, it, expect } from 'vitest';
import { LAB_FLOORS } from '../src/content/dungeon/ch2Floors';
import { ENEMIES } from '../src/content/enemies';
import { MAIN_QUESTS } from '../src/content/quests/quests';
import { ALL_EQUIP_SLOTS, getItemTemplate } from '../src/content/items/items';
import { BASE_GEAR, buyBaseGear, advanceItemAtBaron, getAdvanceRequirement } from '../src/content/shop/gearShop';
import { isFixedSkillUnlocked } from '../src/content/skills/skills';
import { equippedSwordArt, swordStrike } from '../src/content/weapons/swordArts';
import { createFreshRpgProfile, migrateSaveProfile } from '../src/platform/saveManager';
import { GameSimulation } from '../src/sim/simulation';
import { type InputState, createEffectContext } from '../src/sim/core/types';
import { applyFloorClearUnlocks, buyShopOffer, claimBountyReward, claimMainQuestReward } from '../src/sim/rpg/progression';
import { createGemInstance, createItemInstance } from '../src/sim/rpg/itemFactory';
import { computeCharacterBuild } from '../src/sim/rpg/buildCalculator';
import { enhanceEquipment, getEnhanceCostInfo } from '../src/sim/rpg/blacksmith';
import { generateLibraryFloor, isTileReachable } from '../src/sim/world/dungeonGen';
import { materializeEnemy } from '../src/sim/systems/roomDirector';
import { performFixedSkill, performUltimateSkill, stepActiveSkills } from '../src/sim/systems/skillSystem';
import { stepLab, stepLabEnemy } from '../src/sim/systems/labSystem';
import { performWeaponAttack } from '../src/sim/systems/weaponSystem';
import { createVoxelEntityRig } from '../src/render/voxel/voxelMobFactory';

const idle: InputState = {
  moveX:0,moveY:0,aimWorldX:0,aimWorldY:0,aimDirX:1,aimDirY:0,useAimDir:true,smartAutoAim:false,
  fireHeld:false,autoFire:false,dashPressed:false,skill1Pressed:false,skill2Pressed:false,skill3Pressed:false,
  ultPressed:false,potionPressed:false,interactPressed:false,
};
const hit = createEffectContext('test', ['primary']);
function lab(start = 1) {
  const p = createFreshRpgProfile('sword',true);
  applyFloorClearUnlocks(p,8);
  applyFloorClearUnlocks(p,start === 1 ? 0 : start,2);
  const s = new GameSimulation(p);
  s.startChapter(2,start,42);
  s.build.stats.critChance = 0;
  return s;
}
function enemy(s: GameSimulation,id: string,dx=60,dy=0,summoned=false) {
  materializeEnemy(s,0,id,s.player.x+dx,s.player.y+dy,false,summoned);
  return s.enemies.at(-1)!;
}
function kill(s: GameSimulation,e: ReturnType<typeof enemy>) {
  s.damageEnemy(e,100000,hit,false,0,0);
}

describe('Two-chapter release', () => {
  it('does not smuggle later chapters, legacy saves or sword forms into the new game', () => {
    const p = createFreshRpgProfile('sword',true);
    const s = new GameSimulation(p);
    expect(Object.keys(p.equipped)).toEqual(['weapon']);
    expect(s.build.stats.maxHp).toBe(110);
    for(let n=2;n<=8;n++) expect(s.startChapter(n,8)).toBe(false);
    expect(migrateSaveProfile({...p,version:6,credits:888}).starterWeaponChosen).toBe(false);
    expect(migrateSaveProfile({...p,swordArt:'spin',clearedChapters:{ch4:true}}).swordArt).toBe('flame');
    applyFloorClearUnlocks(p,8);
    expect(isFixedSkillUnlocked(p,'gravity_trap')).toBe(false);
    expect(s.startChapter(2,8,123)).toBe(true);
    expect(s.floor!.floorIndex).toBe(1);
    expect(s.drainEvents().some(e=>e.type==='notice' && e.text.includes('已解锁引力陷阱'))).toBe(true);
    expect(migrateSaveProfile(p).enteredCh2).toBe(true);
    expect(s.startChapter(3)).toBe(false);
  });

  it('verifies reachable terrain, chapter population and rig animation for every spawn', () => {
    expect(LAB_FLOORS).toHaveLength(8);
    for(const def of LAB_FLOORS) {
      const f=generateLibraryFloor(def.floor,97,2), {spawnTile:q,stairsTile,extractTile}=def;
      expect(f.biome).toBe('alchemy_lab');
      const units=def.segments.flatMap(a=>a.spawns);
      expect(units).toHaveLength([12,16,20,1,18,22,26,1][def.floor-1]);
      for (const tile of [stairsTile,extractTile,...units]) if(tile) {
        expect(isTileReachable(f.grid,q.tx,q.ty,tile.tx,tile.ty),def.name+':'+tile.tx+','+tile.ty).toBe(true);
      }
      for (const {x,y,kind} of def.props) {
        if (kind !== 'platform') expect(f.grid.isSolidTile(x,y)).toBe(true);
      }
      for (const key of new Set(units.map(e=>e.defId))) {
        const rig=createVoxelEntityRig(key);
        rig.update(1/60,1.4,{action:'fuse',phase:3,moving:true,timer:0.5});
        expect(rig.root.children.length).toBeGreaterThan(0);
        expect(ENEMIES[key].isBoss ?? false).toBe(def.floor===4 || def.floor===8);
      }
    }
  });

  it('clears all 8 lab floors through real triggers and exits and keeps independent boss checkpoints', () => {
    const s=lab(), p=s.profile;
    for (let n=1;n<=8;n++) {
      expect(s.floor!.floorIndex).toBe(n);
      const f=s.floor!;
      for (const seg of f.segments) {
        // Settle combat immediately to isolate spawning, split offspring and chapter transitions.
        const at = f.floorDef.floorRects.find(r => r.x0 <= seg.triggerX/40 && seg.triggerX/40 <= r.x1)!;
        const tiles = Array.from({length:at.y1-at.y0+1},(_,i)=>at.y0+i);
        const safeY = tiles.find(y => !f.grid.isSolidTile(seg.triggerX/40,y));
        s.player.x=seg.triggerX+20; s.player.y=(safeY!+0.5)*40;
        for(let tick=0;tick<130;tick++) {
          s.step(1/60,idle);
          for (const mob of s.enemies) if(mob.hp>0) kill(s,mob);
          if(s.libraryRun!.floorCleared || (tick>55 && s.libraryRun!.segmentsTriggered < f.segments.length && !s.enemies.length && !s.spawnPortals.length)) break;
        }
        expect(s.state, f.floorDef.name + ' ' + s.runLoot?.fatalHit?.source).toBe('dungeon_playing');
      }
      expect(s.libraryRun!.floorCleared,f.floorDef.name).toBe(true);
      expect(s.canSafeExtract()).toBe(n===4||n===8);
      expect(p.ch2MaxClearedFloor).toBe(n);
      expect(p.ch1MaxClearedFloor).toBe(8);
      s.player.x=f.stairsX; s.player.y=f.stairsY;
      expect(s.interactDungeonExit()).toBe(true);
    }
    expect(s.state).toBe('dungeon_victory');
    expect(p.ch2UnlockedStartFloors).toEqual([1,4,8]);
    expect(p.clearedChapters.ch2).toBe(true);
    expect(p.materials.mat_alchemy).toBeGreaterThan(11);
    expect(p.materials.mat_enhance).toBe(0);
    expect(p.materials.shard_weapon_t2).toBeGreaterThan(0);
    expect(p.materials.blueprint_armor_t2).toBeGreaterThanOrEqual(4);
    expect(p.gems.every(g=>g.tier<=2)).toBe(true);
    expect(p.bountyKills).toBe(0);
    const coins=p.credits;
    expect(claimBountyReward(p,2).ok).toBe(true);
    expect(p.credits-coins).toBe(120);
    expect(migrateSaveProfile(p).ch2UnlockedStartFloors).toEqual([1,4,8]);
  });

  it('makes direct, first and repeated F4/F8 rewards identical for identical RNG, with zero summon loot', () => {
    for(const ch of [1,2]) for(const floor of [4,8]) {
      const boss=ch===1 ? (floor===4?'mini_boss_catalog':'boss_grimoire') : (floor===4?'lab_supervisor':'boss_reactor');
      const rolls = [false,true].map(repeat => {
        const p=createFreshRpgProfile('gun',true);
        if(ch===2) applyFloorClearUnlocks(p,8);
        if(repeat) {applyFloorClearUnlocks(p,floor,ch); p.stats.bossKills=5; p.stats.miniBossKills=5;}
        const s=new GameSimulation(p);
        s.startChapter(ch,repeat ? floor : 1,415);
        kill(s,enemy(s,ch===1?'paper_imp':'acid_slime',0,0,true));
        expect(s.pickups).toHaveLength(0);
        kill(s,enemy(s,boss));
        const drops=s.pickups.map(pk=>[pk.kind,pk.value,pk.materialId,pk.gemTier]);
        expect(s.pickups.filter(pk=>pk.kind==='material')).toHaveLength(4);
        expect(s.pickups.find(pk=>pk.kind==='credits')?.value).toBe((floor===4?90:150)*ch);
        expect(s.pickups.find(pk=>pk.materialId===(ch===2?'mat_alchemy':'mat_enhance'))?.value).toBe(floor===4?5:6);
        expect(s.pickups.every(pk=>!pk.gemTier || pk.gemTier===ch)).toBe(true);
        return drops;
      });
      expect(rolls[0]).toEqual(rolls[1]);
    }
  });

  it('makes red, green and blue gems free to inherit and charges the exact cost for all six T2 progressions', () => {
    const s=lab(), p=s.profile;
    p.credits=6600;
    p.materials.mat_alchemy=180;
    const gem=createGemInstance('red',4);
    for(const c of ['weapon','armor','accessory']) {
      const count=c==='armor'?4:1;
      p.materials['shard_'+c+'_t2']=count*12;
      p.materials['blueprint_'+c+'_t2']=count*6;
    }
    for(const slot of ALL_EQUIP_SLOTS) p.equipped[slot]=createItemInstance(slot==='weapon'?'wpn_sword_t2':slot==='accessory'?'acc_t2':slot+'_t2');
    p.equipped.weapon!.sockets[0]=gem;
    expect(computeCharacterBuild(p).stats.maxHp).toBe(312);
    expect(computeCharacterBuild(p).stats.armor).toBe(42);
    for(const slot of ALL_EQUIP_SLOTS) {
      const item=p.equipped[slot]!;
      for(let n=1;n<=20;n++) {
        const cost=getEnhanceCostInfo(p,item);
        expect(cost.shardCost).toBe(n===11||n===16?6:0);
        expect(cost.creditsCost).toBe(n<=10?20:50);
        expect(enhanceEquipment(p,item.uid).ok).toBe(true);
      }
      expect(getAdvanceRequirement(item)).toMatchObject({creditsCost:400,blueprintCost:6});
      const result=advanceItemAtBaron(p,item.uid);
      expect(result.ok).toBe(true);
      expect(result.newItem?.tier).toBe(3);
      expect(enhanceEquipment(p,result.newItem!.uid).ok).toBe(false);
      expect(advanceItemAtBaron(p,result.newItem!.uid).ok).toBe(false);
    }
    expect(p.credits).toBe(0);
    expect(Object.values(p.materials).every(n=>n===0)).toBe(true);
    expect(p.equipped.weapon!.sockets[0]).toEqual(gem);
    expect(getItemTemplate(p.equipped.weapon!.templateId).baseStats[0].value).toBe(97);
    p.swordArt='dual';
    expect(equippedSwordArt(migrateSaveProfile(p))).toBe('dual');
    expect(p.completedQuests).toHaveLength(0);
    p.activeMainQuestId=MAIN_QUESTS[4].id;
    p.ch2MaxClearedFloor=8;
    for(let i=0;i<4;i++) expect(claimMainQuestReward(p).ok).toBe(true);
    expect(p.credits).toBe(1160);
    expect(p.potions).toBe(2);
  });

  it('uses the approved eight third-tier bases and leaves the third art locked', () => {
    const bases = {
      wpn_sword:[97,0.15], wpn_gun:[40,0.15], wpn_staff:[172,0.15],
      head:[0.26,101], body:[220,22], legs:[44,123], feet:[0.26,26], acc:[0.53,0.22],
    };
    for (const [name,stats] of Object.entries(bases)) {
      const t=getItemTemplate(name+'_t3');
      expect(t.baseStats.map(a=>a.value)).toEqual(stats);
      expect(t.nextTemplateId).toBeUndefined();
    }
    const p=lab().profile;
    p.equipped.weapon=createItemInstance('wpn_sword_t3');
    const imported=migrateSaveProfile({...p,swordArt:'spin'});
    expect(imported.equipped.weapon?.tier).toBe(3);
    expect(equippedSwordArt(imported)).toBe('flame');
  });

  it('charges one potion at a time, keeps the chapter price on returning and never refunds on death', () => {
    const p=createFreshRpgProfile('sword',true);
    p.credits=200;
    expect(buyShopOffer(p,'shop_potion_pack').ok).toBe(false);
    expect(buyShopOffer(p,'shop_potion').ok).toBe(true);
    applyFloorClearUnlocks(p,8);
    expect(buyShopOffer(p,'shop_potion').ok).toBe(true);
    expect(buyShopOffer(p,'shop_potion').ok).toBe(true);
    expect(p.credits).toBe(0);
    p.credits=80;
    expect(buyShopOffer(p,'shop_potion').ok).toBe(false);
    expect(p.credits).toBe(80);
    const s=new GameSimulation(p);
    s.startOldLibraryRun(1,4);
    s.player.hp=30;
    expect(s.tryUsePotion()).toBe(true);
    expect(s.player.hp).toBe(63);
    expect(s.player.potionCd).toBe(30);
    expect(s.tryUsePotion()).toBe(false);
    s.player.invulnTimer=0;
    s.damagePlayer(999);
    expect(p.potions).toBe(4);
    expect(p.ch1MaxClearedFloor).toBe(8);
  });

  it('resolves the exact sword arcs, scaled ignite and alternating dual-blade intervals', () => {
    const s=lab();
    s.profile.equipped.weapon=createItemInstance('wpn_sword_t2');
    s.syncBuildFromProfile(false); s.build.stats.critChance=0;
    const front=enemy(s,'alchemy_golem',76), behind=enemy(s,'acid_slime',-31);
    performWeaponAttack(s);
    expect(front.hp).toBe(660-44);
    expect(behind.hp).toBe(130);
    expect(front.statuses.get('burn')?.power).toBe(11);
    performWeaponAttack(s);
    expect(front.statuses.get('burn')?.stacks).toBe(1);
    s.profile.swordArt='dual';
    const flank=enemy(s,'acid_slime',40,55), straight=enemy(s,'acid_slime',72);
    performWeaponAttack(s);
    expect(straight.hp).toBe(130-Math.round(44*0.7));
    expect(straight.statuses.has('burn')).toBe(false);
    expect(flank.hp).toBe(130);
    expect(s.player.attackCd).toBeCloseTo(1/(1.8*1.07*1.6));
    expect(swordStrike('spin',1,1.8).seconds).toBeCloseTo(0.4);
    expect(swordStrike('heavy',3,1.8)).toMatchObject({slam:true,metres:3,ratio:1.8});
  });

  it('applies 176 shock, 44/s trap and 660 judgment, interrupts the drink and fixes the reactor to its base', () => {
    const s=lab();
    const supervisor=enemy(s,'lab_supervisor');
    supervisor.hp=1900;
    stepLabEnemy(s,supervisor,1/60);
    expect(supervisor.aiState).toBe('drink');
    expect(performFixedSkill(s,0)).toBe(true);
    expect(supervisor.hp).toBe(1724);
    expect(supervisor.aiState).toBe('idle');
    const core=enemy(s,'boss_reactor',175);
    const start=core.x;
    expect(performFixedSkill(s,1)).toBe(true);
    for(let i=0;i<181;i++) stepActiveSkills(s,1/60);
    expect(core.x).toBe(start);
    expect(core.hp).toBe(5500-132);
    expect(performUltimateSkill(s)).toBe(true);
    expect(core.hp).toBe(5500-132-660);
    core.hp=2000;
    stepLabEnemy(s,core,1/60);
    expect(core.phase).toBe(3);
    s.damageEnemy(core,100,hit,false,0,0);
    expect(core.hp).toBe(1870);
  });

  it('chains live fuses, leaves acid for early kills, and never turns a buff into stacking healing', () => {
    const s=lab();
    const early=enemy(s,'volatile_flask',320);
    kill(s,early);
    expect(s.floor!.lab!.areas.some(a=>a.kind==='acid'&&a.x===early.x)).toBe(true);
    const a=enemy(s,'volatile_flask',60), b=enemy(s,'volatile_flask',120), target=enemy(s,'alchemy_golem',170);
    s.player.invulnTimer=3;
    stepLabEnemy(s,a,0.1);
    expect(a.aiState).toBe('fuse');
    stepLabEnemy(s,a,1.01);
    expect(b.aiState).toBe('fuse');
    stepLabEnemy(s,b,0.19);
    expect(target.hp).toBe(440);
    const buffer=enemy(s,'lab_buffer',180);
    buffer.aiTimer=0;
    stepLabEnemy(s,buffer,0.01);
    stepLab(s,1);
    expect(target.lab!.buff).toBe(6);
    target.aiSubTimer=1;
    stepLabEnemy(s,target,0.5);
    expect(target.hp).toBeCloseTo(446.6);
    expect(s.pickups.every(pk=>['credits','xp','material','gem'].includes(pk.kind))).toBe(true);
  });

  it('keeps boss progress before the last summon dies and never duplicates a checkpoint', () => {
    const s=lab(4);
    s.profile.ch2MaxClearedFloor=3;
    s.profile.ch2UnlockedStartFloors=[1];
    enemy(s,'acid_slime',130,0,true);
    kill(s,enemy(s,'lab_supervisor'));
    expect(s.canSafeExtract()).toBe(false);
    expect(s.profile.ch2UnlockedStartFloors).toEqual([1,4]);
    expect(s.runLoot?.newlyUnlockedStartFloors).toEqual([4]);
    expect(applyFloorClearUnlocks(s.profile,4,2)).toEqual([]);
  });

  it('slows movement without stretching fuse time or leaving a dead golem casting', () => {
    const s=lab(), flask=enemy(s,'volatile_flask',55);
    s.player.invulnTimer=3;
    stepLabEnemy(s,flask,0.1,0.6);
    stepLabEnemy(s,flask,1,0.6);
    expect(flask.hp).toBe(0);
    const golem=enemy(s,'alchemy_golem',140);
    golem.aiTimer=golem.aiSubTimer=0;
    stepLabEnemy(s,golem,0.1);
    expect(s.floor!.lab!.areas.some(a=>a.owner===golem.id)).toBe(true);
    kill(s,golem);
    expect(s.floor!.lab!.areas.some(a=>a.owner===golem.id)).toBe(false);
  });

  it('keeps every single-stat max-level build below the 10 percent CP ceiling', () => {
    for (const type of ['sword','gun','staff'] as const) for (const full of [false,true]) {
      const p=createFreshRpgProfile(type,true);
      if (full) {
        p.credits=600;
        for (const [id] of BASE_GEAR) buyBaseGear(p,id);
      }
      const initial=computeCharacterBuild(p).combatPower;
      p.level=60;
      for (const key of ['log','foc','vit','ins'] as const) {
        p.allocated[key]=236;
        const after=computeCharacterBuild(p).combatPower;
        expect((after-initial)/after).toBeLessThan(0.1);
        p.allocated[key]=0;
      }
    }
  });
});
