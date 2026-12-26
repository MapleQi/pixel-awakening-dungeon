import { GEM_SPECS } from '../../content/crafting/crafting';
import { MECHANIC_RUNES, RARITY_META } from '../../content/items/items';
import { getMaterialDef } from '../../content/registry/actRegistry';
import { SPIRE_EVENTS } from '../../content/spire/spireEvents';
import { EnemyEntity } from '../ai/brains';
import { EffectContext, InputState, PickupKind } from '../core/types';
import { rollDungeonGemOrRune } from '../rpg/itemFactory';
import { grantProfileXp, syncAchievementTitles } from '../rpg/progression';
import { GemInstance, ItemInstance } from '../rpg/types';
import { CrateEntity, dist, PickupEntity, SimContext } from './simContext';

function pushLootToast(ctx: SimContext, text: string, color: string): void {
  if (!ctx.runLoot) return;
  ctx.runLoot.recentToasts.unshift({ id: ctx.nextToastId(), text, color });
  if (ctx.runLoot.recentToasts.length > 5) ctx.runLoot.recentToasts.pop();
}

export function spawnPickup(ctx: SimContext, kind: PickupKind, x: number, y: number, value: number): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(60, 145);
  ctx.pickups.push({
    id: ctx.nextId(),
    kind,
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value,
    life: 45,
  });
}

export function spawnCreditOrb(ctx: SimContext, x: number, y: number, amount: number): void {
  spawnPickup(ctx, 'credits', x, y, amount);
}

export function spawnMaterialPickup(ctx: SimContext, x: number, y: number, materialId: string, qty: number): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(80, 165);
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
    life: 90,
  });
}

export function spawnEquipPickup(ctx: SimContext, x: number, y: number, item: ItemInstance): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(90, 175);
  ctx.pickups.push({
    id: ctx.nextId(),
    kind: 'equip',
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value: 1,
    item,
    rarity: item.rarity,
    label: item.name,
    life: 120,
  });
  if (item.rarity === 'epic' || item.rarity === 'legendary') {
    ctx.emit({ type: 'sfx', name: 'loot_rare' });
    ctx.emit({
      type: 'notice',
      text: item.rarity === 'legendary' ? `【传说降临】掉落【${item.name}】！` : `【史诗闪耀】掉落【${item.name}】！`,
      kind: 'loot',
    });
  }
}

export function spawnGemPickup(ctx: SimContext, x: number, y: number, gem: GemInstance): void {
  const ang = ctx.rng.range(0, Math.PI * 2);
  const spd = ctx.rng.range(85, 160);
  const isRune = gem.kind === 'rune' && gem.runeId;
  const label = isRune
    ? MECHANIC_RUNES[gem.runeId!].name
    : `Lv.${gem.tier ?? 1} ${GEM_SPECS[gem.gemColor ?? 'red'].name}`;
  ctx.pickups.push({
    id: ctx.nextId(),
    kind: 'gem',
    x,
    y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value: 1,
    gem,
    rarity: isRune ? 'epic' : 'rare',
    label,
    life: 120,
  });
  if (isRune) {
    ctx.emit({ type: 'sfx', name: 'loot_rare' });
  }
}

export function onEnemyKilled(ctx: SimContext, e: EnemyEntity, effectCtx: EffectContext): void {
  ctx.profile.stats.totalKills += 1;
  ctx.profile.bountyKills += 1;
  if (ctx.runLoot) ctx.runLoot.kills += 1;

  ctx.emit({
    type: 'burst',
    x: e.x,
    y: e.y,
    color: e.isBoss ? 0xfacc15 : 0x38bdf8,
    count: e.isBoss ? 40 : 12,
    speed: e.isBoss ? 260 : 140,
  });
  ctx.emit({ type: 'sfx', name: e.isBoss ? 'boss_die' : 'kill' });

  spawnPickup(ctx, 'xp', e.x, e.y, e.xp);
  // V5 Slow-Burn Economy: modest +12% base credit bump (balanced for 5-10h progression!)
  const bonusCred = Math.max(2, Math.round(e.credits * 1.12 * (1 + ctx.build.creditBonusPct)));
  spawnCreditOrb(ctx, e.x, e.y, bonusCred);

  const ch = ctx.currentChapter;
  const diff = ctx.currentDifficulty;
  const spire = ctx.spire;
  const lootMult = spire?.lootMult ?? 1.0;
  const mod = spire?.activeMod;

  if (e.isBoss) {
    ctx.profile.stats.bossKills += 1;
    if (spire) {
      spire.layerCleared = true;
      const hist = spire.layerHistory.find((h) => h.layer === spire.currentLayer);
      if (hist) hist.cleared = true;
    }
    if (ctx.runLoot) {
      ctx.runLoot.layersCleared = spire?.maxLayers ?? 5;
      ctx.runLoot.finalLootMult = lootMult;
    }
    ctx.emit({ type: 'shake', mag: 14 });
    ctx.emit({ type: 'hitstop', sec: 0.08 });
    ctx.emit({ type: 'notice', text: `凯旋！成功击败【${e.name}】，正在凝聚凯旋黑洞传送门……`, kind: 'boss' });

    const abyssTier = spire?.abyssTier ?? 0;
    const abyssRewardMult = abyssTier > 0 ? 1 + (abyssTier - 1) * 0.22 : 1.0;
    const bossCreditShower = Math.round(
      (85 + ch.index * 55) * ch.rewardMult[diff] * abyssRewardMult * Math.min(2.4, lootMult) * (spire?.bossOverdrive ? 1.3 : 1.0)
    );
    for (let c = 0; c < 4; c++) {
      spawnCreditOrb(ctx, e.x, e.y, Math.round(bossCreditShower / 4));
    }

    const coreQty = (diff === 'nightmare' ? 2 : diff === 'elite' ? 2 : 1) + (spire?.bossOverdrive ? 1 : 0);
    spawnMaterialPickup(ctx, e.x, e.y, ch.bossCoreMaterialId, coreQty);
    spawnMaterialPickup(ctx, e.x, e.y, ch.commonMaterialId, Math.round((3 + ch.index) * Math.max(1, lootMult * 0.7)));
    if (abyssTier > 0) {
      spawnMaterialPickup(ctx, e.x, e.y, 'mat_stardust', 4 + abyssTier * 2);
    }
    spawnMaterialPickup(
      ctx,
      e.x,
      e.y,
      'enhance_stone',
      Math.round((2 + (diff === 'nightmare' ? 3 : diff === 'elite' ? 1 : 0)) * Math.max(1, lootMult * 0.72)) +
        (mod?.extraStones ?? 0) +
        (abyssTier > 0 ? Math.min(8, abyssTier) : 0)
    );

    const gemCount = (diff === 'nightmare' ? 2 : 1) + (spire?.bossOverdrive || abyssTier >= 3 ? 1 : 0);
    for (let g = 0; g < gemCount; g++) {
      spawnGemPickup(ctx, e.x, e.y, rollDungeonGemOrRune(ch.index, diff, true, ctx.rng));
    }
    ctx.bossClearTimer = 1.35;
  } else {
    const isTreasureMob = spire?.eventType === 'treasure_rush' || spire?.eventType === 'meteor_vault';
    const isBlitz = spire?.eventType === 'ambush_blitz';
    const isDuel = spire?.eventType === 'arcane_duel';
    if (isTreasureMob) {
      spawnCreditOrb(ctx, e.x, e.y, Math.max(6, Math.round(14 * ch.rewardMult[diff] * lootMult)));
    }
    if (e.elite || isTreasureMob || ctx.rng.chance(0.46)) {
      spawnMaterialPickup(ctx, e.x, e.y, ch.commonMaterialId, e.elite ? 2 : 1);
    }
    if (e.elite || isBlitz || ctx.rng.chance(0.18 * lootMult)) {
      const stoneQty = (e.elite ? 2 : 1) * (isBlitz ? 2 : 1) + (e.elite && mod?.extraStones ? 1 : 0);
      spawnMaterialPickup(ctx, e.x, e.y, 'enhance_stone', stoneQty);
    }
    const gemChance = Math.min(0.95, (e.elite ? 0.42 * lootMult : 0.04) + (mod?.extraGemChance ?? 0));
    if (isDuel && e.elite) {
      spawnGemPickup(ctx, e.x, e.y, rollDungeonGemOrRune(ch.index, diff, false, ctx.rng));
      spawnGemPickup(ctx, e.x, e.y, rollDungeonGemOrRune(ch.index, diff, false, ctx.rng));
    } else if ((e.elite || mod?.extraGemChance) && ctx.rng.chance(gemChance)) {
      spawnGemPickup(ctx, e.x, e.y, rollDungeonGemOrRune(ch.index, diff, false, ctx.rng));
    }
    if (ctx.rng.chance(0.09)) {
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
  const magRadius = 115 + ctx.build.pickupRadiusBonus;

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

    if (d < 26) {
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
        text: `【晋升】升级至 Lv.${ctx.profile.level}！获得 +${res.levelsGained * 4} 自由属性点（生命已补满）`,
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
    ctx.emit({ type: 'sfx', name: 'pickup' });
    const def = getMaterialDef(pk.materialId);
    pushLootToast(ctx, `获得材料 ${def?.name ?? pk.materialId} ×${pk.value}`, RARITY_META[def?.rarity ?? 'common'].color);
  } else if (pk.kind === 'equip' && pk.item) {
    if (ctx.profile.inventory.length < 80) {
      ctx.profile.inventory.unshift(pk.item);
    }
    if (pk.item.rarity === 'legendary') ctx.profile.stats.legendariesFound += 1;
    if (ctx.runLoot) ctx.runLoot.itemsCollected.push(pk.item);
    const col = RARITY_META[pk.item.rarity].color;
    ctx.emit({ type: 'sfx', name: pk.item.rarity === 'epic' || pk.item.rarity === 'legendary' ? 'loot_rare' : 'pickup' });
    pushLootToast(ctx, `拾取 [${RARITY_META[pk.item.rarity].name}] ${pk.item.name}`, col);
    ctx.onProfileMutated?.();
  } else if (pk.kind === 'gem' && pk.gem) {
    ctx.profile.gems.unshift(pk.gem);
    if (ctx.runLoot) ctx.runLoot.gemsCollected.push(pk.gem);
    ctx.emit({ type: 'sfx', name: 'loot_rare' });
    pushLootToast(ctx, `拾取 ${pk.label ?? '星辉宝石'}`, pk.gem.kind === 'rune' ? '#c084fc' : '#38bdf8');
    ctx.onProfileMutated?.();
  } else if (pk.kind === 'heart') {
    ctx.healPlayer(pk.value, false);
    ctx.emit({ type: 'sfx', name: 'heal' });
  }
}

export function damageCrate(ctx: SimContext, c: CrateEntity, dmg: number): void {
  c.hp -= dmg;
  c.hitFlash = 0.08;
  if (c.hp <= 0) {
    ctx.emit({ type: 'burst', x: c.x, y: c.y, color: 0xd97706, count: 10, speed: 120 });
    ctx.emit({ type: 'sfx', name: 'kill' });
    spawnCreditOrb(ctx, c.x, c.y, Math.round(10 * ctx.currentChapter.rewardMult[ctx.currentDifficulty]));
    if (ctx.rng.chance(0.45)) {
      spawnMaterialPickup(ctx, c.x, c.y, ctx.currentChapter.commonMaterialId, 1);
    }
    if (ctx.rng.chance(0.28)) {
      spawnPickup(ctx, 'heart', c.x, c.y, Math.round(ctx.build.stats.maxHp * 0.2));
    }
  }
}

export function stepCratesAndProps(ctx: SimContext, dt: number, input: InputState): void {
  for (let i = ctx.crates.length - 1; i >= 0; i--) {
    if (ctx.crates[i].hitFlash > 0) ctx.crates[i].hitFlash -= dt;
    if (ctx.crates[i].hp <= 0) ctx.crates.splice(i, 1);
  }

  for (const ch of ctx.chests) {
    ch.bob += dt * 3;
    if (!ch.opened && dist(ctx.player.x, ctx.player.y, ch.x, ch.y) < 58) {
      ch.opened = true;
      const mult = ctx.spire?.lootMult ?? 1.0;
      ctx.emit({ type: 'sfx', name: 'loot_rare' });
      ctx.emit({ type: 'burst', x: ch.x, y: ch.y, color: 0xfacc15, count: 22, speed: 170 });
      const chestCredits = Math.round(75 * ctx.currentChapter.rewardMult[ctx.currentDifficulty] * mult);
      spawnCreditOrb(ctx, ch.x, ch.y, Math.round(chestCredits * 0.5));
      spawnCreditOrb(ctx, ch.x, ch.y, Math.round(chestCredits * 0.5));
      spawnMaterialPickup(ctx, ch.x, ch.y, ctx.currentChapter.commonMaterialId, 3);
      spawnMaterialPickup(ctx, ch.x, ch.y, 'enhance_stone', 2);
      if (ctx.rng.chance(0.72)) {
        spawnGemPickup(ctx, ch.x, ch.y, rollDungeonGemOrRune(ctx.currentChapter.index, ctx.currentDifficulty, false, ctx.rng));
      }
    }
  }

  for (const sh of ctx.shrines) {
    if (!sh.used && dist(ctx.player.x, ctx.player.y, sh.x, sh.y) < 62 && input.interactPressed) {
      sh.used = true;
      ctx.player.hp = ctx.build.stats.maxHp;
      ctx.player.shield = Math.min(ctx.build.stats.maxHp * 0.5, ctx.player.shield + ctx.build.stats.maxHp * 0.35);
      ctx.emit({ type: 'sfx', name: 'heal' });
      ctx.emit({ type: 'ring', x: sh.x, y: sh.y, radius: 110, color: 0x38bdf8, life: 0.35 });
      ctx.emit({ type: 'notice', text: '饮用学院星泉：生命已完全恢复并获 35% 护盾！', kind: 'room' });
    }
  }
}

export function finalizeDungeonRun(ctx: SimContext, outcome: 'victory' | 'defeat' | 'extracted'): void {
  if (!ctx.runLoot) return;
  const loot = ctx.runLoot;
  if (ctx.spire) {
    loot.finalLootMult = ctx.spire.lootMult;
    loot.maxLayers = ctx.spire.maxLayers;
  }

  if (outcome === 'victory' || outcome === 'extracted') {
    loot.extractedCleanly = true;
    loot.bossDefeated = outcome === 'victory';
    ctx.profile.credits += loot.creditsCollected;
    for (const [m, qty] of Object.entries(loot.materialsCollected)) {
      ctx.profile.materials[m] = (ctx.profile.materials[m] ?? 0) + qty;
    }
    if (outcome === 'victory') {
      ctx.profile.stats.runsCompleted += 1;
      const key = `ch${loot.chapterIndex}`;
      const list = ctx.profile.clearedChapters[key] ?? [];
      if (!list.includes(loot.difficulty)) list.push(loot.difficulty);
      ctx.profile.clearedChapters[key] = list;
      if (loot.abyssTier && loot.abyssTier > 0) {
        ctx.profile.abyssBestTier = Math.max(ctx.profile.abyssBestTier ?? 0, loot.abyssTier);
      }
    } else {
      ctx.profile.stats.runsExtracted += 1;
    }
    ctx.state = outcome === 'victory' ? 'dungeon_victory' : 'dungeon_extracted';
  } else {
    // Light-Hardcore Defeat Rule (Option 2): 100% XP/Equipment/Gems/Boss Cores preserved, 30% run credits & common mats lost.
    loot.extractedCleanly = false;
    ctx.profile.stats.runsDefeated += 1;
    const lostCredits = Math.floor(loot.creditsCollected * 0.3);
    loot.lostCredits = lostCredits;
    ctx.profile.credits += loot.creditsCollected - lostCredits;

    for (const [m, qty] of Object.entries(loot.materialsCollected)) {
      if (m.startsWith('core_')) {
        ctx.profile.materials[m] = (ctx.profile.materials[m] ?? 0) + qty;
      } else {
        const lost = Math.floor(qty * 0.3);
        loot.lostMaterials[m] = lost;
        ctx.profile.materials[m] = (ctx.profile.materials[m] ?? 0) + (qty - lost);
      }
    }
    ctx.state = 'dungeon_defeat';
  }

  ctx.player.hurtFlash = 0;
  ctx.player.invulnTimer = 0;
  ctx.player.dashTime = 0;
  syncAchievementTitles(ctx.profile);
  ctx.syncBuildFromProfile(true);
  ctx.onProfileMutated?.();
  ctx.onDungeonSettled?.(outcome, loot);
  ctx.emit({ type: 'bgm', mode: 'idle' });
  ctx.emit({ type: 'sfx', name: outcome === 'defeat' ? 'hurt' : 'victory' });
}
