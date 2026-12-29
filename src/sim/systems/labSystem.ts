import type { EnemyEntity as Mob } from '../ai/brains';
import { createEffectContext } from '../core/types';
import { TILE_SIZE as T, TileType } from '../world/tileGrid';
import { dist, type SimContext as Sim } from './simContext';
import type { LabArea, LabEffect } from './labState';

const center = (n: number) => (n + 0.5) * T;
const offset = (angle: number, dir: number) => Math.abs(Math.atan2(Math.sin(angle - dir), Math.cos(angle - dir)));
const live = (e: Mob) => e.hp > 0;

// Telegraph and resolution are the same object, in simulation units. No renderer timer controls damage.
function area(s: Sim, kind: LabEffect, x: number, y: number, radius: number, delay: number, life: number,
  damage: number, source: string, caster?: Mob, angle = 0) {
  const a: LabArea = { kind, x, y, radius, angle, delay, windup: delay, life, duration: life, damage, source,
    tick: 0, originX: caster?.x ?? x, originY: caster?.y ?? y, owner: caster?.id };
  s.floor!.lab!.areas.push(a);
  return a;
}

function pool(s: Sim, x: number, y: number, r = 50, time = 3) {
  area(s, 'acid', x, y, r, 0, time, 20, '酸液池');
}

function spawn(s: Sim, id: string, x: number, y: number, small = false, summoned = true) {
  const grid = s.floor!.grid;
  if (summoned && !small && s.enemies.filter(e => live(e) && e.isSummoned).length +
    s.spawnPortals.filter(p => p.isSummoned).length >= 6) return;
  for (let n = 0; n <= 64; n++) {
    const tx = Math.floor(x / T) + (n ? Math.round(Math.cos(n * 2.4) * Math.sqrt(n) * 0.65) : 0);
    const ty = Math.floor(y / T) + (n ? Math.round(Math.sin(n * 2.4) * Math.sqrt(n) * 0.65) : 0);
    if (grid.get(tx,ty) !== TileType.FLOOR) continue;
    s.spawnPortals.push({ roomId: 0, defId: id, x: center(tx), y: center(ty), timer: 0.55, maxTimer: 0.55,
      isBoss: false, isSummoned: summoned, elite: false, small, color: id === 'volatile_flask' ? 0xe47d2e : 0x90ca49 });
    return;
  }
}

function breakTank(s: Sim, index: number) {
  const f = s.floor!, lab = f.lab!, prop = lab.layout.props[index];
  if (prop.kind !== 'tank' || lab.broken.has(index)) return;
  lab.broken.add(index);
  f.grid.set(prop.x, prop.y, TileType.FLOOR);
  lab.pathTarget = -1;
  const x = center(prop.x), y = center(prop.y);
  s.emit({ type: 'burst', x, y, color: 0xa9e7d7, count: 15, speed: 150 });
  // Each bank contains one specimen. Its companions are empty glass vessels.
  if (!lab.layout.props.some((p,i) => i !== index && p.x === prop.x && lab.broken.has(i))) {
    spawn(s, 'acid_slime', x, y, false, false);
    if (s.libraryRun) s.libraryRun.floorTargetKills++;
  }
}

export function labDeath(s: Sim, e: Mob) {
  if (!s.floor?.lab || !e.lab) return;
  if (e.brain === 'acid_slime') {
    pool(s, e.x, e.y, e.lab.small ? 27 : 46);
    if (!e.lab.small && !e.isSummoned && s.floor.floorIndex >= 5) {
      spawn(s, 'acid_slime', e.x - 24, e.y, true);
      spawn(s, 'acid_slime', e.x + 24, e.y, true);
    }
  }
  if (e.brain === 'volatile_flask' && !e.lab.detonated) pool(s, e.x, e.y);
  if (e.brain === 'alchemy_golem') {
    const lab = s.floor.lab;
    lab.areas = lab.areas.filter(a => a.owner !== e.id || (a.kind !== 'spray' && a.kind !== 'charge'));
  }
  if (e.isBoss) {
    // Keep live summons and their telegraphs until the player finishes the room.
    const lab = s.floor.lab;
    lab.areas = lab.areas.filter(a => a.owner !== e.id);
    lab.tide = 0;
  }
}

function explode(s: Sim, e: Mob) {
  if (!e.lab || e.lab.detonated || !live(e)) return;
  e.lab.detonated = true;
  e.hp = 0;
  const effect = createEffectContext('flask_blast', ['explosion'], 0);
  s.onEnemyKilled(e, effect);
  s.emit({ type: 'sfx', name: 'explosion' });
  s.emit({ type: 'ring', x: e.x, y: e.y, radius: 110, color: 0xff812b, life: 0.32 });
  s.emit({ type: 'burst', x: e.x, y: e.y, color: 0xff9324, count: 28, speed: 220 });
  if (dist(e.x,e.y,s.player.x,s.player.y) <= 110) s.damagePlayer(110, '爆裂药剂瓶 · 连锁爆炸');
  if (s.state !== 'dungeon_playing') return;
  for (const other of s.enemies) {
    if (!live(other) || dist(e.x,e.y,other.x,other.y) > 110 + other.radius) continue;
    if (other.brain === 'volatile_flask') {
      other.aiState = 'fuse';
      other.aiSubTimer = Math.min(other.aiSubTimer > 0 ? other.aiSubTimer : 1, 0.18);
    } else s.damageEnemy(other, 110, effect, false, e.x, e.y);
  }
}

function inside(a: LabArea, x: number, y: number) {
  const dx = x - a.x, dy = y - a.y;
  if (a.kind === 'tile') return Math.abs(dx) <= a.radius && Math.abs(dy) <= a.radius;
  if (a.kind === 'jet') return Math.abs(dx) <= 22 && dy * Math.sign(a.angle) >= 0 && Math.abs(dy) <= a.radius;
  if (a.kind === 'spray' || a.kind === 'smash') {
    if (offset(Math.atan2(dy, dx), a.angle) > Math.PI / 5) return false;
  }
  return Math.hypot(dx,dy) <= a.radius;
}

function resolveArea(s: Sim, a: LabArea) {
  const p = s.player;
  if (a.kind === 'purple') spawn(s, 'volatile_flask', a.x,a.y);
  if (a.kind === 'red') {
    for (const e of s.enemies) {
      if (live(e) && !e.isBoss && e.lab && e.id !== a.owner && inside(a,e.x,e.y)) {
        e.lab.buff = 6;
        s.emit({ type: 'ring', x: e.x, y: e.y, radius: 32, color: 0xdb3541, life: 0.35 });
      }
    }
  }
  if (a.kind === 'bell') {
    spawn(s, 'acid_slime', center(6),center(6));
    spawn(s, 'lab_apprentice', center(28),center(17));
  }
  if (a.kind === 'green') pool(s,a.x,a.y,a.radius,3);
  if (a.kind === 'green' || a.kind === 'tile' || a.kind === 'smash') {
    s.emit({ type: 'burst', x:a.x, y:a.y, color: a.kind === 'green' ? 0x8fd542 : 0xff9829, count: 12, speed: 150 });
  }
  if (a.damage && inside(a,p.x,p.y)) s.damagePlayer(a.damage, a.source);
}

export function stepLab(s: Sim, dt: number) {
  const f = s.floor!, lab = f.lab, p = s.player;
  if (!lab || s.libraryRun?.floorCleared) return;
  lab.time += dt;
  lab.acidCd -= dt;
  for (let i = 0; i < lab.layout.props.length; i++) {
    const prop = lab.layout.props[i];
    if (prop.kind === 'tank' && dist(center(prop.x),center(prop.y),p.x,p.y) < 92) breakTank(s,i);
  }
  lab.layout.vents.forEach(([x,y,dir],i) => {
    lab.ventTimers[i] -= dt;
    if (lab.ventTimers[i] > 0) return;
    lab.ventTimers[i] += 5;
    let length = 0;
    while (length < 10 && !f.grid.isSolidTile(x,y + dir*length)) length++;
    for (let j = 0; j < (f.floorIndex === 6 ? 3 : 1); j++) {
      area(s,'jet',center(x+j),center(y),Math.max(0, length - 1) * T,1+j*0.32,1.15,55,'管道 · 酸雾',undefined,dir);
    }
  });
  const boss = s.activeBoss;
  let inAcid = false;
  if (boss?.brain === 'boss_reactor' && live(boss)) {
    lab.tideTime += dt * (boss.phase === 3 ? 1.6 : 1);
    lab.tide = boss.phase === 1 ? 365 : 365 - (boss.phase === 3 ? 220 : 155) * (1 - Math.cos(lab.tideTime*Math.PI/5))/2;
    inAcid = lab.time >= 3 && dist(p.x,p.y,boss.x,boss.y) >= lab.tide;
    const d = Math.hypot(p.x - boss.x,p.y - boss.y);
    if (d < boss.radius + p.radius) {
      const angle = Math.atan2(p.y-boss.y, p.x-boss.x);
      p.x = boss.x + Math.cos(angle) * (boss.radius + p.radius);
      p.y = boss.y + Math.sin(angle) * (boss.radius + p.radius);
    }
  }
  for (let i = lab.areas.length - 1; i >= 0; i--) {
    const a = lab.areas[i];
    a.delay -= dt;
    if (a.delay > 1e-8) continue;
    if (a.kind === 'acid') inAcid ||= inside(a,p.x,p.y);
    else if ((a.tick -= dt) <= 1e-8) {
      a.tick += 1;
      resolveArea(s,a);
      if (s.state !== 'dungeon_playing') return;
    }
    a.life -= dt;
    if (a.life <= 1e-8) lab.areas.splice(i,1);
  }
  if (inAcid && lab.acidCd <= 1e-8) {
    lab.acidCd = 1;
    s.damagePlayer(20, '炼金实验楼 · 酸液');
  }
}

// One reverse breadth-first field per player tile. Chasers share it around solid laboratory furniture.
function chase(s: Sim, e: Mob, dt: number, speed = 1) {
  const grid = s.floor!.grid, lab = s.floor!.lab!, p = s.player;
  const cols = grid.cols, field = lab.pathField;
  const target = Math.floor(p.y/T)*cols + Math.floor(p.x/T);
  const deltas = [-1,1,-cols,cols];
  if (lab.pathTarget !== target) {
    lab.pathTarget = target;
    field.fill(-1);
    const queue = [target];
    field[target] = 0;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i];
      for (const d of deltas) {
        const n = at + d;
        if (field[n] !== -1 || grid.isSolidTile(n%cols, Math.floor(n/cols))) continue;
        field[n] = field[at]+1;
        queue.push(n);
      }
    }
  }
  const at = Math.floor(e.y/T)*cols + Math.floor(e.x/T);
  let x = p.x, y = p.y;
  if (field[at] > 2) {
    const next = deltas.map(d => at+d).filter(n => field[n] >= 0 && field[n] < field[at])
      .sort((a,b) => dist(center(a%cols),center(Math.floor(a/cols)),x,y) - dist(center(b%cols),center(Math.floor(b/cols)),x,y))[0];
    if (next != null) { x = center(next%cols); y = center(Math.floor(next/cols)); }
  }
  move(e,Math.atan2(y-e.y,x-e.x),dt,speed);
}

function move(e: Mob, angle: number, dt: number, speed = 1) {
  e.x += Math.cos(angle)*e.speed*speed*dt;
  e.y += Math.sin(angle)*e.speed*speed*dt;
}

function aim(s: Sim, e: Mob, kind: 'green' | 'purple' | 'red', x: number, y: number, delay = 0.95) {
  area(s,kind,x,y,kind === 'red' ? 115 : 54,delay,0.01,kind === 'green' ? 45 : 0,e.name+' · 药瓶',e);
  e.aiState = 'throw_' + kind;
  e.aiSubTimer = delay;
}

function buff(s: Sim,e: Mob) {
  const ally = s.enemies.filter(t => live(t) && t !== e && !t.isBoss && t.brain !== 'lab_buffer')
    .sort((a,b) => dist(a.x,a.y,e.x,e.y) - dist(b.x,b.y,e.x,e.y))[0];
  aim(s,e,'red',ally?.x ?? e.x,ally?.y ?? e.y);
}

function supervisor(s: Sim, e: Mob, dt: number, angle: number, d: number, speed: number) {
  const l = e.lab!, p = s.player;
  if (e.aiState === 'drink') {
    if (e.aiSubTimer <= 0) {
      l.enraged = true;
      e.aiState = 'idle';
      s.emit({ type: 'notice', text: '主管进入狂暴 · 移速与投掷频率提高', kind: 'boss' });
    }
    return;
  }
  if (l.drink < 3 && e.hp <= e.maxHp*(0.75 - l.drink*0.25)) {
    l.drink++;
    e.aiState = 'drink';
    e.aiSubTimer = 3;
    s.emit({ type: 'notice', text: '主管正在喝药 · 贴近后使用星辉冲击打断', kind: 'boss' });
    return;
  }
  if (e.aiSubTimer > 0) return;
  if ((e.summonTimer -= dt) <= 0) {
    e.summonTimer = 12;
    e.aiState = 'ring_bell';
    e.aiSubTimer = 1;
    area(s,'bell',e.x,e.y,84,1,0.01,0,'实验体召唤',e);
    return;
  }
  if (e.aiTimer <= 0) {
    const cast = l.cycle++ % 3;
    if (cast === 2) buff(s,e);
    else aim(s,e,cast ? 'purple' : 'green',p.x,p.y);
    e.aiTimer = 2.4;
  } else {
    e.aiState = 'idle';
    if (d > 270) chase(s,e,dt,speed);
    else move(e,angle + (d < 130 ? Math.PI : (l.cycle%2 ? 1 : -1)*Math.PI/2),dt,speed);
  }
}

function reactor(s: Sim, e: Mob, dt: number, angle: number, d: number) {
  const p = s.player, l = e.lab!;
  const phase = e.hp <= e.maxHp*0.4 ? 3 : e.hp <= e.maxHp*0.7 ? 2 : 1;
  if (phase !== e.phase) {
    e.phase = phase;
    s.emit({ type: 'notice', text: phase === 3 ? '核心暴露 · 受伤增加 30%，避开橙色格' : '酸液涨潮 · 引爆药剂瓶反击', kind: 'boss' });
  }
  if ((e.summonTimer -= dt) <= 0) {
    e.summonTimer = 9;
    for (let i = 0; i < 2; i++) {
      const dir = angle + (i === 0 ? 1.4 : -1.4);
      spawn(s,phase === 1 ? 'acid_slime' : phase === 3 && i === 1 ? 'lab_buffer' : 'volatile_flask',
        e.x+Math.cos(dir)*195,e.y+Math.sin(dir)*195);
    }
  }
  if (e.aiTimer > 0) return;
  e.aiTimer = phase === 3 ? 2.6 : 3.2;
  e.aiSubTimer = 1;
  e.aimAngle = angle;
  if (phase === 3) {
    e.aiState = 'reactor_grid';
    // The inner 118 units remain free of explosion tiles, even at high tide.
    const parity = l.cycle++ % 3;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      if ((i + j + 12) % 3 !== parity || Math.hypot(i,j)*80 < 175 || Math.hypot(i,j) > 4.6) continue;
      area(s,'tile',e.x+i*80,e.y+j*80,40,1,0.01,110,'母液核心 · 爆炸格',e);
    }
  } else if (d <= 166 && l.cycle++%2 === 0) {
    e.aiState = 'tentacle';
    area(s,'smash',e.x,e.y,185,1,0.01,110,'母液核心 · 触手拍击',e,angle);
  } else {
    e.aiState = 'reactor_rain';
    for (let i = -1; i <= 1; i++) {
      const x = p.x - Math.sin(angle)*i*110, y = p.y + Math.cos(angle)*i*110;
      if (!s.floor!.grid.isSolidWorld(x,y)) area(s,'green',x,y,49,1,0.01,45,'母液核心 · 酸液弹幕',e);
    }
  }
}

function golem(s: Sim, e: Mob, dt: number, angle: number, d: number) {
  const lab = s.floor!.lab!;
  if (e.aiState === 'charge') {
    const dx = Math.cos(e.aimAngle)*dt*410, dy = Math.sin(e.aimAngle)*dt*410;
    lab.layout.props.forEach((p,i) => {
      if (p.kind === 'tank' && dist(center(p.x),center(p.y),e.x+dx,e.y+dy) < 49) breakTank(s,i);
    });
    const probe = s.floor!.grid.resolveCircleMove(e.x,e.y,dx,dy,e.radius);
    if (d < e.radius + s.player.radius + 6) s.damagePlayer(110,'炼金傀儡 · 冲撞');
    if (Math.hypot(probe.x-e.x-dx,probe.y-e.y-dy) > 1 || e.aiSubTimer <= 0) {
      e.aiState = 'stunned';
      e.aiSubTimer = 1.8;
      e.aiTimer = 2.8;
      s.emit({ type: 'shake', mag: 5 });
    } else { e.x = probe.x; e.y = probe.y; }
    return;
  }
  if (e.aiSubTimer > 0) return;
  if (e.aiState === 'charge_ready') {
    e.aiState = 'charge'; e.aiSubTimer = 1; return;
  }
  if (e.aiTimer <= 0 && d < 385) {
    const spray = e.lab!.cycle++%2 === 0 && d < 220;
    e.aimAngle = angle;
    e.aiState = spray ? 'spray' : 'charge_ready';
    e.aiSubTimer = spray ? 3 : 1;
    area(s,spray ? 'spray' : 'charge',e.x,e.y,spray ? 215 : 410,1,spray ? 2 : 0.01,
      spray ? 55 : 0,'炼金傀儡 · 酸雾',e,angle);
    e.aiTimer = 4.5;
  } else { e.aiState = 'idle'; chase(s,e,dt); }
}

export function stepLabEnemy(s: Sim, e: Mob, dt: number, movementFactor = 1) {
  const l = e.lab!, p = s.player;
  const buffTime = Math.min(l.buff, dt);
  l.buff = Math.max(0, l.buff - dt);
  if (buffTime > 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * buffTime);
  const rate = buffTime > 0 || l.enraged ? 1.3 : 1;
  const speed = rate * movementFactor;
  const d = dist(p.x,p.y,e.x,e.y), angle = Math.atan2(p.y-e.y,p.x-e.x);
  e.facingLeft = p.x < e.x;
  e.aiTimer -= dt*rate;
  e.aiSubTimer = Math.max(0,e.aiSubTimer-dt);
  if (e.brain === 'boss_reactor') { reactor(s,e,dt,angle,d); return; }
  if (e.brain === 'lab_supervisor') { supervisor(s,e,dt,angle,d,speed); return; }
  if (e.brain === 'alchemy_golem') { golem(s,e,dt*speed,angle,d); return; }
  if (e.brain === 'volatile_flask') {
    if (e.aiState === 'fuse') {
      if (e.aiSubTimer <= 0) explode(s,e);
    } else if (d < 73) {
      e.aiState = 'fuse';
      e.aiSubTimer = 1;
    } else chase(s,e,dt,speed);
    return;
  }
  if (e.brain === 'acid_slime') {
    if ((l.trail -= dt) <= 0 && d > 43) { l.trail = 0.55; pool(s,e.x,e.y,21,1.4); }
    if (d < e.radius+p.radius+8 && e.aiTimer <= 0) {
      e.aiTimer = 1.2;
      s.damagePlayer(e.damage,e.name+' · 扑咬');
    } else if (d > 30) chase(s,e,dt, speed*(d < 90 ? 1.8 : 1));
    return;
  }
  if (e.aiSubTimer > 0) return;
  e.aiState = 'idle';
  if (d > 315) chase(s,e,dt,speed);
  else if (e.aiTimer <= 0) {
    if (e.brain === 'lab_buffer') { buff(s,e); e.aiTimer = 4; }
    else { aim(s,e,'green',p.x,p.y); e.aiTimer = 2.4; }
  } else if (d < 125) move(e,angle+Math.PI,dt,speed);
}
