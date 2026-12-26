import { ENEMIES } from '../../content/enemies';
import { getAbyssScaling, rollSpireChoices, SPIRE_EVENTS, SPIRE_MAX_LAYERS } from '../../content/spire/spireEvents';
import { AIHost, EnemyEntity, stepEnemyBrain } from '../ai/brains';
import { createEffectContext, InputState } from '../core/types';
import { SpireEventDef, SpireLayerMod, SpireRunState } from '../rpg/types';
import { StatusContainer } from '../stats/statusSystem';
import { sampleSpireSpawnPoint } from '../world/dungeonGen';
import { spawnCreditOrb } from './lootSystem';
import { dist, SimContext } from './simContext';
import { getChronosEnemySpeedFactor } from './skillSystem';

/**
 * Astral Trial Spire Director (Option D — Zero Corridors, Zero Locked Boxes!):
 * Runs high-density 5-layer escalating trials inside a Grand Octagonal Dome:
 *   - Layer 1: Warm-up Swarm
 *   - Layers 2..4: Player-chosen Risk-vs-Reward Events (Swarm, Elite Bounty,
 *     16s Treasure Rush, 18s Overload Survival, Sanctum Pact)
 *   - Layer 5: Chapter Boss Showdown (Standard or High-Risk Overdrive)
 * Between every layer, pickups auto-vacuum and the player decides whether to
 * Push Deeper (for higher Loot Multiplier + Run Blessing) or Safe-Extract 100%!
 */
export function createInitialSpireState(abyssTier = 0): SpireRunState {
  const ev = SPIRE_EVENTS.swarm;
  const abyssInfo = abyssTier > 0 ? getAbyssScaling(abyssTier) : null;
  return {
    currentLayer: 1,
    maxLayers: SPIRE_MAX_LAYERS,
    abyssTier,
    abyssAffixName: abyssInfo?.affix.name,
    eventType: 'swarm',
    eventName: abyssTier > 0 ? `星渊 ${abyssTier} 阶 · 先锋试炼` : '先锋热身战',
    eventTag: abyssInfo ? `无尽星渊 · ${abyssInfo.affix.name}` : '第 1 层 · 开局热手',
    activeMod: null,
    accentColor: abyssTier > 0 ? 0xa855f7 : ev.accentColor,
    lootMult: 1.0,
    bossOverdrive: false,
    timerRemaining: 0,
    timerTotal: 0,
    wavesSpawned: 0,
    wavesTotal: 2,
    waveSpawnCd: 0.9,
    hazardCd: abyssInfo?.affix.meteors ? 2.2 : 0,
    layerCleared: false,
    layerTransitionTimer: -1,
    spirePortal: null,
    layerHistory: [{ layer: 1, eventType: 'swarm', cleared: false }],
    activeBlessings: [],
    pendingChoices: [],
  };
}

export function startSpireLayer(
  ctx: SimContext,
  layer: number,
  eventDef: SpireEventDef,
  bossOverdrive = false,
  mod: SpireLayerMod | null = null
): void {
  const spire = ctx.spire;
  if (!spire || !ctx.floor) return;

  spire.currentLayer = layer;
  spire.eventType = eventDef.type;
  spire.activeMod = mod;
  spire.eventName = bossOverdrive ? `狂暴·${eventDef.name}` : eventDef.name;
  spire.eventTag = mod ? `${eventDef.tag} · ${mod.name}` : bossOverdrive ? '赤金狂暴首领' : eventDef.tag;
  spire.accentColor = bossOverdrive ? 0xe63946 : eventDef.accentColor;
  spire.bossOverdrive = bossOverdrive;
  spire.timerTotal = eventDef.timedSec ?? 0;
  spire.timerRemaining = eventDef.timedSec ?? 0;
  spire.wavesSpawned = 0;
  spire.wavesTotal = eventDef.wavesTotal;
  // Brief 0.95s staging pause so the Black-Hole Warp Curtain opens cleanly before enemies strike!
  spire.waveSpawnCd = 0.95;
  const abyssMeteors = spire.abyssTier > 0 && Boolean(getAbyssScaling(spire.abyssTier).affix.meteors);
  const hasMeteors = Boolean(eventDef.meteorsActive || mod?.meteorsActive || abyssMeteors);
  spire.hazardCd = hasMeteors ? 2.1 : 0;
  spire.layerCleared = false;
  spire.layerTransitionTimer = -1;
  spire.spirePortal = null;
  spire.pendingChoices = [];

  if (!spire.layerHistory.some((h) => h.layer === layer)) {
    spire.layerHistory.push({ layer, eventType: eventDef.type, cleared: false });
  }

  // Clear leftover enemy bullets, zones, and active skill wells between layers
  ctx.enemyProjs.releaseAll();
  ctx.zones.length = 0;
  ctx.gravityWells.length = 0;
  ctx.orbitalStrikes.length = 0;
  ctx.chests.length = 0;

  // Sanctum Pact gives instant recovery + shield upon entering
  if (eventDef.type === 'sanctum_pact') {
    ctx.healPlayer(ctx.build.stats.maxHp * 0.35, false);
    ctx.player.shield = Math.min(
      ctx.build.stats.maxHp * 0.65,
      ctx.player.shield + ctx.build.stats.maxHp * 0.25
    );
    ctx.emit({ type: 'sfx', name: 'heal' });
    ctx.emit({ type: 'ring', x: ctx.player.x, y: ctx.player.y, radius: 140, color: 0x4cb874, life: 0.4 });
  }

  ctx.emit({
    type: 'ring',
    x: ctx.floor.arenaCenterX,
    y: ctx.floor.arenaCenterY,
    radius: 260,
    color: spire.accentColor,
    life: 0.45,
  });

  if (eventDef.type === 'boss_trial') {
    ctx.emit({ type: 'bgm', mode: 'boss' });
    ctx.emit({
      type: 'notice',
      text: bossOverdrive
        ? `【赤金狂暴首领】${ctx.currentChapter.bossName} 降临！掉宝倍率 ×${spire.lootMult.toFixed(2)}`
        : `【终审首领】${ctx.currentChapter.bossName}：${ctx.currentChapter.bossIntroLine}`,
      kind: 'boss',
    });
    spawnBossForSpire(ctx);
  } else {
    ctx.emit({ type: 'bgm', mode: 'battle' });
    ctx.emit({
      type: 'notice',
      text: `第 ${layer}/${spire.maxLayers} 层 · ${spire.eventName}（战利品 ×${spire.lootMult.toFixed(2)}）`,
      kind: eventDef.riskLevel === 'golden' ? 'loot' : 'wave',
    });
  }
}

export function stepRoomProgression(ctx: SimContext, dt: number, input: InputState): void {
  const spire = ctx.spire;
  const floor = ctx.floor;
  if (!spire || !floor) return;

  if (ctx.townInteractCd > 0) {
    ctx.townInteractCd = Math.max(0, ctx.townInteractCd - dt);
  }

  // 1. Layer-cleared state: vacuum pickups gently & wait for player to interact with the Spire Portal!
  if (spire.layerCleared) {
    if (spire.layerTransitionTimer > 0) {
      spire.layerTransitionTimer -= dt;
      for (const pk of ctx.pickups) {
        const ang = Math.atan2(ctx.player.y - pk.y, ctx.player.x - pk.x);
        pk.x += Math.cos(ang) * 560 * dt;
        pk.y += Math.sin(ang) * 560 * dt;
      }
    }

    const portal = spire.spirePortal;
    if (portal?.active && ctx.townInteractCd <= 0 && input.interactPressed) {
      if (dist(ctx.player.x, ctx.player.y, portal.x, portal.y) < 96) {
        ctx.townInteractCd = 0.3;
        activateSpirePortal(ctx);
      }
    }
    return;
  }

  const remaining = ctx.enemies.length + ctx.spawnPortals.length;
  const evDef = SPIRE_EVENTS[spire.eventType];
  const abyssMeteors = spire.abyssTier > 0 && Boolean(getAbyssScaling(spire.abyssTier).affix.meteors);
  const hasMeteors = Boolean(evDef.meteorsActive || spire.activeMod?.meteorsActive || abyssMeteors);

  // Periodic Meteor / Overload Bombardment hazard (for overload_survival, meteor_vault, or mod_starfall!)
  if (hasMeteors && !spire.layerCleared && (spire.timerTotal === 0 || spire.timerRemaining > 0.8)) {
    spire.hazardCd -= dt;
    if (spire.hazardCd <= 0) {
      spire.hazardCd = spire.eventType === 'meteor_vault' ? 1.45 : 1.75;
      const ch = ctx.currentChapter;
      const diff = ctx.currentDifficulty;
      const bombDmg = Math.round(24 * ch.enemyDmgMult[diff]);
      ctx.zones.push({
        kind: 'enemy_bomb',
        x: ctx.player.x + ctx.rng.range(-52, 52),
        y: ctx.player.y + ctx.rng.range(-52, 52),
        radius: 74,
        life: 1.25,
        maxLife: 1.25,
        damage: bombDmg,
      });
      for (let k = 0; k < 2; k++) {
        const pt = sampleSpireSpawnPoint(floor, ctx.rng, ctx.player.x, ctx.player.y, 90);
        ctx.zones.push({
          kind: 'enemy_bomb',
          x: pt.x,
          y: pt.y,
          radius: 76,
          life: 1.3,
          maxLife: 1.3,
          damage: bombDmg,
        });
      }
    }
  }

  // 2. Timed Events: Treasure Rush (16s), Overload Survival (18s), Meteor Vault (15s)
  if (spire.timerTotal > 0) {
    spire.timerRemaining = Math.max(0, spire.timerRemaining - dt);

    spire.waveSpawnCd -= dt;
    const isTreasureEvent = spire.eventType === 'treasure_rush' || spire.eventType === 'meteor_vault';
    const desiredActive = isTreasureEvent ? 6 : 5;
    if (spire.waveSpawnCd <= 0 && remaining < desiredActive && spire.timerRemaining > 1.2) {
      spawnSpireWave(ctx, isTreasureEvent ? 4 : 3);
      spire.waveSpawnCd = isTreasureEvent ? 2.1 : 3.2;
    }

    // Timer expired -> Starlight Purification clears arena & drops bonus Golden Chest!
    if (spire.timerRemaining <= 0) {
      ctx.spawnPortals.length = 0;
      ctx.zones.length = 0;
      ctx.enemyProjs.releaseAll();

      const survivors = ctx.enemies.slice();
      for (const e of survivors) {
        if (e.hp <= 0) continue;
        if (spire.eventType === 'overload_survival') {
          e.hp = 0;
          ctx.onEnemyKilled(e, createEffectContext('spire_purify', ['primary'], 0));
        } else {
          e.hp = 0;
          ctx.emit({ type: 'burst', x: e.x, y: e.y, color: 0xf1cf7a, count: 10, speed: 120 });
        }
      }
      ctx.enemies.length = 0;

      ctx.emit({
        type: 'ring',
        x: floor.arenaCenterX,
        y: floor.arenaCenterY,
        radius: 360,
        color: isTreasureEvent ? 0xf1cf7a : 0x66c7e8,
        life: 0.5,
      });
      ctx.spawnArenaChest(floor.arenaCenterX, floor.arenaCenterY);
      completeCurrentSpireLayer(ctx);
    }
    return;
  }

  // 3. Wave-based & Boss Events
  if (spire.eventType === 'boss_trial') {
    return;
  }

  if (spire.waveSpawnCd > 0) {
    spire.waveSpawnCd -= dt;
    if (spire.waveSpawnCd <= 0 && spire.wavesSpawned === 0) {
      spawnSpireWave(ctx);
    }
    return;
  }

  if (remaining === 0) {
    if (spire.wavesSpawned < spire.wavesTotal) {
      spawnSpireWave(ctx);
    } else {
      if (evDef.bonusChest) {
        ctx.spawnArenaChest(floor.arenaCenterX, floor.arenaCenterY);
      }
      completeCurrentSpireLayer(ctx);
    }
  }
}

function completeCurrentSpireLayer(ctx: SimContext): void {
  const spire = ctx.spire;
  const floor = ctx.floor;
  if (!spire || !floor || spire.layerCleared) return;

  spire.layerCleared = true;
  const hist = spire.layerHistory.find((h) => h.layer === spire.currentLayer);
  if (hist) hist.cleared = true;
  if (ctx.runLoot) {
    ctx.runLoot.layersCleared = Math.max(ctx.runLoot.layersCleared, spire.currentLayer);
    ctx.runLoot.finalLootMult = spire.lootMult;
  }

  ctx.emit({ type: 'sfx', name: 'room_clear' });
  ctx.bus.emit('OnRoomClear', {
    roomId: 0,
    isBossRoom: spire.eventType === 'boss_trial',
    ctx: createEffectContext('spire_layer_clear', ['primary'], 0),
  });

  // Layer completion bonus credit shower
  const bonus = Math.round((16 + spire.currentLayer * 10) * ctx.currentChapter.rewardMult[ctx.currentDifficulty] * spire.lootMult);
  spawnCreditOrb(ctx, floor.arenaCenterX, floor.arenaCenterY, bonus);

  // Auto-open any spawned arena bonus chest cleanly so player gets all loot before choice modal!
  for (const ch of ctx.chests) {
    if (!ch.opened) {
      ch.x = ctx.player.x;
      ch.y = ctx.player.y;
    }
  }

  if (spire.currentLayer < spire.maxLayers) {
    spire.layerTransitionTimer = 1.05;
    spire.spirePortal = {
      x: floor.arenaCenterX,
      y: floor.arenaCenterY,
      kind: 'ascend',
      active: true,
    };
    ctx.emit({
      type: 'ring',
      x: floor.arenaCenterX,
      y: floor.arenaCenterY,
      radius: 170,
      color: 0x66c7e8,
      life: 0.48,
    });
    ctx.emit({
      type: 'notice',
      text: `第 ${spire.currentLayer} 层肃清！走近中央【星辉传送门】按 E 抉择下一层或撤离`,
      kind: 'room',
    });
  }
}

export function spawnBossVictoryPortal(ctx: SimContext): void {
  const spire = ctx.spire;
  const floor = ctx.floor;
  if (!spire || !floor || spire.spirePortal?.active) return;

  spire.layerCleared = true;
  spire.spirePortal = {
    x: floor.arenaCenterX,
    y: floor.arenaCenterY,
    kind: 'victory',
    active: true,
  };
  ctx.emit({ type: 'sfx', name: 'room_clear' });
  ctx.emit({
    type: 'ring',
    x: floor.arenaCenterX,
    y: floor.arenaCenterY,
    radius: 210,
    color: 0xf1cf7a,
    life: 0.55,
  });
  ctx.emit({
    type: 'notice',
    text: '凯旋传送门已开启！走近中央【凯旋传送门】按 E 完成通关结算',
    kind: 'boss',
  });
}

export function activateSpirePortal(ctx: SimContext): boolean {
  const spire = ctx.spire;
  const portal = spire?.spirePortal;
  if (!spire || !portal?.active) return false;

  ctx.emit({ type: 'sfx', name: 'pickup' });
  if (portal.kind === 'victory') {
    portal.active = false;
    ctx.finalizeDungeonRun('victory');
    return true;
  }
  openSpireChoiceBetweenLayers(ctx);
  return true;
}

export function openSpireChoiceBetweenLayers(ctx: SimContext): void {
  const spire = ctx.spire;
  if (!spire) return;

  // Keep existing rolled choices if the player closed & reopened the portal on the same layer
  if (spire.pendingChoices.length === 0) {
    const activeIds = new Set(spire.activeBlessings.map((b) => b.id));
    spire.pendingChoices = rollSpireChoices(
      spire.currentLayer + 1,
      spire.maxLayers,
      activeIds,
      spire.eventType,
      ctx.rng
    );
  }

  // Clear transient combat visuals cleanly before opening choice screen
  ctx.player.hurtFlash = 0;
  ctx.player.invulnTimer = 0;
  ctx.player.dashTime = 0;
  ctx.enemyProjs.releaseAll();
  ctx.zones.length = 0;

  ctx.state = 'spire_choice';
  ctx.onSpireChoiceReady?.();
}

export function spawnSpireWave(ctx: SimContext, overrideCount?: number): void {
  const spire = ctx.spire;
  const floor = ctx.floor;
  if (!spire || !floor) return;

  spire.wavesSpawned += 1;
  const ch = ctx.currentChapter;
  const diff = ctx.currentDifficulty;
  const ev = SPIRE_EVENTS[spire.eventType];
  const extraElites = spire.activeMod?.extraElites ?? 0;

  const baseCount =
    overrideCount ??
    (spire.eventType === 'arcane_duel'
      ? 2 + extraElites
      : spire.eventType === 'elite_bounty'
        ? 3 + extraElites + (diff === 'nightmare' ? 2 : diff === 'elite' ? 1 : 0)
        : spire.eventType === 'ambush_blitz'
          ? 7 + Math.min(3, ch.index) + (diff === 'nightmare' ? 2 : 0)
          : spire.eventType === 'sanctum_pact'
            ? 4 + Math.min(2, ch.index)
            : 5 + Math.min(3, ch.index) + (spire.currentLayer >= 3 ? 1 : 0) + (diff === 'nightmare' ? 2 : diff === 'elite' ? 1 : 0));

  for (let i = 0; i < baseCount; i++) {
    const defId = ctx.rng.pick(ch.monsterPool);
    let isElite = false;
    if (spire.eventType === 'arcane_duel') {
      isElite = true;
    } else if (spire.eventType === 'elite_bounty') {
      isElite = i < Math.max(2, ev.eliteCount + extraElites);
    } else if (spire.eventType !== 'treasure_rush' && spire.eventType !== 'sanctum_pact') {
      isElite =
        i < ev.eliteCount + extraElites &&
        (spire.currentLayer >= 2 || extraElites > 0 || diff !== 'normal' || ctx.rng.chance(0.42));
    }

    const pt = sampleSpireSpawnPoint(floor, ctx.rng, ctx.player.x, ctx.player.y, 185);
    const isTreasureEvent = spire.eventType === 'treasure_rush' || spire.eventType === 'meteor_vault';
    ctx.spawnPortals.push({
      roomId: 0,
      defId,
      x: pt.x,
      y: pt.y,
      elite: isElite,
      timer: 0.62,
      maxTimer: 0.62,
      isBoss: false,
      color: isTreasureEvent ? 0xf1cf7a : isElite ? 0xfacc15 : spire.accentColor,
    });
  }
}

export function spawnBossForSpire(ctx: SimContext): void {
  const floor = ctx.floor;
  const spire = ctx.spire;
  if (!floor || !spire) return;

  spire.wavesSpawned = 1;
  // Spawn Boss slightly north of arena center if player is standing at center
  const bx = floor.arenaCenterX;
  const by = ctx.player.y < floor.arenaCenterY ? floor.arenaCenterY + 130 : floor.arenaCenterY - 130;
  ctx.spawnPortals.push({
    roomId: 0,
    defId: ctx.currentChapter.bossId,
    x: bx,
    y: by,
    elite: false,
    timer: 0.95,
    maxTimer: 0.95,
    isBoss: true,
    color: 0xf43f5e,
  });
}

export function stepSpawnPortals(ctx: SimContext, dt: number): void {
  for (let i = ctx.spawnPortals.length - 1; i >= 0; i--) {
    const sp = ctx.spawnPortals[i];
    sp.timer -= dt;
    if (sp.timer <= 0) {
      materializeEnemy(ctx, sp.roomId, sp.defId, sp.x, sp.y, sp.elite);
      ctx.spawnPortals.splice(i, 1);
    }
  }
}

export function materializeEnemy(
  ctx: SimContext,
  roomId: number,
  defId: string,
  x: number,
  y: number,
  elite: boolean
): void {
  const def = ENEMIES[defId] ?? ENEMIES.origami;
  const ch = ctx.currentChapter;
  const diff = ctx.currentDifficulty;
  const spire = ctx.spire;
  const ev = spire ? SPIRE_EVENTS[spire.eventType] : SPIRE_EVENTS.swarm;
  const mod = spire?.activeMod;
  const layerScale = spire ? 1 + (spire.currentLayer - 1) * 0.08 : 1;
  const overdriveMult = def.isBoss && spire?.bossOverdrive ? 1.22 : 1.0;
  const isTreasureMob = (spire?.eventType === 'treasure_rush' || spire?.eventType === 'meteor_vault') && !def.isBoss;
  const abyssScale = spire && spire.abyssTier > 0 ? getAbyssScaling(spire.abyssTier) : null;

  const hpMult =
    ch.enemyHpMult[diff] *
    (abyssScale?.hpMult ?? 1.0) *
    ev.enemyHpMult *
    (mod?.enemyHpMult ?? 1.0) *
    layerScale *
    overdriveMult *
    (elite ? 1.85 : 1.0);
  const dmgMult =
    ch.enemyDmgMult[diff] *
    (abyssScale?.dmgMult ?? 1.0) *
    ev.enemyDmgMult *
    (mod?.enemyDmgMult ?? 1.0) *
    (1 + (layerScale - 1) * 0.5) *
    overdriveMult *
    (elite ? 1.25 : 1.0);
  const spdMult =
    (ev.enemySpeedMult ?? 1.0) *
    (mod?.enemySpeedMult ?? 1.0) *
    (abyssScale?.affix.speedMult ?? 1.0) *
    (diff === 'nightmare' ? 1.12 : 1.0);
  const lootMult = Math.min(2.6, spire?.lootMult ?? 1.0);
  const creditModMult = 1 + (mod?.creditBonusPct ?? 0);
  const rewardAbyssMult = abyssScale?.rewardMult ?? 1.0;
  const wardMax = def.isBoss
    ? Math.round((def.wardMax ?? 110) * (diff === 'nightmare' ? 1.25 : diff === 'elite' ? 1.12 : 1.0) * (abyssScale?.affix.id === 'abyss_bulwark' ? 1.25 : 1.0))
    : 0;

  const enemy: EnemyEntity = {
    id: ctx.nextId(),
    defId: def.id,
    name: isTreasureMob ? `携宝·${def.name}` : elite ? `精英·${def.name}` : def.name,
    spriteKey: def.spriteKey,
    isBoss: Boolean(def.isBoss),
    elite,
    roomId,
    x,
    y,
    prevX: x,
    prevY: y,
    kbX: 0,
    kbY: 0,
    radius: def.radius * (elite ? (spire?.eventType === 'arcane_duel' ? 1.28 : 1.15) : 1.0),
    scale: def.scale * (elite ? (spire?.eventType === 'arcane_duel' ? 1.28 : 1.15) : 1.0),
    color: isTreasureMob ? 0xf1cf7a : def.bulletColor ?? ctx.currentBiome.accentGlow,
    hp: Math.round(def.hp * hpMult),
    maxHp: Math.round(def.hp * hpMult),
    ward: wardMax,
    wardMax,
    staggerTimer: 0,
    speed: def.speed * spdMult,
    damage: Math.round(def.damage * dmgMult),
    xp: Math.round(def.xp * ch.rewardMult[diff] * rewardAbyssMult * lootMult * (elite ? 2.0 : 1.0)),
    credits: Math.round(def.credits * ch.rewardMult[diff] * rewardAbyssMult * lootMult * creditModMult * (isTreasureMob ? 2.1 : elite ? 1.9 : 1.0)),
    brain: def.brain,
    fireRate: def.brain === 'mage' ? 2.2 : 1.9,
    projSpeed: 300 + ch.index * 16,
    aiTimer: ctx.rng.range(0.5, 1.3),
    aiState: 'idle',
    aiSubTimer: 0,
    aimAngle: 0,
    phase: 1,
    hitFlash: 0,
    squash: 0,
    orbHitCd: 0,
    contactCd: 0,
    animTimer: ctx.rng.range(0, 5),
    facingLeft: false,
    statuses: new StatusContainer(),
  };
  ctx.enemies.push(enemy);
  ctx.enemyGrid.insert(enemy);
  if (enemy.isBoss) ctx.activeBoss = enemy;
  ctx.emit({
    type: 'burst',
    x,
    y,
    color: enemy.isBoss ? 0xf43f5e : isTreasureMob ? 0xf1cf7a : 0x38bdf8,
    count: enemy.isBoss ? 26 : 10,
    speed: 140,
  });
}

export function stepEnemies(ctx: SimContext, dt: number, aiHost: AIHost): void {
  const grid = ctx.floor!.grid;
  ctx.enemyGrid.clear();
  for (const e of ctx.enemies) {
    if (e.hp > 0) ctx.enemyGrid.insert(e);
  }

  const snap = ctx.enemies.slice();
  for (const e of snap) {
    if (e.hp <= 0) continue;
    e.animTimer += dt * 5;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 5);
    if (e.orbHitCd > 0) e.orbHitCd -= dt;
    if (e.contactCd > 0) e.contactCd -= dt;
    if (e.staggerTimer > 0) {
      e.staggerTimer = Math.max(0, e.staggerTimer - dt);
      if (e.staggerTimer <= 0 && e.wardMax > 0) {
        e.ward = e.wardMax;
      }
    }

    if (e.isBoss && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      ctx.emit({ type: 'shake', mag: 8 });
      ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 180, color: 0xf43f5e, life: 0.4 });
      ctx.emit({ type: 'notice', text: `【狂暴】${e.name} 进入二阶段！`, kind: 'boss' });
    }

    const prevX = e.x;
    const prevY = e.y;
    const slowFactor = getChronosEnemySpeedFactor(ctx, e.x, e.y);
    stepEnemyBrain(e, dt * slowFactor, aiHost);
    const dx = e.x - prevX + e.kbX * dt;
    const dy = e.y - prevY + e.kbY * dt;
    e.kbX *= Math.pow(0.002, dt);
    e.kbY *= Math.pow(0.002, dt);

    const moved = grid.resolveCircleMove(prevX, prevY, dx, dy, e.radius);
    e.x = moved.x;
    e.y = moved.y;

    if (e.contactCd <= 0 && dist(e.x, e.y, ctx.player.x, ctx.player.y) < e.radius + ctx.player.radius - 3) {
      e.contactCd = 0.65;
      ctx.damagePlayer(e.damage);
    }
  }

  for (let i = ctx.enemies.length - 1; i >= 0; i--) {
    if (ctx.enemies[i].hp <= 0) {
      ctx.enemies.splice(i, 1);
    }
  }
}

export function spawnMinionInRoom(ctx: SimContext, roomId: number, defId: string): void {
  const floor = ctx.floor;
  if (!floor) return;
  const pt = sampleSpireSpawnPoint(floor, ctx.rng, ctx.player.x, ctx.player.y, 160);
  ctx.spawnPortals.push({
    roomId,
    defId,
    x: pt.x,
    y: pt.y,
    elite: false,
    timer: 0.6,
    maxTimer: 0.6,
    isBoss: false,
    color: 0x38bdf8,
  });
}
