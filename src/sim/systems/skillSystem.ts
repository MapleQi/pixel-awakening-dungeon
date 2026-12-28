import { getTacticalSkill, getUltimateSkill } from '../../content/skills/skills';
import { EnemyEntity } from '../ai/brains';
import { createEffectContext } from '../core/types';
import { clamp, dist, SimContext } from './simContext';

/**
 * Applies Arcane Ward (stagger bar) damage to Bosses.
 * Shattering the Ward interrupts any Boss windup/channel/sweep and exposes them
 * to +45% bonus damage for 3.5 seconds!
 */
export function applyBossWardDamage(ctx: SimContext, e: EnemyEntity, wardAmt: number): void {
  if (!e.isBoss || e.wardMax <= 0 || e.staggerTimer > 0 || e.hp <= 0 || wardAmt <= 0) return;
  e.ward = Math.max(0, e.ward - wardAmt);
  if (e.ward <= 0) {
    e.staggerTimer = 3.5;
    e.aiState = 'idle';
    e.aiSubTimer = 0;
    e.aiTimer = 1.2;
    ctx.emit({ type: 'hitstop', sec: 0.07 });
    ctx.emit({ type: 'shake', mag: 11 });
    ctx.emit({ type: 'sfx', name: 'crit' });
    ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 195, color: 0xf6dc8d, life: 0.45 });
    ctx.emit({ type: 'burst', x: e.x, y: e.y, color: 0xf6dc8d, count: 24, speed: 210 });
    ctx.emit({ type: 'text', x: e.x, y: e.y - e.radius - 22, text: '破韧！易伤 +45%', color: '#f6dc8d', size: 20 });
    ctx.emit({
      type: 'notice',
      text: `【破韧击破】${e.name} 陷入 3.5 秒虚弱破防态，趁机倾泻火力！`,
      kind: 'boss',
    });
  }
}

export function grantUltimateCharge(ctx: SimContext, amount: number): void {
  if (ctx.sceneMode !== 'dungeon' || ctx.state !== 'dungeon_playing') return;
  const before = ctx.player.ultCharge;
  ctx.player.ultCharge = Math.min(100, ctx.player.ultCharge + amount);
  if (before < 100 && ctx.player.ultCharge >= 100) {
    ctx.emit({ type: 'sfx', name: 'levelup' });
    ctx.emit({ type: 'ring', x: ctx.player.x, y: ctx.player.y, radius: 95, color: 0xf6dc8d, life: 0.35 });
    ctx.emit({ type: 'text', x: ctx.player.x, y: ctx.player.y - 36, text: '奥义就绪 [T]', color: '#f6dc8d', size: 15 });
  }
}

export function performTacticalSkill(ctx: SimContext): boolean {
  const p = ctx.player;
  if (ctx.sceneMode !== 'dungeon' || ctx.state !== 'dungeon_playing') return false;
  if (p.skillCd > 0) return false;

  const skill = getTacticalSkill(ctx.profile.activeSkillId);
  const insMult = 1 + ctx.profile.allocated.ins * 0.008;
  const baseDmg = ctx.build.stats.damage * insMult;

  p.skillCd = skill.cooldown;
  p.skillMaxCd = skill.cooldown;
  p.skillCastTimer = 0.32;

  if (skill.id === 'starfall_cleave') {
    const cleaveR = 190;
    const cleaveArc = 2.65;
    p.attackSwingTimer = 0.28;
    p.attackSwingDir = p.attackSwingDir > 0 ? -1 : 1;
    ctx.emit({ type: 'sfx', name: 'slash' });
    ctx.emit({ type: 'shake', mag: 7 });
    ctx.emit({
      type: 'slash',
      x: p.x,
      y: p.y,
      angle: p.aimAngle,
      radius: cleaveR,
      arc: cleaveArc,
      color: 0x66c7e8,
      life: 0.24,
    });
    ctx.emit({
      type: 'ring',
      x: p.x + Math.cos(p.aimAngle) * 75,
      y: p.y + Math.sin(p.aimAngle) * 75,
      radius: 120,
      color: 0xf6dc8d,
      life: 0.26,
    });

    const effectCtx = createEffectContext('skill_starfall_cleave', ['skill', 'slash'], 0.8);
    const nearby = ctx.enemyGrid.queryRadius(p.x, p.y, cleaveR + 30);
    for (const e of nearby) {
      if (e.hp <= 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > cleaveR + e.radius) continue;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(Math.atan2(Math.sin(ang - p.aimAngle), Math.cos(ang - p.aimAngle)));
      if (diff <= cleaveArc * 0.56 || d < 54) {
        ctx.damageEnemy(e, baseDmg * 2.6, effectCtx, true, p.x, p.y, skill.wardBreak);
        if (!e.isBoss) {
          e.kbX += Math.cos(ang) * 320;
          e.kbY += Math.sin(ang) * 320;
        }
      }
    }
    for (const c of ctx.crates) {
      if (c.hp > 0 && dist(p.x, p.y, c.x, c.y) <= cleaveR + c.radius) {
        ctx.damageCrate(c, baseDmg * 2);
      }
    }
    grantUltimateCharge(ctx, 8);
    return true;
  }

  if (skill.id === 'singularity_well') {
    const placeDist = 175;
    let wx = p.x + Math.cos(p.aimAngle) * placeDist;
    let wy = p.y + Math.sin(p.aimAngle) * placeDist;
    if (ctx.floor) {
      const safe = ctx.floor.grid.resolveCircleMove(p.x, p.y, wx - p.x, wy - p.y, 18);
      wx = safe.x;
      wy = safe.y;
    }
    ctx.gravityWells.push({
      id: ctx.nextId(),
      x: wx,
      y: wy,
      radius: 158,
      life: 3.2,
      maxLife: 3.2,
      tickCd: 0.05,
      damagePerTick: baseDmg * 0.58,
      wardPerTick: 6,
    });
    ctx.emit({ type: 'sfx', name: 'warp' });
    ctx.emit({ type: 'ring', x: wx, y: wy, radius: 158, color: 0xa855f7, life: 0.36 });
    ctx.emit({ type: 'burst', x: wx, y: wy, color: 0xa855f7, count: 16, speed: 150 });
    grantUltimateCharge(ctx, 7);
    return true;
  }

  if (skill.id === 'aegis_pulse') {
    const radius = 225;
    const shieldGain = ctx.build.stats.maxHp * 0.28;
    p.shield = Math.min(ctx.build.stats.maxHp * 0.75, p.shield + shieldGain);
    p.invulnTimer = Math.max(p.invulnTimer, 0.32);

    // Erase all enemy projectiles inside pulse radius!
    const epList = ctx.enemyProjs.activeList;
    let erased = 0;
    for (let i = epList.length - 1; i >= 0; i--) {
      const ep = epList[i];
      if (dist(p.x, p.y, ep.x, ep.y) <= radius) {
        ctx.emit({ type: 'burst', x: ep.x, y: ep.y, color: 0xf6dc8d, count: 3, speed: 70 });
        ctx.enemyProjs.releaseAt(i);
        erased += 1;
      }
    }

    ctx.emit({ type: 'sfx', name: 'heal' });
    ctx.emit({ type: 'shake', mag: 6 });
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius, color: 0xf1cf7a, life: 0.38 });
    ctx.emit({
      type: 'text',
      x: p.x,
      y: p.y - 34,
      text: erased > 0 ? `星盾反震 · 碎弹×${erased}` : `护盾 +${Math.round(shieldGain)}`,
      color: '#f6dc8d',
      size: 14,
    });

    const effectCtx = createEffectContext('skill_aegis_pulse', ['skill', 'explosion'], 0.65);
    const hits = ctx.enemyGrid.queryRadius(p.x, p.y, radius + 20);
    for (const e of hits) {
      if (e.hp <= 0) continue;
      if (dist(p.x, p.y, e.x, e.y) <= radius + e.radius) {
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        ctx.damageEnemy(e, baseDmg * 1.55, effectCtx, true, p.x, p.y, skill.wardBreak);
        if (!e.isBoss) {
          e.kbX += Math.cos(ang) * 380;
          e.kbY += Math.sin(ang) * 380;
        }
      }
    }
    grantUltimateCharge(ctx, 6 + Math.min(12, erased * 1.5));
    return true;
  }

  return false;
}

export function performUltimateSkill(ctx: SimContext): boolean {
  const p = ctx.player;
  if (ctx.sceneMode !== 'dungeon' || ctx.state !== 'dungeon_playing') return false;
  if (p.ultCharge < 100) return false;

  const ult = getUltimateSkill(ctx.profile.activeUltimateId);
  const insMult = 1 + ctx.profile.allocated.ins * 0.01;
  const baseDmg = ctx.build.stats.damage * insMult;

  p.ultCharge = 0;
  p.skillCastTimer = 0.48;
  p.invulnTimer = Math.max(p.invulnTimer, 0.65);

  ctx.emit({ type: 'sfx', name: 'ult' });
  ctx.emit({ type: 'shake', mag: 10 });
  ctx.emit({ type: 'zoom_pulse', amount: 0.06 });

  if (ult.id === 'astral_judgment') {
    const alive = ctx.enemies.filter((e) => e.hp > 0);
    const floor = ctx.floor;
    const totalPillars = 7;
    for (let i = 0; i < totalPillars; i++) {
      let tx = p.x + Math.cos((i / totalPillars) * Math.PI * 2) * 140;
      let ty = p.y + Math.sin((i / totalPillars) * Math.PI * 2) * 140;
      if (alive.length > 0) {
        const pick = alive[i % alive.length];
        tx = pick.x + ctx.rng.range(-24, 24);
        ty = pick.y + ctx.rng.range(-24, 24);
      } else if (floor) {
        tx = floor.arenaCenterX + ctx.rng.range(-180, 180);
        ty = floor.arenaCenterY + ctx.rng.range(-130, 130);
      }
      ctx.orbitalStrikes.push({
        id: ctx.nextId(),
        x: tx,
        y: ty,
        radius: 102,
        delay: 0.16 + i * 0.18,
        maxDelay: 0.16 + i * 0.18,
        damage: baseDmg * 2.25,
        wardBreak: 16,
      });
    }
    ctx.emit({ type: 'notice', text: '【终极奥义】星穹审判 · 轨道星陨降临！', kind: 'boss' });
    return true;
  }

  if (ult.id === 'chronos_domain') {
    p.chronosDomainTimer = 6.0;
    p.chronosDomainX = p.x;
    p.chronosDomainY = p.y;
    p.shield = Math.min(ctx.build.stats.maxHp * 0.75, p.shield + ctx.build.stats.maxHp * 0.2);
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius: 340, color: 0xf6dc8d, life: 0.55 });
    ctx.emit({ type: 'burst', x: p.x, y: p.y, color: 0x66c7e8, count: 28, speed: 220 });
    ctx.emit({
      type: 'notice',
      text: '【终极奥义】时律超载领域展开！敌军减速 50% · 攻速/暴击/冷却狂飙 6 秒！',
      kind: 'levelup',
    });
    // Immediate minor ward break pulse to Bosses inside domain
    for (const e of ctx.enemies) {
      if (e.hp > 0 && e.isBoss && dist(p.x, p.y, e.x, e.y) <= 360) {
        applyBossWardDamage(ctx, e, ult.wardBreak);
      }
    }
    return true;
  }

  return false;
}

export function stepActiveSkills(ctx: SimContext, dt: number): void {
  const p = ctx.player;
  const inChronos = p.chronosDomainTimer > 0;

  // Cooldown recovery (2x speed during Chronos Domain!)
  if (p.skillCd > 0) {
    p.skillCd = Math.max(0, p.skillCd - dt * (inChronos ? 2.0 : 1.0));
  }
  if (p.skillCastTimer > 0) {
    p.skillCastTimer = Math.max(0, p.skillCastTimer - dt);
  }
  if (p.attackSwingTimer > 0) {
    p.attackSwingTimer = Math.max(0, p.attackSwingTimer - dt);
  }
  if (p.chronosDomainTimer > 0) {
    p.chronosDomainTimer = Math.max(0, p.chronosDomainTimer - dt);
  }

  // Passive slight ultimate charge while enemies are alive
  if (ctx.enemies.length > 0 && p.ultCharge < 100) {
    p.ultCharge = Math.min(100, p.ultCharge + dt * 1.6);
  }

  // Step Gravity Wells (Singularity Well)
  for (let i = ctx.gravityWells.length - 1; i >= 0; i--) {
    const gw = ctx.gravityWells[i];
    gw.life -= dt;
    if (gw.life <= 0) {
      ctx.emit({ type: 'ring', x: gw.x, y: gw.y, radius: gw.radius * 0.9, color: 0xa855f7, life: 0.25 });
      ctx.gravityWells.splice(i, 1);
      continue;
    }

    // Continuous gentle gravity pull on enemies inside well
    const near = ctx.enemyGrid.queryRadius(gw.x, gw.y, gw.radius + 24);
    for (const e of near) {
      if (e.hp <= 0) continue;
      const d = dist(gw.x, gw.y, e.x, e.y);
      if (d <= gw.radius + e.radius && d > 16) {
        const pullAng = Math.atan2(gw.y - e.y, gw.x - e.x);
        const pullStrength = e.isBoss ? 36 : 165;
        const nextPos = ctx.floor
          ? ctx.floor.grid.resolveCircleMove(
              e.x,
              e.y,
              Math.cos(pullAng) * pullStrength * dt,
              Math.sin(pullAng) * pullStrength * dt,
              e.radius
            )
          : { x: e.x, y: e.y };
        e.x = nextPos.x;
        e.y = nextPos.y;
      }
    }

    gw.tickCd -= dt;
    if (gw.tickCd <= 0) {
      gw.tickCd = 0.4;
      ctx.emit({ type: 'ring', x: gw.x, y: gw.y, radius: gw.radius * 0.85, color: 0xa855f7, life: 0.22 });
      const effectCtx = createEffectContext('skill_singularity', ['skill', 'vortex'], 0.35);
      for (const e of near) {
        if (e.hp > 0 && dist(gw.x, gw.y, e.x, e.y) <= gw.radius + e.radius) {
          ctx.damageEnemy(e, gw.damagePerTick, effectCtx, false, gw.x, gw.y, gw.wardPerTick);
        }
      }
    }
  }

  // Step Orbital Strikes (Astral Judgment Ultimate)
  for (let i = ctx.orbitalStrikes.length - 1; i >= 0; i--) {
    const os = ctx.orbitalStrikes[i];
    os.delay -= dt;
    if (os.delay <= 0) {
      ctx.emit({ type: 'sfx', name: 'explosion' });
      ctx.emit({ type: 'shake', mag: 6 });
      ctx.emit({ type: 'beam', x1: os.x, y1: os.y - 340, x2: os.x, y2: os.y, width: 34, color: 0xf6dc8d, life: 0.24 });
      ctx.emit({ type: 'ring', x: os.x, y: os.y, radius: os.radius, color: 0x66c7e8, life: 0.32 });
      ctx.emit({ type: 'burst', x: os.x, y: os.y, color: 0xf6dc8d, count: 16, speed: 190 });

      const effectCtx = createEffectContext('ult_astral_judgment', ['ultimate', 'explosion'], 0.5);
      const hits = ctx.enemyGrid.queryRadius(os.x, os.y, os.radius + 32);
      for (const e of hits) {
        if (e.hp > 0 && dist(os.x, os.y, e.x, e.y) <= os.radius + e.radius) {
          ctx.damageEnemy(e, os.damage, effectCtx, true, os.x, os.y, os.wardBreak);
        }
      }
      ctx.orbitalStrikes.splice(i, 1);
    }
  }
}

export function getChronosEnemySpeedFactor(ctx: SimContext, x: number, y: number): number {
  const p = ctx.player;
  let factor = 1.0;
  if (p.chronosDomainTimer > 0 && dist(p.chronosDomainX, p.chronosDomainY, x, y) <= 355) {
    factor *= 0.5;
  }
  for (const gw of ctx.gravityWells) {
    if (dist(gw.x, gw.y, x, y) <= gw.radius) {
      factor *= 0.6;
      break;
    }
  }
  return clamp(factor, 0.35, 1.0);
}
