import { GEM_COLOR_LIST, GEM_SPECS } from '../../content/crafting/crafting';
import { RARITY_META } from '../../content/items/items';
import { getMaterialDef } from '../../content/registry/actRegistry';
import { EnemyEntity } from '../ai/brains';
import { SeededRNG } from '../core/rng';
import { EffectContext, PickupKind } from '../core/types';
import { createGemInstance } from '../rpg/itemFactory';
import { applyFloorClearUnlocks, grantProfileXp, syncAchievementTitles } from '../rpg/progression';
import { GemColor } from '../rpg/types';
import { dist, PickupEntity, SimContext } from './simContext';

function pushLootToast(ctx: SimContext, text: string, color: string): void {
  if (!ctx.runLoot) return;
  ctx.runLoot.recentToasts.unshift({ id: ctx.nextToastId(), text, color });
  if (ctx.runLoot.recentToasts.length > 5) ctx.runLoot.recentToasts.pop();
}

export function spawnPickup(ctx: SimContext, kind: PickupKind, x: number, y: number, value: number): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(55, 130);
  ctx.pickups.push({
    id: ctx.nextId(),
    kind,
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value,
    life: 60,
  });
}

export function spawnCreditOrb(ctx: SimContext, x: number, y: number, amount: number): void {
  if (amount <= 0) return;
  spawnPickup(ctx, 'credits', x, y, amount);
}

export function spawnMaterialPickup(ctx: SimContext, x: number, y: number, materialId: string, qty: number): void {
  if (qty <= 0) return;
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(70, 150);
  const def = getMaterialDef(materialId);
  ctx.pickups.push({
    id: ctx.nextId(),
    kind: 'material',
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value: qty,
    materialId,
    rarity: def?.rarity ?? 'common',
    label: def ? `${def.name}×${qty}` : materialId,
    life: 120,
  });
}

export function spawnGemPickup(ctx: SimContext, x: number, y: number, color: GemColor, tier = 1): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(80, 155);
  const spec = GEM_SPECS[color];
  ctx.pickups.push({
    id: ctx.nextId(),
    kind: 'gem',
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value: 1,
    gemColor: color,
    gemTier: tier,
    rarity: tier >= 2 ? 'epic' : 'rare',
    label: `Lv.${tier} ${spec.name}`,
    life: 120,
  });
}

export function rollGemDropColor(rng: SeededRNG): GemColor {
  return GEM_COLOR_LIST[rng.int(0, GEM_COLOR_LIST.length - 1)] ?? 'red';
}

/**
 * Exact Mini-Boss (Floor 4 目录管理员) T1 Breakthrough Shard Drop Table:
 * - Drops ALL 3 categories every kill:
 *   - Weapon shard: 1 / 2 / 3 with probabilities 50% / 35% / 15%
 *   - Armor shard: 4 / 6 / 8 with probabilities 50% / 35% / 15%
 *   - Accessory shard: 1 / 2 / 3 with probabilities 50% / 35% / 15%
 */
export function rollMiniBossShardDrops(rng: SeededRNG): Record<string, number> {
  const pick503515 = (a: number, b: number, c: number): number => {
    const r = rng.next();
    if (r < 0.5) return a;
    if (r < 0.85) return b;
    return c;
  };
  return {
    shard_weapon_t1: pick503515(1, 2, 3),
    shard_armor_t1: pick503515(4, 6, 8),
    shard_accessory_t1: pick503515(1, 2, 3),
  };
}

/**
 * Exact Final Boss (Floor 8 未完结古籍魔导书) T1 Advancement Blueprint Drop Table:
 * - Drops ALL 3 categories every kill:
 *   - Weapon blueprint: 1 / 2 with probabilities 80% / 20%
 *   - Armor blueprint: 4 / 6 with probabilities 70% / 30%
 *   - Accessory blueprint: 1 / 2 with probabilities 80% / 20%
 */
export function rollFinalBossBlueprintDrops(rng: SeededRNG): Record<string, number> {
  const pick8020 = (a: number, b: number): number => (rng.next() < 0.8 ? a : b);
  const pick7030 = (a: number, b: number): number => (rng.next() < 0.7 ? a : b);
  return {
    blueprint_weapon_t1: pick8020(1, 2),
    blueprint_armor_t1: pick7030(4, 6),
    blueprint_accessory_t1: pick8020(1, 2),
  };
}

export function onEnemyKilled(ctx: SimContext, e: EnemyEntity, effectCtx: EffectContext): void {
  if (!e.isSummoned) {
    ctx.profile.stats.totalKills += 1;
    ctx.profile.bountyKills += 1;
    if (ctx.runLoot) ctx.runLoot.kills += 1;
    if (ctx.libraryRun) ctx.libraryRun.floorKills += 1;
  }

  ctx.emit({
    type: 'burst',
    x: e.x,
    y: e.y,
    color: e.isBoss ? 0xfacc15 : 0x38bdf8,
    count: e.isBoss ? 38 : 10,
    speed: e.isBoss ? 250 : 130,
  });
  ctx.emit({ type: 'sfx', name: e.isBoss ? 'boss_die' : 'kill' });

  // Boss-summoned minions drop ZERO loot so Boss fights cannot be stalled to farm coins/materials/gems!
  if (e.isSummoned) {
    ctx.bus.emit('OnKill', {
      enemyId: e.id,
      enemyMaxHp: e.maxHp,
      x: e.x,
      y: e.y,
      isBoss: false,
      ctx: effectCtx,
    });
    return;
  }

  spawnPickup(ctx, 'xp', e.x, e.y, e.xp);

  const run = ctx.libraryRun;
  const floorsPastStart = run ? Math.max(0, run.currentFloor - run.startFloor) : 0;
  const pushBonus = 1 + Math.min(0.3, Math.floor(floorsPastStart / 2) * 0.1);

  if (e.isMiniBoss) {
    // Floor 4 Mini-Boss: 目录管理员 -> Unlocks Skill 1 (星辉冲击) + Drops Shards + High-Chance Gem + Credits/Mats
    const wasFirstKill = ctx.profile.stats.miniBossKills === 0;
    ctx.profile.stats.miniBossKills += 1;
    if (ctx.runLoot) ctx.runLoot.miniBossDefeated = true;
    ctx.emit({ type: 'shake', mag: 11 });
    ctx.emit({ type: 'hitstop', sec: 0.06 });
    ctx.emit({ type: 'sfx', name: 'loot_rare' });

    const bossCred = Math.round(e.credits * pushBonus);
    for (let i = 0; i < 4; i++) spawnCreditOrb(ctx, e.x, e.y, Math.round(bossCred / 4));
    spawnMaterialPickup(ctx, e.x, e.y, 'mat_enhance', 10);

    const shards = rollMiniBossShardDrops(ctx.rng);
    for (const [mid, qty] of Object.entries(shards)) {
      spawnMaterialPickup(ctx, e.x, e.y, mid, qty);
    }
    // Mini-Boss high-chance gem drop (75%, with 15% chance of Lv.2!)
    if (ctx.rng.chance(0.75)) {
      const tier = ctx.rng.chance(0.15) ? 2 : 1;
      spawnGemPickup(ctx, e.x, e.y, rollGemDropColor(ctx.rng), tier);
    }

    ctx.emit({
      type: 'notice',
      text: wasFirstKill
        ? `【技能解锁】击败目录管理员！觉醒主动技 1【星辉冲击】并掉落强化碎片！`
        : `击败小 Boss【目录管理员】！掉落武器碎片×${shards.shard_weapon_t1}、防具碎片×${shards.shard_armor_t1}、饰品碎片×${shards.shard_accessory_t1}！`,
      kind: wasFirstKill ? 'levelup' : 'loot',
    });
    if (wasFirstKill) ctx.onProfileMutated?.();
  } else if (e.isBoss) {
    // Floor 8 Final Boss: 未完结古籍魔导书 -> Unlocks Ultimate 1 (星穹审判) + Drops Blueprints + High-Chance Gem
    const wasFirstKill = ctx.profile.stats.bossKills === 0;
    ctx.profile.stats.bossKills += 1;
    if (ctx.runLoot) ctx.runLoot.bossDefeated = true;
    ctx.emit({ type: 'shake', mag: 14 });
    ctx.emit({ type: 'hitstop', sec: 0.08 });
    ctx.emit({ type: 'sfx', name: 'loot_rare' });

    const bossCred = Math.round(e.credits * pushBonus);
    for (let i = 0; i < 4; i++) spawnCreditOrb(ctx, e.x, e.y, Math.round(bossCred / 4));
    spawnMaterialPickup(ctx, e.x, e.y, 'mat_enhance', 12);

    const bps = rollFinalBossBlueprintDrops(ctx.rng);
    for (const [mid, qty] of Object.entries(bps)) {
      spawnMaterialPickup(ctx, e.x, e.y, mid, qty);
    }
    // Final Boss very high-chance gem drop (90%, with 30% chance of Lv.2!)
    if (ctx.rng.chance(0.9)) {
      const tier = ctx.rng.chance(0.3) ? 2 : 1;
      spawnGemPickup(ctx, e.x, e.y, rollGemDropColor(ctx.rng), tier);
    }

    ctx.emit({
      type: 'notice',
      text: wasFirstKill
        ? `【大招解锁】斩灭未完结古籍魔导书！觉醒大招【星穹审判】并掉落一阶进阶图纸！`
        : `斩灭大 Boss【未完结古籍魔导书】！掉落武器图纸×${bps.blueprint_weapon_t1}、防具图纸×${bps.blueprint_armor_t1}、饰品图纸×${bps.blueprint_accessory_t1}！`,
      kind: 'boss',
    });
    if (wasFirstKill) ctx.onProfileMutated?.();
  } else {
    // Regular Old Library monster: credits + enhance material + probabilistic gem drop (6% mob / 15% elite)
    const mobCred = Math.max(4, Math.round(e.credits * pushBonus));
    spawnCreditOrb(ctx, e.x, e.y, mobCred);
    const matChance = e.elite ? 1.0 : 0.6;
    if (ctx.rng.chance(matChance)) {
      spawnMaterialPickup(ctx, e.x, e.y, 'mat_enhance', 1);
    }
    const gemChance = e.elite ? 0.15 : 0.06;
    if (ctx.rng.chance(gemChance)) {
      spawnGemPickup(ctx, e.x, e.y, rollGemDropColor(ctx.rng), 1);
    }
    if (ctx.rng.chance(0.08)) {
      spawnPickup(ctx, 'heart', e.x, e.y, Math.round(ctx.build.stats.maxHp * 0.18));
    }
  }

  ctx.bus.emit('OnKill', {
    enemyId: e.id,
    enemyMaxHp: e.maxHp,
    x: e.x,
    y: e.y,
    isBoss: e.isBoss,
    ctx: effectCtx,
  });
}

export function stepPickups(ctx: SimContext, dt: number): void {
  const grid = ctx.floor!.grid;
  const magRadius = 118 + ctx.build.pickupRadiusBonus;

  for (let i = ctx.pickups.length - 1; i >= 0; i--) {
    const pk = ctx.pickups[i];
    pk.life -= dt;
    if (pk.life <= 0) {
      ctx.pickups.splice(i, 1);
      continue;
    }

    if (Math.hypot(pk.vx, pk.vy) > 4) {
      const res = grid.resolveCircleMove(pk.x, pk.y, pk.vx * dt, pk.vy * dt, 8);
      pk.x = res.x;
      pk.y = res.y;
      pk.vx *= Math.pow(0.01, dt);
      pk.vy *= Math.pow(0.01, dt);
    }

    const d = dist(pk.x, pk.y, ctx.player.x, ctx.player.y);
    if (d < magRadius) {
      const ang = Math.atan2(ctx.player.y - pk.y, ctx.player.x - pk.x);
      pk.x += Math.cos(ang) * 460 * dt;
      pk.y += Math.sin(ang) * 460 * dt;
    }

    if (d < 28) {
      collectPickup(ctx, pk);
      ctx.pickups.splice(i, 1);
    }
  }
}

function collectPickup(ctx: SimContext, pk: PickupEntity): void {
  if (pk.kind === 'xp') {
    const res = grantProfileXp(ctx.profile, pk.value);
    if (ctx.runLoot) {
      ctx.runLoot.xpGained += pk.value;
      ctx.runLoot.levelsGained += res.levelsGained;
    }
    if (res.levelsGained > 0) {
      ctx.syncBuildFromProfile(false);
      ctx.emit({ type: 'sfx', name: 'levelup' });
      ctx.emit({ type: 'ring', x: ctx.player.x, y: ctx.player.y, radius: 130, color: 0xfde047, life: 0.4 });
      ctx.emit({
        type: 'notice',
        text: `升级至 Lv.${ctx.profile.level}！获得 +${res.levelsGained * 4} 属性点（生命已补满）`,
        kind: 'levelup',
      });
      ctx.onProfileMutated?.();
    }
  } else if (pk.kind === 'credits') {
    if (ctx.runLoot) ctx.runLoot.creditsCollected += pk.value;
    ctx.emit({ type: 'sfx', name: 'pickup' });
    ctx.emit({ type: 'text', x: ctx.player.x, y: ctx.player.y - 22, text: `+${pk.value} 币`, color: '#fde047', size: 13 });
  } else if (pk.kind === 'material' && pk.materialId) {
    if (ctx.runLoot) {
      ctx.runLoot.materialsCollected[pk.materialId] =
        (ctx.runLoot.materialsCollected[pk.materialId] ?? 0) + pk.value;
    }
    const isRareDrop = pk.materialId.startsWith('shard_') || pk.materialId.startsWith('blueprint_');
    ctx.emit({ type: 'sfx', name: isRareDrop ? 'loot_rare' : 'pickup' });
    const def = getMaterialDef(pk.materialId);
    pushLootToast(ctx, `获得 ${def?.name ?? pk.materialId} ×${pk.value}`, RARITY_META[def?.rarity ?? 'common'].color);
  } else if (pk.kind === 'gem' && pk.gemColor) {
    const tier = pk.gemTier ?? 1;
    if (ctx.runLoot) {
      ctx.runLoot.gemsCollected.push({ color: pk.gemColor, tier });
    }
    const spec = GEM_SPECS[pk.gemColor];
    ctx.emit({ type: 'sfx', name: 'loot_rare' });
    pushLootToast(ctx, `掉落宝石 Lv.${tier} ${spec.name}`, spec.hex);
  } else if (pk.kind === 'heart') {
    ctx.healPlayer(pk.value, false);
    ctx.emit({ type: 'sfx', name: 'heal' });
  }
}

/**
 * Exact Run Settlement Rules:
 * - Extraction (after F4 / F8) or Victory (after F8): keep 100% of run credits, materials & gems + unlock F4/F8 checkpoints!
 * - Defeat (Death): lose EXACTLY HALF (50%) of this run's credits, materials, and dropped gems!
 */
export function finalizeDungeonRun(ctx: SimContext, outcome: 'victory' | 'defeat' | 'extracted'): void {
  if (!ctx.runLoot) return;
  const loot = ctx.runLoot;
  const run = ctx.libraryRun;

  const highestCleared =
    run && run.floorsClearedThisRun.length > 0 ? Math.max(...run.floorsClearedThisRun) : 0;
  if (highestCleared > 0) {
    loot.newlyUnlockedStartFloors = applyFloorClearUnlocks(ctx.profile, highestCleared);
  }

  if (outcome === 'victory' || outcome === 'extracted') {
    loot.extractedCleanly = true;
    loot.bossDefeated = outcome === 'victory' || loot.bossDefeated;
    ctx.profile.credits += loot.creditsCollected;
    for (const [m, qty] of Object.entries(loot.materialsCollected)) {
      ctx.profile.materials[m] = (ctx.profile.materials[m] ?? 0) + qty;
    }
    for (const g of loot.gemsCollected) {
      ctx.profile.gems.unshift(createGemInstance(g.color, g.tier));
    }
    if (outcome === 'victory') {
      ctx.profile.stats.runsCompleted += 1;
      ctx.profile.clearedChapters.ch1 = true;
    } else {
      ctx.profile.stats.runsExtracted += 1;
    }
    ctx.state = outcome === 'victory' ? 'dungeon_victory' : 'dungeon_extracted';
  } else {
    // STRICT DIRECTIVE RULE: Death loses HALF (50%) of this run's loot!
    loot.extractedCleanly = false;
    ctx.profile.stats.runsDefeated += 1;

    const lostCredits = Math.floor(loot.creditsCollected * 0.5);
    loot.lostCredits = lostCredits;
    ctx.profile.credits += loot.creditsCollected - lostCredits;

    for (const [m, qty] of Object.entries(loot.materialsCollected)) {
      const lost = Math.floor(qty * 0.5);
      loot.lostMaterials[m] = lost;
      ctx.profile.materials[m] = (ctx.profile.materials[m] ?? 0) + (qty - lost);
    }

    const lostGemCount = Math.floor(loot.gemsCollected.length * 0.5);
    loot.lostGems = loot.gemsCollected.slice(loot.gemsCollected.length - lostGemCount);
    const keptGems = loot.gemsCollected.slice(0, loot.gemsCollected.length - lostGemCount);
    for (const g of keptGems) {
      ctx.profile.gems.unshift(createGemInstance(g.color, g.tier));
    }

    ctx.state = 'dungeon_defeat';
  }

  ctx.player.hurtFlash = 0;
  ctx.player.invulnTimer = 0;
  ctx.player.dashTime = 0;
  ctx.player.frenzyTimer = 0;
  ctx.player.staffChargePending = false;
  ctx.player.staffChargeTimer = 0;
  syncAchievementTitles(ctx.profile);
  ctx.syncBuildFromProfile(true);
  ctx.onProfileMutated?.();
  ctx.onDungeonSettled?.(outcome, loot);
  ctx.emit({ type: 'bgm', mode: 'idle' });
  ctx.emit({ type: 'sfx', name: outcome === 'defeat' ? 'hurt' : 'victory' });
}
