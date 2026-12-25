import { ENEMIES } from '../../content/enemies';
import { AIHost, EnemyEntity, stepEnemyBrain } from '../ai/brains';
import { createEffectContext } from '../core/types';
import { StatusContainer } from '../stats/statusSystem';
import { DungeonRoom, findRoomContaining, setRoomGatesLocked } from '../world/dungeonGen';
import { spawnCreditOrb } from './lootSystem';
import { dist, SimContext } from './simContext';

/**
 * RoomDirector:
 * Manages dungeon room discovery, arcane gate locking, wave/boss spawning,
 * portal materialization, enemy AI stepping, and Boss phase transitions.
 */
export function stepRoomProgression(ctx: SimContext): void {
  const floor = ctx.floor!;
  const room = findRoomContaining(floor.rooms, ctx.player.x, ctx.player.y, 26);
  if (!room) return;

  ctx.currentRoomId = room.id;
  room.discovered = true;
  for (const nb of room.neighbors) {
    floor.rooms[nb].discovered = true;
  }

  if (room.state === 'unvisited' && (room.type === 'combat' || room.type === 'boss')) {
    room.state = 'locked';
    setRoomGatesLocked(floor.grid, room, true);
    if (room.type === 'boss') {
      ctx.emit({ type: 'bgm', mode: 'boss' });
      ctx.emit({
        type: 'notice',
        text: `警报 · ${ctx.currentChapter.bossName}：${ctx.currentChapter.bossIntroLine}`,
        kind: 'boss',
      });
      spawnBossForRoom(ctx, room);
    } else {
      ctx.emit({ type: 'notice', text: '异象结界启动！清除房间内怪物', kind: 'room' });
      spawnWaveForRoom(ctx, room);
    }
  }

  if (room.state === 'locked') {
    const remaining = ctx.getRoomEnemyCount(room.id) + ctx.spawnPortals.filter((s) => s.roomId === room.id).length;
    if (remaining === 0) {
      if (room.wavesSpawned < room.wavesTotal) {
        spawnWaveForRoom(ctx, room);
      } else {
        room.state = 'cleared';
        setRoomGatesLocked(floor.grid, room, false);
        ctx.emit({ type: 'sfx', name: 'room_clear' });
        ctx.bus.emit('OnRoomClear', {
          roomId: room.id,
          isBossRoom: room.type === 'boss',
          ctx: createEffectContext('room_clear', ['primary'], 0),
        });
        if (room.type !== 'boss') {
          ctx.emit({ type: 'notice', text: '房间肃清！结界已解除（可继续深入或安全撤离）', kind: 'room' });
          spawnCreditOrb(ctx, room.cx, room.cy, Math.round(12 * ctx.currentChapter.rewardMult[ctx.currentDifficulty]));
        }
      }
    }
  }
}

export function spawnWaveForRoom(ctx: SimContext, room: DungeonRoom): void {
  room.wavesSpawned += 1;
  const ch = ctx.currentChapter;
  const diff = ctx.currentDifficulty;
  const count = 4 + Math.min(3, ch.index) + (diff === 'nightmare' ? 2 : diff === 'elite' ? 1 : 0);

  for (let i = 0; i < count; i++) {
    const defId = ctx.rng.pick(ch.monsterPool);
    const isElite = i === 0 && (diff !== 'normal' || ctx.rng.chance(0.28));
    const sx = ctx.rng.range(room.x0 + 70, room.x1 - 70);
    const sy = ctx.rng.range(room.y0 + 70, room.y1 - 70);
    ctx.spawnPortals.push({
      roomId: room.id,
      defId,
      x: sx,
      y: sy,
      elite: isElite,
      timer: 0.72,
      maxTimer: 0.72,
      isBoss: false,
      color: isElite ? 0xfacc15 : ctx.currentBiome.accentGlow,
    });
  }
}

export function spawnBossForRoom(ctx: SimContext, room: DungeonRoom): void {
  room.wavesSpawned = 1;
  ctx.spawnPortals.push({
    roomId: room.id,
    defId: ctx.currentChapter.bossId,
    x: room.cx,
    y: room.cy,
    elite: false,
    timer: 1.05,
    maxTimer: 1.05,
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
  const hpMult = ch.enemyHpMult[diff] * (elite ? 1.85 : 1.0);
  const dmgMult = ch.enemyDmgMult[diff] * (elite ? 1.25 : 1.0);

  const enemy: EnemyEntity = {
    id: ctx.nextId(),
    defId: def.id,
    name: elite ? `精英·${def.name}` : def.name,
    spriteKey: def.spriteKey,
    isBoss: Boolean(def.isBoss),
    elite,
    roomId,
    x,
    y,
    kbX: 0,
    kbY: 0,
    radius: def.radius * (elite ? 1.15 : 1.0),
    scale: def.scale * (elite ? 1.15 : 1.0),
    color: def.bulletColor ?? ctx.currentBiome.accentGlow,
    hp: Math.round(def.hp * hpMult),
    maxHp: Math.round(def.hp * hpMult),
    speed: def.speed * (diff === 'nightmare' ? 1.12 : 1.0),
    damage: Math.round(def.damage * dmgMult),
    xp: Math.round(def.xp * ch.rewardMult[diff] * (elite ? 2.1 : 1.0)),
    credits: Math.round(def.credits * ch.rewardMult[diff] * (elite ? 2.2 : 1.0)),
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
  if (enemy.isBoss) ctx.activeBoss = enemy;
  ctx.emit({ type: 'burst', x, y, color: enemy.isBoss ? 0xf43f5e : 0x38bdf8, count: enemy.isBoss ? 24 : 10, speed: 140 });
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

    if (e.isBoss && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      ctx.emit({ type: 'shake', mag: 8 });
      ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 180, color: 0xf43f5e, life: 0.4 });
      ctx.emit({ type: 'notice', text: `【狂暴】${e.name} 进入二阶段！`, kind: 'boss' });
    }

    const prevX = e.x;
    const prevY = e.y;
    stepEnemyBrain(e, dt, aiHost);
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
  const room = ctx.floor?.rooms[roomId];
  if (!room) return;
  const sx = ctx.rng.range(room.x0 + 70, room.x1 - 70);
  const sy = ctx.rng.range(room.y0 + 70, room.y1 - 70);
  ctx.spawnPortals.push({
    roomId,
    defId,
    x: sx,
    y: sy,
    elite: false,
    timer: 0.6,
    maxTimer: 0.6,
    isBoss: false,
    color: 0x38bdf8,
  });
}
