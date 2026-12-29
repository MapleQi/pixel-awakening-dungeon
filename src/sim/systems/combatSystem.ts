import { EnemyEntity } from '../ai/brains';
import { createEffectContext, EffectContext, ProjectileShape } from '../core/types';
import { computeArmorMitigation } from '../stats/statPipeline';
import { clamp, dist, SimContext } from './simContext';
import { applyBossWardDamage, getTrapEnemySpeedFactor } from './skillSystem';

/**
 * Clean Chapter 1 Combat System:
 * - Deterministic exact weapon hit values (Sword 20 + burn 5/s×3s, Gun 8 non-pierce, Staff 36 AoE)
 * - Staff explosion damages every enemy in blast radius cleanly ONCE
 * - Layered combat feel: ~0.03s hitstop, white flash, weapon-tuned knockback, weapon-layered hit SFX
 * - Hyperbolic Armor DR (`armor / (armor + 120 + tier*45)`)
 */
export function registerCombatHooks(ctx: SimContext): void {
  ctx.bus.clear();
}

export function spawnPlayerProj(
  ctx: SimContext,
  x: number,
  y: number,
  angle: number,
  speed: number,
  damage: number,
  shape: ProjectileShape,
  color: number,
  pierce: number,
  radius: number,
  explosive: number,
  effectCtx: EffectContext,
  life = 1.15,
  homing = 0
): void {
  const pr = ctx.playerProjs.acquire();
  pr.x = x;
  pr.y = y;
  pr.vx = Math.cos(angle) * speed;
  pr.vy = Math.sin(angle) * speed;
  pr.damage = damage;
  pr.shape = shape;
  pr.color = color;
  pr.pierce = pierce;
  pr.radius = radius;
  pr.explosive = explosive;
  pr.ctx = effectCtx;
  pr.life = life;
  pr.homing = homing;
  pr.hitIds.clear();
  pr.trail.length = 0;
}

export function stepPlayerProjectiles(ctx: SimContext, dt: number): void {
  const grid = ctx.floor!.grid;
  const list = ctx.playerProjs.activeList;
  for (let i = list.length - 1; i >= 0; i--) {
    const pr = list[i];
    pr.life -= dt;
    if (pr.life <= 0) {
      ctx.playerProjs.releaseAt(i);
      continue;
    }

    if (pr.homing > 0) {
      const tgt = ctx.findNearestEnemy(pr.x, pr.y, 380, pr.hitIds);
      if (tgt) {
        const curAng = Math.atan2(pr.vy, pr.vx);
        const wantAng = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
        const diff = Math.atan2(Math.sin(wantAng - curAng), Math.cos(wantAng - curAng));
        const spd = Math.hypot(pr.vx, pr.vy);
        const nextAng = curAng + clamp(diff, -pr.homing * dt, pr.homing * dt);
        pr.vx = Math.cos(nextAng) * spd;
        pr.vy = Math.sin(nextAng) * spd;
      }
    }

    pr.trail.push({ x: pr.x, y: pr.y });
    if (pr.trail.length > 5) pr.trail.shift();

    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    if (grid.isSolidAtWorld(pr.x, pr.y)) {
      if (pr.explosive > 0) {
        triggerExplosion(ctx, pr.x, pr.y, pr.explosive, pr.damage, pr.color, pr.ctx, true);
      }
      ctx.emit({ type: 'burst', x: pr.x, y: pr.y, color: pr.color, count: 4, speed: 90 });
      ctx.playerProjs.releaseAt(i);
      continue;
    }

    const near = ctx.enemyGrid.queryRadius(pr.x, pr.y, pr.radius + 48);
    for (const e of near) {
      if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
      if (dist(pr.x, pr.y, e.x, e.y) <= e.radius + pr.radius) {
        pr.hitIds.add(e.id);
        if (pr.explosive > 0) {
          // Staff AoE Explosion: single clean damage application to every enemy inside blast radius!
          triggerExplosion(ctx, pr.x, pr.y, pr.explosive, pr.damage, pr.color, pr.ctx, true, 6);
        } else {
          damageEnemy(ctx, e, pr.damage, pr.ctx, true, pr.x, pr.y, pr.ctx.procCoeff > 0 ? 2 : 0);
        }
        if (pr.pierce > 0) {
          pr.pierce -= 1;
        } else {
          ctx.playerProjs.releaseAt(i);
          break;
        }
      }
    }
  }
}

export function stepEnemyProjectiles(ctx: SimContext, dt: number): void {
  const grid = ctx.floor!.grid;
  const list = ctx.enemyProjs.activeList;
  for (let i = list.length - 1; i >= 0; i--) {
    const ep = list[i];
    const slowFactor = getTrapEnemySpeedFactor(ctx, ep.x, ep.y);
    ep.life -= dt * slowFactor;
    if (ep.life <= 0) {
      ctx.enemyProjs.releaseAt(i);
      continue;
    }
    ep.x += ep.vx * dt * slowFactor;
    ep.y += ep.vy * dt * slowFactor;
    if (grid.isSolidAtWorld(ep.x, ep.y)) {
      ctx.enemyProjs.releaseAt(i);
      continue;
    }
    if (dist(ep.x, ep.y, ctx.player.x, ctx.player.y) < ep.radius + ctx.player.radius - 2) {
      damagePlayer(ctx, ep.damage, ep.source);
      ctx.enemyProjs.releaseAt(i);
    }
  }
}

export function stepZones(ctx: SimContext, dt: number): void {
  for (let i = ctx.zones.length - 1; i >= 0; i--) {
    const z = ctx.zones[i];
    z.life -= dt;
    if (z.life <= 0) {
      if (z.kind === 'enemy_bomb') {
        ctx.emit({ type: 'ring', x: z.x, y: z.y, radius: z.radius, color: 0xf43f5e, life: 0.28 });
        ctx.emit({ type: 'burst', x: z.x, y: z.y, color: 0xff6b4a, count: 16, speed: 175 });
        ctx.emit({ type: 'shake', mag: 4.2 });
        ctx.emit({ type: 'sfx', name: 'explosion' });
        if (dist(z.x, z.y, ctx.player.x, ctx.player.y) <= z.radius + ctx.player.radius * 0.55) {
          damagePlayer(ctx, z.damage, z.source);
        }
      }
      ctx.zones.splice(i, 1);
    }
  }
}

function resolveHitSfxForSource(sourceId: string): string {
  if (sourceId === 'weapon_sword') return 'hit_sword';
  if (sourceId === 'weapon_gun') return 'hit_gun';
  if (sourceId === 'weapon_staff') return 'hit_staff';
  if (sourceId.startsWith('skill_') || sourceId.startsWith('ult_')) return 'hit_skill';
  return 'hit';
}

function resolveKnockbackForSource(sourceId: string): number {
  if (sourceId === 'skill_starlight_shock') return 0; // Skill supplies its own 2 m impulse.
  if (sourceId === 'weapon_sword') return 175;
  if (sourceId === 'weapon_gun') return 95;
  if (sourceId === 'weapon_staff') return 210;
  return 135;
}

export function damageEnemy(
  ctx: SimContext,
  e: EnemyEntity,
  rawDmg: number,
  effectCtx: EffectContext,
  canCrit: boolean,
  srcX: number,
  srcY: number,
  wardBreakAmt = 0
): number {
  if (e.hp <= 0) return 0;
  const isDot = effectCtx.tags.has('dot');
  const effCritChance = Math.min(0.8, ctx.build.stats.critChance);
  const isCrit = canCrit && !isDot && ctx.rng.chance(effCritChance);
  const staggerMult = e.staggerTimer > 0 && !isDot ? 1.45 : 1.0;
  const exposed = e.brain === 'boss_reactor' && e.hp <= e.maxHp * 0.4 ? 1.3 : 1;
  const dmg = Math.max(1, isDot ? rawDmg * exposed : Math.round(rawDmg * (isCrit ? ctx.build.stats.critMult : 1) * staggerMult * exposed));
  if (e.brain === 'lab_supervisor' && e.aiState === 'drink' && effectCtx.sourceId === 'skill_starlight_shock') {
    e.aiState = 'idle';
    e.aiSubTimer = 0;
    if (e.lab) e.lab.enraged = false;
    ctx.emit({ type: 'notice', text: '星辉冲击打断了狂暴药剂！', kind: 'boss' });
  }

  e.hp -= dmg;
  e.hitFlash = isDot ? 0.04 : 0.1;
  if (!isDot) e.squash = 0.28;
  if (!e.isBoss && !isDot && !effectCtx.tags.has('vortex')) {
    const ang = Math.atan2(e.y - srcY, e.x - srcX);
    const kb = resolveKnockbackForSource(effectCtx.sourceId);
    e.kbX += Math.cos(ang) * kb;
    e.kbY += Math.sin(ang) * kb;
  }

  // Crisp ~0.03s hitstop on direct hits (rate-limited so rapid fire & multi-hits never stall gameplay!)
  if (!isDot && !effectCtx.tags.has('vortex') && ctx.player.hitstopEmitCd <= 0) {
    const stopSec = isCrit ? 0.036 : effectCtx.sourceId === 'weapon_gun' ? 0.024 : 0.03;
    ctx.emit({ type: 'hitstop', sec: stopSec });
    ctx.player.hitstopEmitCd = effectCtx.sourceId === 'weapon_gun' ? 0.16 : 0.11;
  }

  if (wardBreakAmt > 0) {
    applyBossWardDamage(ctx, e, wardBreakAmt);
  }

  if (dmg > ctx.profile.stats.highestHit) ctx.profile.stats.highestHit = dmg;
  ctx.emit({
    type: 'text',
    x: e.x + ctx.rng.range(-8, 8),
    y: e.y - e.radius - 6,
    text: isDot ? `灼烧${Number(dmg.toFixed(1))}` : isCrit ? `${dmg}!` : `${dmg}`,
    color: isDot ? '#fb923c' : e.staggerTimer > 0 ? '#f6dc8d' : isCrit ? '#fde047' : '#f8fafc',
    size: isCrit ? 21 : isDot ? 13 : 15,
  });

  if (!isDot) {
    const layerSfx = resolveHitSfxForSource(effectCtx.sourceId);
    ctx.emit({ type: 'sfx', name: layerSfx });
    if (isCrit) {
      ctx.emit({ type: 'sfx', name: 'crit' });
    }
  }

  ctx.bus.emit('OnHit', { enemyId: e.id, damage: dmg, isCrit, x: e.x, y: e.y, ctx: effectCtx });
  if (isCrit) {
    ctx.bus.emit('OnCrit', { enemyId: e.id, damage: dmg, x: e.x, y: e.y, ctx: effectCtx });
  }

  if (e.hp <= 0) {
    ctx.onEnemyKilled(e, effectCtx);
  }
  return dmg;
}

export function damagePlayer(ctx: SimContext, rawDmg: number, source = '异象攻击'): void {
  const p = ctx.player;
  if (p.invulnTimer > 0 || ctx.state !== 'dungeon_playing') return;

  const armorDr = computeArmorMitigation(ctx.build.stats.armor, ctx.currentChapter.index);
  const afterArmor = Math.max(1, rawDmg * (1 - armorDr));
  let absorbed = 0;
  let finalDmg = afterArmor;
  if (p.shield > 0) {
    absorbed = Math.min(p.shield, finalDmg);
    p.shield -= absorbed;
    finalDmg -= absorbed;
  }
  p.hp = Math.max(0, p.hp - finalDmg);
  p.invulnTimer = 0.54;
  p.hurtFlash = 0.16;

  ctx.emit({ type: 'sfx', name: 'hurt' });
  ctx.emit({ type: 'shake', mag: 7 });
  ctx.emit({ type: 'text', x: p.x, y: p.y - 26, text: `-${Math.round(finalDmg)}`, color: '#fb7185', size: 17 });
  ctx.bus.emit('OnDamaged', {
    rawDamage: rawDmg,
    finalDamage: finalDmg,
    absorbedByShield: absorbed,
    ctx: createEffectContext('player_hurt', [], 0),
  });

  if (p.hp <= 0) {
    if (ctx.runLoot) ctx.runLoot.fatalHit = { source, damage: Math.ceil(finalDmg) };
    ctx.finalizeDungeonRun('defeat');
  }
}

export function healPlayer(ctx: SimContext, amount: number, silent = false): void {
  if (amount <= 0) return;
  const before = ctx.player.hp;
  ctx.player.hp = Math.min(ctx.build.stats.maxHp, ctx.player.hp + amount);
  const actual = ctx.player.hp - before;
  if (!silent && actual >= 1) {
    ctx.emit({
      type: 'text',
      x: ctx.player.x,
      y: ctx.player.y - 24,
      text: `+${Math.round(actual)}`,
      color: '#4ade80',
      size: 15,
    });
  }
}

export function triggerExplosion(
  ctx: SimContext,
  x: number,
  y: number,
  radius: number,
  dmg: number,
  color: number,
  effectCtx: EffectContext,
  canCrit = false,
  wardBreakAmt = 0
): void {
  ctx.emit({ type: 'ring', x, y, radius, color, life: 0.28 });
  ctx.emit({ type: 'burst', x, y, color, count: 16, speed: 185 });
  ctx.emit({ type: 'sfx', name: 'explosion' });
  const hits = ctx.enemyGrid.queryRadius(x, y, radius);
  for (const e of hits) {
    if (e.hp > 0 && dist(x, y, e.x, e.y) <= radius + e.radius) {
      damageEnemy(ctx, e, dmg, effectCtx, canCrit, x, y, wardBreakAmt);
    }
  }
}
