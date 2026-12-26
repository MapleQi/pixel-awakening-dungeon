import { EnemyEntity } from '../ai/brains';
import { childEffectContext, createEffectContext, EffectContext, ProjectileShape } from '../core/types';
import { LEECH_CAP_MAX_HP_RATIO } from '../rpg/buildCalculator';
import { computeArmorMitigation } from '../stats/statPipeline';
import { clamp, dist, SimContext } from './simContext';
import { applyBossWardDamage, getChronosEnemySpeedFactor, grantUltimateCharge } from './skillSystem';

/**
 * CombatSystem (V5 Anti-Collapse Balanced):
 * - Hyperbolic Armor DR (`armor / (armor + 120 + tier*45)`, hard cap 65%)
 * - Hard 12% MaxHP/sec Lifesteal Leech Budget (kills face-tank immortality!)
 * - Boss Arcane Ward break (+45% damage taken while staggered!)
 * - Trade-off Mechanic Rune triggers & Ultimate charge accumulation
 */
export function registerMechanicHooks(ctx: SimContext): void {
  ctx.bus.clear();
  ctx.soulOrbCount = ctx.activeMechanics.has('mech_soul_orbs') ? 3 : 0;

  if (ctx.activeMechanics.has('mech_chain_lightning')) {
    ctx.bus.register({
      id: 'rune_chain_lightning',
      sourceId: 'mech',
      event: 'OnHit',
      icdSec: 0.22,
      handler: (p) => {
        if (p.ctx.procCoeff <= 0 || !ctx.rng.chance(0.35)) return;
        const insMult = 1 + ctx.profile.allocated.ins * 0.015;
        triggerChainLightning(
          ctx,
          p.enemyId,
          ctx.build.stats.damage * 0.5 * insMult,
          3,
          childEffectContext(p.ctx, 'mech_chain_lightning', ['lightning'], 0)
        );
      },
    });
  }

  if (ctx.activeMechanics.has('mech_explosive_burst')) {
    ctx.bus.register({
      id: 'rune_explosive_kill',
      sourceId: 'mech',
      event: 'OnKill',
      icdSec: 0.12,
      handler: (p) => {
        triggerExplosion(
          ctx,
          p.x,
          p.y,
          92,
          ctx.build.stats.damage * 0.65,
          0xf97316,
          childEffectContext(p.ctx, 'mech_explosive_burst', ['explosion'], 0)
        );
      },
    });
    ctx.bus.register({
      id: 'rune_explosive_crit',
      sourceId: 'mech',
      event: 'OnCrit',
      icdSec: 0.45,
      handler: (p) => {
        triggerExplosion(
          ctx,
          p.x,
          p.y,
          80,
          ctx.build.stats.damage * 0.5,
          0xf97316,
          childEffectContext(p.ctx, 'mech_explosive_burst', ['explosion'], 0)
        );
      },
    });
  }

  if (ctx.activeMechanics.has('mech_crit_nova')) {
    ctx.bus.register({
      id: 'trait_crit_nova',
      sourceId: 'mech',
      event: 'OnCrit',
      icdSec: 0.65,
      handler: (p) => {
        triggerExplosion(
          ctx,
          p.x,
          p.y,
          96,
          ctx.build.stats.damage * 0.55,
          0x38bdf8,
          childEffectContext(p.ctx, 'mech_crit_nova', ['explosion'], 0)
        );
      },
    });
  }

  if (ctx.activeMechanics.has('mech_titan_thorns')) {
    ctx.bus.register({
      id: 'rune_titan_thorns',
      sourceId: 'mech',
      event: 'OnDamaged',
      icdSec: 0.75,
      handler: (p) => {
        ctx.player.shield = Math.min(ctx.build.stats.maxHp * 0.6, ctx.player.shield + ctx.build.stats.maxHp * 0.1);
        triggerExplosion(
          ctx,
          ctx.player.x,
          ctx.player.y,
          145,
          ctx.build.stats.maxHp * 0.24 + ctx.build.stats.damage * 0.65,
          0x10b981,
          childEffectContext(p.ctx, 'mech_titan_thorns', ['thorns'], 0)
        );
      },
    });
  }

  if (ctx.activeMechanics.has('mech_overclock')) {
    ctx.bus.register({
      id: 'rune_overclock_beam',
      sourceId: 'mech',
      event: 'OnAttack',
      icdSec: 0.35,
      handler: (p) => {
        if (p.attackIndex % 6 !== 0) return;
        firePiercingBeam(
          ctx,
          p.aimAngle,
          ctx.build.stats.damage * 1.15,
          0xfacc15,
          childEffectContext(p.ctx, 'mech_overclock', ['laser'], 0)
        );
      },
    });
  }

  if (ctx.activeMechanics.has('mech_dash_echo')) {
    ctx.bus.register({
      id: 'rune_dash_echo',
      sourceId: 'mech',
      event: 'OnDash',
      icdSec: 0.45,
      handler: (p) => {
        ctx.player.shield = Math.min(ctx.build.stats.maxHp * 0.65, ctx.player.shield + ctx.build.stats.maxHp * 0.12);
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2;
          spawnPlayerProj(
            ctx,
            p.startX,
            p.startY,
            ang,
            640,
            ctx.build.stats.damage * 0.6,
            'star_orb',
            0x818cf8,
            0,
            6.5,
            0,
            childEffectContext(p.ctx, 'mech_dash_echo', ['proc'], 0),
            1.1,
            4.5
          );
        }
      },
    });
  }
}

export function applyLeechHeal(ctx: SimContext, rawHeal: number): void {
  if (rawHeal <= 0) return;
  const allowed = Math.min(rawHeal, ctx.player.leechBudget);
  if (allowed <= 0.1) return;
  ctx.player.leechBudget = Math.max(0, ctx.player.leechBudget - allowed);
  healPlayer(ctx, allowed, true);
}

export function replenishLeechBudget(ctx: SimContext, dt: number): void {
  const maxPool = ctx.build.stats.maxHp * LEECH_CAP_MAX_HP_RATIO;
  ctx.player.leechBudget = Math.min(maxPool, ctx.player.leechBudget + maxPool * dt);
}

export function stepSoulOrbs(ctx: SimContext, dt: number): void {
  const p = ctx.player;
  p.orbPositions.length = 0;
  if (ctx.soulOrbCount <= 0) return;

  p.orbAngle += dt * 3.5;
  const orbR = 74;
  const orbDmg = ctx.build.stats.damage * (0.48 + ctx.profile.allocated.ins * 0.009);
  for (let i = 0; i < ctx.soulOrbCount; i++) {
    const ang = p.orbAngle + (i / ctx.soulOrbCount) * Math.PI * 2;
    const ox = p.x + Math.cos(ang) * orbR;
    const oy = p.y + Math.sin(ang) * orbR;
    p.orbPositions.push({ x: ox, y: oy, angle: ang });

    const hits = ctx.enemyGrid.queryRadius(ox, oy, 26);
    for (const e of hits) {
      if (e.hp <= 0 || e.orbHitCd > 0) continue;
      e.orbHitCd = 0.34;
      const dealt = damageEnemy(ctx, e, orbDmg, createEffectContext('mech_soul_orbs', ['orb'], 0.3), false, ox, oy);
      if (dealt > 0) applyLeechHeal(ctx, dealt * 0.1);
    }
  }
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
        triggerExplosion(
          ctx,
          pr.x,
          pr.y,
          pr.explosive,
          pr.damage * 0.78,
          pr.color,
          childEffectContext(pr.ctx, 'explosion', ['explosion'], 0)
        );
      }
      ctx.emit({ type: 'burst', x: pr.x, y: pr.y, color: pr.color, count: 4, speed: 90 });
      ctx.playerProjs.releaseAt(i);
      continue;
    }

    let consumed = false;
    for (const c of ctx.crates) {
      if (c.hp <= 0) continue;
      if (dist(pr.x, pr.y, c.x, c.y) < c.radius + pr.radius) {
        ctx.damageCrate(c, pr.damage);
        if (pr.pierce > 0) pr.pierce -= 1;
        else {
          consumed = true;
          break;
        }
      }
    }
    if (consumed) {
      ctx.playerProjs.releaseAt(i);
      continue;
    }

    const near = ctx.enemyGrid.queryRadius(pr.x, pr.y, pr.radius + 48);
    for (const e of near) {
      if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
      if (dist(pr.x, pr.y, e.x, e.y) <= e.radius + pr.radius) {
        pr.hitIds.add(e.id);
        damageEnemy(ctx, e, pr.damage, pr.ctx, true, pr.x, pr.y, pr.ctx.procCoeff > 0 ? 2 : 0);
        if (pr.explosive > 0) {
          triggerExplosion(
            ctx,
            pr.x,
            pr.y,
            pr.explosive,
            pr.damage * 0.68,
            pr.color,
            childEffectContext(pr.ctx, 'explosion', ['explosion'], 0)
          );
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
    const slowFactor = getChronosEnemySpeedFactor(ctx, ep.x, ep.y);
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
      damagePlayer(ctx, ep.damage);
      ctx.enemyProjs.releaseAt(i);
    }
  }
}

export function stepZones(ctx: SimContext, dt: number): void {
  for (let i = ctx.zones.length - 1; i >= 0; i--) {
    const z = ctx.zones[i];
    z.life -= dt;
    if (z.life <= 0) {
      ctx.emit({ type: 'ring', x: z.x, y: z.y, radius: z.radius, color: 0xf43f5e, life: 0.25 });
      ctx.emit({ type: 'sfx', name: 'explosion' });
      if (dist(z.x, z.y, ctx.player.x, ctx.player.y) <= z.radius + ctx.player.radius * 0.6) {
        damagePlayer(ctx, z.damage);
      }
      ctx.zones.splice(i, 1);
    }
  }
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
  const chronosCritBonus = ctx.player.chronosDomainTimer > 0 ? 0.18 : 0;
  const effCritChance = Math.min(0.9, ctx.build.stats.critChance + chronosCritBonus);
  const isCrit = canCrit && ctx.rng.chance(effCritChance);
  const staggerMult = e.staggerTimer > 0 ? 1.45 : 1.0;
  const dmg = Math.max(
    1,
    Math.round(rawDmg * (isCrit ? ctx.build.stats.critMult : 1) * staggerMult * ctx.rng.range(0.94, 1.06))
  );

  e.hp -= dmg;
  e.hitFlash = 0.08;
  e.squash = 0.26;
  if (!e.isBoss) {
    const ang = Math.atan2(e.y - srcY, e.x - srcX);
    e.kbX += Math.cos(ang) * 145;
    e.kbY += Math.sin(ang) * 145;
  }

  if (wardBreakAmt > 0) {
    applyBossWardDamage(ctx, e, wardBreakAmt);
  }

  if (dmg > ctx.profile.stats.highestHit) ctx.profile.stats.highestHit = dmg;
  ctx.emit({
    type: 'text',
    x: e.x + ctx.rng.range(-10, 10),
    y: e.y - e.radius - 6,
    text: isCrit ? `${dmg}!` : `${dmg}`,
    color: e.staggerTimer > 0 ? '#f6dc8d' : isCrit ? '#fde047' : '#f8fafc',
    size: isCrit ? 19 : 14,
  });
  ctx.emit({ type: 'sfx', name: isCrit ? 'crit' : 'hit' });

  // V5 Leech-Budgeted Lifesteal (hard capped at 12% MaxHP/sec!)
  if (ctx.build.stats.lifesteal > 0 && effectCtx.procCoeff > 0) {
    applyLeechHeal(ctx, dmg * ctx.build.stats.lifesteal * effectCtx.procCoeff);
  }

  // Ultimate charge on direct hits
  if (effectCtx.procCoeff > 0 && !effectCtx.tags.has('ultimate')) {
    grantUltimateCharge(ctx, 1.4 * effectCtx.procCoeff);
  }

  ctx.bus.emit('OnHit', { enemyId: e.id, damage: dmg, isCrit, x: e.x, y: e.y, ctx: effectCtx });
  if (isCrit) {
    ctx.bus.emit('OnCrit', { enemyId: e.id, damage: dmg, x: e.x, y: e.y, ctx: effectCtx });
  }

  if (e.hp <= 0) {
    if (!effectCtx.tags.has('ultimate')) {
      grantUltimateCharge(ctx, e.isBoss ? 25 : e.elite ? 10 : 4.5);
    }
    ctx.onEnemyKilled(e, effectCtx);
  }
  return dmg;
}

export function damagePlayer(ctx: SimContext, rawDmg: number): void {
  const p = ctx.player;
  if (p.invulnTimer > 0 || ctx.state !== 'dungeon_playing') return;

  const enemyTier = ctx.currentChapter.index + (ctx.spire?.abyssTier ?? 0);
  const armorDr = computeArmorMitigation(ctx.build.stats.armor, enemyTier);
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

  grantUltimateCharge(ctx, 5);
  ctx.emit({ type: 'sfx', name: 'hurt' });
  ctx.emit({ type: 'shake', mag: 7 });
  ctx.emit({ type: 'text', x: p.x, y: p.y - 26, text: `-${Math.round(finalDmg)}`, color: '#fb7185', size: 17 });
  ctx.bus.emit('OnDamaged', {
    rawDamage: rawDmg,
    finalDamage: finalDmg,
    absorbedByShield: absorbed,
    ctx: createEffectContext('player_hurt', ['thorns'], 0),
  });

  if (p.hp <= 0) {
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
  effectCtx: EffectContext
): void {
  ctx.emit({ type: 'ring', x, y, radius, color, life: 0.25 });
  ctx.emit({ type: 'burst', x, y, color, count: 14, speed: 180 });
  const hits = ctx.enemyGrid.queryRadius(x, y, radius);
  for (const e of hits) {
    if (e.hp > 0 && dist(x, y, e.x, e.y) <= radius + e.radius) {
      damageEnemy(ctx, e, dmg, effectCtx, false, x, y);
    }
  }
}

export function triggerChainLightning(
  ctx: SimContext,
  startEnemyId: number,
  dmg: number,
  jumps: number,
  effectCtx: EffectContext
): void {
  const start = ctx.enemies.find((e) => e.id === startEnemyId);
  if (!start) return;
  const hitIds = new Set<number>([start.id]);
  const pts: Array<{ x: number; y: number }> = [{ x: start.x, y: start.y }];
  let curX = start.x;
  let curY = start.y;
  for (let j = 0; j < jumps; j++) {
    const next = ctx.findNearestEnemy(curX, curY, 260, hitIds);
    if (!next) break;
    hitIds.add(next.id);
    pts.push({ x: next.x, y: next.y });
    damageEnemy(ctx, next, dmg, effectCtx, false, curX, curY);
    curX = next.x;
    curY = next.y;
  }
  if (pts.length >= 2) {
    ctx.emit({ type: 'lightning', points: pts, color: 0xa78bfa, life: 0.18 });
    ctx.emit({ type: 'sfx', name: 'lightning' });
  }
}

export function firePiercingBeam(
  ctx: SimContext,
  angle: number,
  dmg: number,
  color: number,
  effectCtx: EffectContext
): void {
  const grid = ctx.floor!.grid;
  const maxLen = 760;
  const step = 16;
  let ex = ctx.player.x;
  let ey = ctx.player.y;
  for (let d = 24; d <= maxLen; d += step) {
    const nx = ctx.player.x + Math.cos(angle) * d;
    const ny = ctx.player.y + Math.sin(angle) * d;
    if (grid.isSolidAtWorld(nx, ny)) break;
    ex = nx;
    ey = ny;
  }
  ctx.emit({ type: 'beam', x1: ctx.player.x, y1: ctx.player.y, x2: ex, y2: ey, width: 16, color, life: 0.18 });
  ctx.emit({ type: 'sfx', name: 'laser' });

  const dx = ex - ctx.player.x;
  const dy = ey - ctx.player.y;
  const lenSq = Math.max(1, dx * dx + dy * dy);
  for (const e of ctx.enemies.slice()) {
    if (e.hp <= 0) continue;
    const t = clamp(((e.x - ctx.player.x) * dx + (e.y - ctx.player.y) * dy) / lenSq, 0, 1);
    const px = ctx.player.x + dx * t;
    const py = ctx.player.y + dy * t;
    if (dist(px, py, e.x, e.y) <= e.radius + 16) {
      damageEnemy(ctx, e, dmg, effectCtx, true, ctx.player.x, ctx.player.y, 4);
    }
  }
}

export function spawnEnemyBeam(
  ctx: SimContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  color: number,
  damage: number
): void {
  const grid = ctx.floor?.grid;
  let ex = x2;
  let ey = y2;
  if (grid) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const maxLen = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 24; d <= maxLen; d += 18) {
      const nx = x1 + Math.cos(ang) * d;
      const ny = y1 + Math.sin(ang) * d;
      if (grid.isSolidAtWorld(nx, ny)) break;
      ex = nx;
      ey = ny;
    }
  }
  ctx.emit({ type: 'beam', x1, y1, x2: ex, y2: ey, width, color, life: 0.06 });

  const dx = ex - x1;
  const dy = ey - y1;
  const lenSq = Math.max(1, dx * dx + dy * dy);
  const t = clamp(((ctx.player.x - x1) * dx + (ctx.player.y - y1) * dy) / lenSq, 0, 1);
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  if (dist(px, py, ctx.player.x, ctx.player.y) <= width * 0.5 + ctx.player.radius - 2) {
    damagePlayer(ctx, damage);
  }
}

export function killBomber(ctx: SimContext, e: EnemyEntity): void {
  e.hp = 0;
  ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 74, color: 0x34d399, life: 0.25 });
  ctx.emit({ type: 'sfx', name: 'explosion' });
  if (dist(e.x, e.y, ctx.player.x, ctx.player.y) < 82) {
    damagePlayer(ctx, e.damage * 1.25);
  }
}
