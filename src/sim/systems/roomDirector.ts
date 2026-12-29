import { stepLabEnemy } from './labSystem';
import { CH1_TOTAL_FLOORS } from '../../content/dungeon/ch1Floors';
import { ENEMIES } from '../../content/enemies';
import { AIHost, EnemyEntity, stepEnemyBrain } from '../ai/brains';
import { createEffectContext, InputState } from '../core/types';
import { LibraryRunState } from '../rpg/types';
import { StatusContainer } from '../stats/statusSystem';
import { GeneratedFloor, sampleWalkableNear } from '../world/dungeonGen';
import { applyFloorClearUnlocks } from '../rpg/progression';
import { dist, SimContext } from './simContext';
import { getTrapEnemySpeedFactor } from './skillSystem';

/**
 * Chapter 1 Old Library 8-Floor Linear Dungeon Director:
 * - Linear West -> East traversal across corridors & bookshelf alcoves
 * - Encounters trigger in segments as player moves forward
 * - Clearing all segments on a floor unlocks the East Staircase (+ Checkpoint/Extraction Altar strictly on Floors 4 & 8)
 * - Mini-Boss (Catalog Manager) on Floor 4; 3-Phase Final Boss (Unfinished Grimoire) on Floor 8
 */
export function createLibraryRunState(floor: GeneratedFloor, startFloor: number): LibraryRunState {
  const def = floor.floorDef;
  const totalNonSummoned = def.segments.reduce((acc, s) => acc + s.spawns.length, 0);
  return {
    startFloor,
    currentFloor: def.floor,
    maxFloors: CH1_TOTAL_FLOORS,
    floorName: def.name,
    floorSubtitle: def.subtitle,
    segmentsTriggered: 0,
    segmentsTotal: def.segments.length,
    floorKills: 0,
    floorTargetKills: totalNonSummoned,
    floorCleared: false,
    hasExtractionPoint: def.hasExtractionPoint,
    stairsPos: { x: floor.stairsX, y: floor.stairsY },
    extractPos: floor.extractX !== null && floor.extractY !== null ? { x: floor.extractX, y: floor.extractY } : null,
    floorsClearedThisRun: [],
    tutorialHint: def.tutorialHint ?? null,
  };
}

export function resetRunStateForNextFloor(run: LibraryRunState, floor: GeneratedFloor): void {
  const def = floor.floorDef;
  const totalNonSummoned = def.segments.reduce((acc, s) => acc + s.spawns.length, 0);
  run.currentFloor = def.floor;
  run.floorName = def.name;
  run.floorSubtitle = def.subtitle;
  run.segmentsTriggered = 0;
  run.segmentsTotal = def.segments.length;
  run.floorKills = 0;
  run.floorTargetKills = totalNonSummoned;
  run.floorCleared = false;
  run.hasExtractionPoint = def.hasExtractionPoint;
  run.stairsPos = { x: floor.stairsX, y: floor.stairsY };
  run.extractPos = floor.extractX !== null && floor.extractY !== null ? { x: floor.extractX, y: floor.extractY } : null;
  run.tutorialHint = def.tutorialHint ?? null;
}

export function stepRoomProgression(ctx: SimContext, dt: number, input: InputState): void {
  const run = ctx.libraryRun;
  const floor = ctx.floor;
  if (!run || !floor) return;

  if (ctx.townInteractCd > 0) {
    ctx.townInteractCd = Math.max(0, ctx.townInteractCd - dt);
  }

  // 1. Trigger encounter segments linearly as player pushes East down the corridor
  for (const seg of floor.segments) {
    if (seg.triggered) continue;
    if (ctx.player.x >= seg.triggerX) {
      seg.triggered = true;
      run.segmentsTriggered += 1;
      const isBossSeg = seg.spawns.some((s) => ENEMIES[s.defId]?.isBoss);
      if (isBossSeg) {
        ctx.emit({ type: 'bgm', mode: 'boss' });
      }
      if (seg.bannerText) {
        ctx.emit({
          type: 'notice',
          text: seg.bannerText,
          kind: isBossSeg ? 'boss' : 'wave',
        });
      }
      for (const sp of seg.spawns) {
        const def = ENEMIES[sp.defId];
        ctx.spawnPortals.push({
          roomId: 0,
          defId: sp.defId,
          x: sp.x,
          y: sp.y,
          elite: Boolean(def?.isElite),
          timer: def?.isBoss ? 0.85 : 0.42,
          maxTimer: def?.isBoss ? 0.85 : 0.42,
          isBoss: Boolean(def?.isBoss),
          isSummoned: false,
          color: def?.isBoss ? 0xe63946 : def?.isElite ? 0xf97316 : 0xd9a441,
        });
      }
    }
  }

  // 2. Check if all segments triggered and all monsters defeated -> unlock Stairs (& Extraction on F4 / F8)!
  const allTriggered = run.segmentsTriggered >= run.segmentsTotal;
  const remaining = ctx.enemies.length + ctx.spawnPortals.length;

  if (!run.floorCleared && allTriggered && remaining === 0) {
    completeCurrentLibraryFloor(ctx);
  }

  // 3. Floor cleared: interact with East Stairs (descend or victory) or Extraction Altar (F4 / F8)
  if (run.floorCleared) {
    // Gently pull leftover nearby pickups toward player when standing near exit
    for (const pk of ctx.pickups) {
      if (dist(ctx.player.x, ctx.player.y, pk.x, pk.y) < 340) {
        const ang = Math.atan2(ctx.player.y - pk.y, ctx.player.x - pk.x);
        pk.x += Math.cos(ang) * 440 * dt;
        pk.y += Math.sin(ang) * 440 * dt;
      }
    }

    if (ctx.townInteractCd <= 0 && input.interactPressed) ctx.interactDungeonExit();
  }
}

export function completeCurrentLibraryFloor(ctx: SimContext): void {
  const run = ctx.libraryRun;
  const floor = ctx.floor;
  if (!run || !floor || run.floorCleared) return;

  run.floorCleared = true;
  if (!run.floorsClearedThisRun.includes(run.currentFloor)) {
    run.floorsClearedThisRun.push(run.currentFloor);
  }
  if (ctx.runLoot) {
    ctx.runLoot.floorsCleared = run.floorsClearedThisRun.length;
    ctx.runLoot.reachedFloor = Math.max(ctx.runLoot.reachedFloor, run.currentFloor);
  }

  if (floor.lab) {
    floor.lab.areas.length = 0;
    floor.lab.tide = 0;
  }
  // Clear residual hazards cleanly
  ctx.enemyProjs.releaseAll();
  ctx.zones.length = 0;

  // Persist the checkpoint even if the app closes before the player reaches the exit.
  {
    const unlocked = applyFloorClearUnlocks(ctx.profile, run.currentFloor, ctx.currentChapter.index);
    ctx.runLoot?.newlyUnlockedStartFloors.push(...unlocked);
    ctx.onProfileMutated?.();
  }

  ctx.emit({ type: 'sfx', name: 'room_clear' });
  ctx.emit({
    type: 'ring',
    x: floor.stairsX,
    y: floor.stairsY,
    radius: 140,
    color: run.currentFloor === CH1_TOTAL_FLOORS ? 0xf6dc8d : 0x66c7e8,
    life: 0.45,
  });

  ctx.bus.emit('OnRoomClear', {
    roomId: 0,
    isBossRoom: Boolean(floor.floorDef.isBossFloor || floor.floorDef.isMiniBossFloor),
    ctx: createEffectContext('floor_clear', ['primary'], 0),
  });

  if (run.currentFloor >= CH1_TOTAL_FLOORS) {
    ctx.emit({
      type: 'notice',
      text: ctx.currentChapter.index === 1 ? '古籍密室已肃清 · 已开放炼金实验楼，返回大厅可选择章节。' : '母液核心已击败 · 已解锁第 8 层直达，前往出口结算。',
      kind: 'boss',
    });
  } else if (run.hasExtractionPoint) {
    ctx.emit({
      type: 'notice',
      text: `第 ${run.currentFloor} 层存档点已打通！尽头已开启【下行楼梯 → 第 ${run.currentFloor + 1} 层】与【星辉撤离阵（100%带回收获并解锁 ${run.currentFloor} 层起点）】！`,
      kind: 'room',
    });
  } else {
    ctx.emit({
      type: 'notice',
      text: `第 ${run.currentFloor} 层已打通！前往尽头【下行楼梯】进入第 ${run.currentFloor + 1} 层！`,
      kind: 'room',
    });
  }
}

export function activateFloorStairs(ctx: SimContext): boolean {
  const run = ctx.libraryRun;
  if (!run || !run.floorCleared) return false;
  ctx.emit({ type: 'sfx', name: 'warp' });

  if (run.currentFloor >= CH1_TOTAL_FLOORS) {
    ctx.finalizeDungeonRun('victory');
    return true;
  }
  ctx.advanceToNextLibraryFloor();
  return true;
}

export function stepSpawnPortals(ctx: SimContext, dt: number): void {
  for (let i = ctx.spawnPortals.length - 1; i >= 0; i--) {
    const sp = ctx.spawnPortals[i];
    sp.timer -= dt;
    if (sp.timer <= 0) {
      materializeEnemy(ctx, sp.roomId, sp.defId, sp.x, sp.y, sp.elite, Boolean(sp.isSummoned), sp.small);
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
  elite: boolean,
  isSummoned = false,
  small = false
): void {
  const def = ENEMIES[defId] ?? ENEMIES.paper_imp;
  const wardMax = def.wardMax ?? 0;

  // Exact Chapter 1 benchmark monster stats (NO arbitrary HP/damage multipliers!)
  const enemy: EnemyEntity = {
    id: ctx.nextId(),
    defId: def.id,
    name: def.name,
    spriteKey: def.spriteKey,
    isBoss: Boolean(def.isBoss),
    isMiniBoss: Boolean(def.isMiniBoss),
    elite: Boolean(def.isElite || elite),
    isSummoned,
    roomId,
    x,
    y,
    prevX: x,
    prevY: y,
    kbX: 0,
    kbY: 0,
    radius: def.radius,
    scale: def.scale,
    color: def.bulletColor ?? 0xd9a441,
    hp: def.hp,
    maxHp: def.hp,
    ward: wardMax,
    wardMax,
    staggerTimer: 0,
    speed: def.speed,
    damage: def.damage,
    skillDamage: def.skillDamage ?? def.damage,
    xp: isSummoned ? 0 : def.xp,
    brain: def.brain,
    fireRate: def.fireRate ?? 2.0,
    projSpeed: 295,
    aiTimer: def.brain === 'ink_spitter' ? ctx.rng.range(0.6, 1.4) : 1.0,
    aiState: 'idle',
    aiSubTimer: 0,
    summonTimer: def.brain === 'mini_boss_catalog' ? 15.0 : 9.0,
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

  if (ctx.floor?.lab) {
    enemy.lab = { buff: 0, drink: 0, enraged: false, cycle: 0, trail: 0.4, targetX: x, targetY: y, small };
    if (small) {
      enemy.hp = enemy.maxHp = 65;
      enemy.radius = 11;
      enemy.scale *= 0.68;
      enemy.damage = 23;
    }
  }
  ctx.enemies.push(enemy);
  ctx.enemyGrid.insert(enemy);
  if (enemy.isBoss) ctx.activeBoss = enemy;
  ctx.emit({
    type: 'burst',
    x,
    y,
    color: enemy.isBoss ? 0xe63946 : enemy.elite ? 0xf97316 : 0xd9a441,
    count: enemy.isBoss ? 24 : 8,
    speed: 130,
  });
}

export function stepEnemies(ctx: SimContext, dt: number, aiHost: AIHost): void {
  const grid = ctx.floor!.grid;
  ctx.enemyGrid.clear();
  for (const e of ctx.enemies) {
    if (e.hp > 0) ctx.enemyGrid.insert(e);
  }

  const neighbours: EnemyEntity[] = [];
  for (const e of ctx.enemies) {
    if (e.hp <= 0) continue;
    e.animTimer += dt * 5;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 5);
    if (e.contactCd > 0) e.contactCd -= dt;

    // Ignite inherits weapon damage and can never critically strike.
    e.statuses.update(dt, (burnDmg) => {
      if (e.hp > 0 && burnDmg > 0) {
        ctx.damageEnemy(
          e,
          burnDmg,
          createEffectContext('sword_ignite', ['dot'], 0),
          false,
          e.x,
          e.y,
          0
        );
      }
    });
    if (e.hp <= 0) continue;
    if (e.statuses.has('burn') && Math.floor(e.animTimer*2) !== Math.floor((e.animTimer-dt*5)*2)) {
      ctx.emit({ type:'burst', x:e.x, y:e.y, count:3, speed:48, color:0xff7326 });
    }

    if (e.staggerTimer > 0) {
      e.staggerTimer = Math.max(0, e.staggerTimer - dt);
      if (e.staggerTimer <= 0 && e.wardMax > 0) {
        e.ward = e.wardMax;
      }
    }

    // Mini-Boss Catalog Manager: <=50% HP unlocks Paper Whirlwind (Phase 2)
    if (e.brain === 'mini_boss_catalog' && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      ctx.emit({ type: 'shake', mag: 7 });
      ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 160, color: 0x38bdf8, life: 0.4 });
      ctx.emit({ type: 'notice', text: '【半血解放】目录管理员解锁技能：纸页旋风环形弹幕！', kind: 'boss' });
    }

    // Final Boss Unfinished Grimoire: 3 Distinct Phases (100%->66.7%->33.3%)
    if (e.brain === 'boss_grimoire') {
      if (e.phase === 1 && e.hp <= e.maxHp * (2 / 3)) {
        e.phase = 2;
        ctx.emit({ type: 'shake', mag: 9 });
        ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 190, color: 0xf97316, life: 0.45 });
        ctx.emit({
          type: 'notice',
          text: '【二阶段】未完结古籍魔导书翻开禁页：书页刀刃红圈落点 + 召唤墨水喷吐者！',
          kind: 'boss',
        });
      } else if (e.phase === 2 && e.hp <= e.maxHp * (1 / 3)) {
        e.phase = 3;
        ctx.emit({ type: 'shake', mag: 12 });
        ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 240, color: 0xe63946, life: 0.55 });
        ctx.emit({
          type: 'notice',
          text: '【三阶段狂暴】攻速翻倍！全屏墨浪袭来，沿青色扇区躲避墨浪！',
          kind: 'boss',
        });
      }
    }

    const prevX = e.x;
    const prevY = e.y;
    const slowFactor = getTrapEnemySpeedFactor(ctx, e.x, e.y);
    // A well slows movement without stretching a fuse, a cast or its telegraph.
    if (e.lab) stepLabEnemy(ctx, e, dt, slowFactor);
    else stepEnemyBrain(e, dt * slowFactor, aiHost);
    if (ctx.state !== 'dungeon_playing') return;
    if (e.hp <= 0 || e.brain === 'boss_reactor') continue;

    let dx = e.x - prevX + e.kbX * dt;
    let dy = e.y - prevY + e.kbY * dt;

    // Integrate a 2 m ease-out independently of the chase velocity. The same
    // tile collision pass below clips it against bookcases and walls.
    const shock = e.shock;
    if (shock) {
      const before = shock.progress;
      shock.progress = Math.min(1, before + dt / 0.3);
      const fraction = (1 - before) ** 2 - (1 - shock.progress) ** 2;
      dx = shock.x * fraction;
      dy = shock.y * fraction;
      if (shock.progress >= 1 - 1e-8) e.shock = undefined;
    }
    // Keep the silhouettes of a swarm distinct. Never push a stationary caster
    // off the centre of its telegraph or move an actor through a shelf.
    if (!shock && !e.isBoss && e.aiState === 'idle') {
      for (const other of ctx.enemyGrid.queryRadius(prevX, prevY, e.radius + 44, neighbours)) {
        if (other === e || other.hp <= 0) continue;
        const ax = prevX - other.x, ay = prevY - other.y;
        const d = Math.hypot(ax, ay);
        const overlap = e.radius + other.radius - d;
        if (overlap <= 0) continue;
        const push = Math.min(dt * 90, overlap * 0.4);
        dx += d > 0.001 ? ax * push / d : (e.id < other.id ? -push : push);
        dy += d > 0.001 ? ay * push / d : 0;
      }
    }
    // Stop at contact, leaving enough overlap for normal melee hits.
    const px = prevX + dx - ctx.player.x, py = prevY + dy - ctx.player.y;
    const range = Math.hypot(px, py);
    const minRange = e.radius + ctx.player.radius - 4;
    if (range > 0.01 && range < minRange && ctx.player.dashTime <= 0 && e.aiState === 'idle') {
      const push = Math.min((minRange - range), dt * 220) / range;
      dx += px * push;
      dy += py * push;
    }
    e.kbX *= Math.pow(0.002, dt);
    e.kbY *= Math.pow(0.002, dt);

    const moved = grid.resolveCircleMove(prevX, prevY, dx, dy, e.radius);
    e.x = moved.x;
    e.y = moved.y;

    // Contact attack (Guard & Bosses use skills/telegraphs primarily, but contact still deals melee ATK)
    if (
      !e.lab && e.contactCd <= 0 &&
      e.brain !== 'bookshelf_guard' &&
      dist(e.x, e.y, ctx.player.x, ctx.player.y) < e.radius + ctx.player.radius - 2
    ) {
      e.contactCd = 0.75;
      ctx.damagePlayer(e.damage, e.name + ' · 近身攻击');
      if (ctx.state !== 'dungeon_playing') return;
    }
  }

  for (let i = ctx.enemies.length - 1; i >= 0; i--) {
    if (ctx.enemies[i].hp <= 0) {
      ctx.enemies.splice(i, 1);
    }
  }
}

export function spawnMinionNear(ctx: SimContext, roomId: number, defId: string, anchorX: number, anchorY: number): void {
  const floor = ctx.floor;
  if (!floor) return;
  const pt = sampleWalkableNear(floor, ctx.rng, anchorX, anchorY, 85, 220);
  ctx.spawnPortals.push({
    roomId,
    defId,
    x: pt.x,
    y: pt.y,
    elite: false,
    timer: 0.55,
    maxTimer: 0.55,
    isBoss: false,
    isSummoned: true,
    color: defId === 'ink_spitter' ? 0x6366f1 : 0x38bdf8,
  });
}
