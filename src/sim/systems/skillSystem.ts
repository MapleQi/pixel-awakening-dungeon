import {
  FIXED_SKILL_LIST,
  getSkillChapterMultiplier,
  getUltimateSkill,
  isFixedSkillUnlocked,
  isUltimateSkillUnlocked,
} from '../../content/skills/skills';
import { EnemyEntity } from '../ai/brains';
import { createEffectContext } from '../core/types';
import { TILE_SIZE } from '../world/tileGrid';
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
    ctx.emit({ type: 'hitstop', sec: 0.06 });
    ctx.emit({ type: 'shake', mag: 10 });
    ctx.emit({ type: 'sfx', name: 'crit' });
    ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 185, color: 0xf6dc8d, life: 0.45 });
    ctx.emit({ type: 'burst', x: e.x, y: e.y, color: 0xf6dc8d, count: 24, speed: 210 });
    ctx.emit({ type: 'text', x: e.x, y: e.y - e.radius - 22, text: '破韧！易伤 +45%', color: '#f6dc8d', size: 20 });
    ctx.emit({
      type: 'notice',
      text: `【破韧击破】${e.name} 陷入 3.5 秒虚弱破防态，趁机倾泻火力！`,
      kind: 'boss',
    });
  }
}

/**
 * Executes one of the 3 fixed progressive active skills (slot 0 / 1 / 2):
 * - Slot 0: 星辉冲击 (Ch.1 Mini-Boss unlock): radius 3m (120px), 80 dmg * chMult, knockback 2m (80px), CD 8s
 * - Slot 1: 引力陷阱 (Ch.2 unlock): 4m (160px) ahead, duration 3s, 20 dmg/s * chMult + pull, CD 12s
 * - Slot 2: 星辉狂暴 (Ch.4 unlock): 5s double attack speed & double damage, CD 20s
 */
export function performFixedSkill(ctx: SimContext, slotIdx: 0 | 1 | 2): boolean {
  const p = ctx.player;
  if (ctx.sceneMode !== 'dungeon' || ctx.state !== 'dungeon_playing') return false;
  const skill = FIXED_SKILL_LIST[slotIdx];
  if (!skill) return false;

  if (!isFixedSkillUnlocked(ctx.profile, skill.id)) {
    ctx.emit({
      type: 'notice',
      text: `【${skill.name}】未解锁：${skill.unlockHint}`,
      kind: 'wave',
    });
    return false;
  }

  if (p.skillCds[slotIdx] > 0) return false;

  const chMult = getSkillChapterMultiplier(ctx.currentChapter.index);
  p.skillCds[slotIdx] = skill.cooldown;
  p.skillCastTimer = 0.3;

  // Skill 1: 星辉冲击 — radius 3m (120px), damage 80 * chMult, knockback 2m (~80px displacement), CD 8s
  if (skill.id === 'starlight_shock') {
    const shockRadius = 3 * TILE_SIZE; // 3 meters = 120px
    const shockDmg = Math.round(80 * chMult);
    // With kb decay Math.pow(0.002, dt) (integral ~0.1609s), kb = 500 px/s yields ~80px (2.0 meters)!
    const knockbackVel = 2 * TILE_SIZE * 6.25;

    ctx.emit({ type: 'sfx', name: 'hit_skill' });
    ctx.emit({ type: 'shake', mag: 7.5 });
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius: shockRadius, color: 0x66c7e8, life: 0.34 });
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius: shockRadius * 0.65, color: 0xf6dc8d, life: 0.24 });
    ctx.emit({ type: 'burst', x: p.x, y: p.y, color: 0x66c7e8, count: 22, speed: 220 });

    const effectCtx = createEffectContext('skill_starlight_shock', ['skill', 'explosion'], 0.8);
    const nearby = ctx.enemyGrid.queryRadius(p.x, p.y, shockRadius + 36);
    for (const e of nearby) {
      if (e.hp <= 0) continue;
      if (dist(p.x, p.y, e.x, e.y) <= shockRadius + e.radius) {
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        ctx.damageEnemy(e, shockDmg, effectCtx, true, p.x, p.y, skill.wardBreak);
        if (!e.isBoss && e.hp > 0) {
          e.kbX += Math.cos(ang) * knockbackVel;
          e.kbY += Math.sin(ang) * knockbackVel;
        }
      }
    }
    return true;
  }

  // Skill 2: 引力陷阱 — 4m (160px) ahead, duration 3s, 20 dmg/s * chMult + pull, CD 12s
  if (skill.id === 'gravity_trap') {
    const placeDist = 4 * TILE_SIZE; // 4 meters = 160px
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
      radius: 3.5 * TILE_SIZE, // 140px pull radius
      life: 3.0,
      maxLife: 3.0,
      tickCd: 0.05,
      damagePerTick: 10 * chMult, // Ticks every 0.5s -> exact 20 * chMult per second!
      wardPerTick: 4,
    });
    ctx.emit({ type: 'sfx', name: 'warp' });
    ctx.emit({ type: 'ring', x: wx, y: wy, radius: 3.5 * TILE_SIZE, color: 0xa855f7, life: 0.36 });
    ctx.emit({ type: 'burst', x: wx, y: wy, color: 0xa855f7, count: 16, speed: 150 });
    return true;
  }

  // Skill 3: 星辉狂暴 — 5s double attack speed & double damage, CD 20s
  if (skill.id === 'starlight_frenzy') {
    p.frenzyTimer = 5.0;
    ctx.emit({ type: 'sfx', name: 'ult' });
    ctx.emit({ type: 'shake', mag: 6 });
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius: 135, color: 0xf7c954, life: 0.42 });
    ctx.emit({ type: 'burst', x: p.x, y: p.y, color: 0xf7c954, count: 24, speed: 185 });
    ctx.emit({ type: 'text', x: p.x, y: p.y - 38, text: '星辉狂暴 · 攻速伤害×2!', color: '#fde047', size: 17 });
    return true;
  }

  return false;
}

/**
 * Cooldown-based Ultimate Skills (45s CD, NO energy/charge bar!):
 * - 大招1 星穹审判 (Ch.1 Final Boss unlock): full-screen 300 dmg * chMult, CD 45s
 * - 大招2 星陨天罚 (Ch.4 unlock, pick 1-of-2): single meteor AoE 500 dmg * chMult + 3s burning ground, CD 45s
 */
export function performUltimateSkill(ctx: SimContext): boolean {
  const p = ctx.player;
  if (ctx.sceneMode !== 'dungeon' || ctx.state !== 'dungeon_playing') return false;

  const ult = getUltimateSkill(ctx.profile.activeUltimateId);
  if (!isUltimateSkillUnlocked(ctx.profile, ult.id)) {
    ctx.emit({
      type: 'notice',
      text: `【${ult.name}】未解锁：${ult.unlockHint}`,
      kind: 'boss',
    });
    return false;
  }

  if (p.ultCd > 0) return false;

  const chMult = getSkillChapterMultiplier(ctx.currentChapter.index);
  p.ultCd = ult.cooldown;
  p.ultMaxCd = ult.cooldown;
  p.skillCastTimer = 0.45;
  p.invulnTimer = Math.max(p.invulnTimer, 0.55);

  ctx.emit({ type: 'sfx', name: 'ult' });
  ctx.emit({ type: 'shake', mag: 11 });
  ctx.emit({ type: 'zoom_pulse', amount: 0.06 });

  // Ultimate 1: 星穹审判 — Full-screen 300 dmg * chMult
  if (ult.id === 'astral_judgment') {
    const ultDmg = Math.round(300 * chMult);
    const effectCtx = createEffectContext('ult_astral_judgment', ['ultimate', 'explosion'], 0.8);
    const alive = ctx.enemies.filter((e) => e.hp > 0);

    // Dramatic full-screen starlight pillars
    ctx.emit({ type: 'ring', x: p.x, y: p.y, radius: 420, color: 0xf6dc8d, life: 0.48 });
    for (const e of alive) {
      ctx.emit({
        type: 'beam',
        x1: e.x,
        y1: e.y - 340,
        x2: e.x,
        y2: e.y,
        width: 36,
        color: 0xf6dc8d,
        life: 0.34,
      });
      ctx.emit({ type: 'ring', x: e.x, y: e.y, radius: 92, color: 0x66c7e8, life: 0.32 });
      ctx.emit({ type: 'burst', x: e.x, y: e.y, color: 0xf6dc8d, count: 16, speed: 195 });
      ctx.damageEnemy(e, ultDmg, effectCtx, true, e.x, e.y, ult.wardBreak);
    }
    if (alive.length === 0) {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const bx = p.x + Math.cos(ang) * 180;
        const by = p.y + Math.sin(ang) * 150;
        ctx.emit({ type: 'beam', x1: bx, y1: by - 340, x2: bx, y2: by, width: 32, color: 0xf6dc8d, life: 0.32 });
        ctx.emit({ type: 'ring', x: bx, y: by, radius: 88, color: 0x66c7e8, life: 0.3 });
      }
    }
    ctx.emit({ type: 'sfx', name: 'explosion' });
    ctx.emit({ type: 'notice', text: `【大招 · 星穹审判】全屏星光轰击（${ultDmg} 伤害）！`, kind: 'boss' });
    return true;
  }

  // Ultimate 2: 星陨天罚 — Single massive meteor AoE 500 dmg * chMult + 3s burning ground
  if (ult.id === 'meteor_wrath') {
    const nearest = ctx.findNearestEnemy(p.x, p.y, 440);
    let tx = nearest ? nearest.x : p.x + Math.cos(p.aimAngle) * (4 * TILE_SIZE);
    let ty = nearest ? nearest.y : p.y + Math.sin(p.aimAngle) * (4 * TILE_SIZE);
    if (!nearest && ctx.floor) {
      const safe = ctx.floor.grid.resolveCircleMove(p.x, p.y, tx - p.x, ty - p.y, 20);
      tx = safe.x;
      ty = safe.y;
    }
    const meteorDmg = Math.round(500 * chMult);
    ctx.orbitalStrikes.push({
      id: ctx.nextId(),
      x: tx,
      y: ty,
      radius: 3.5 * TILE_SIZE, // 140px massive crater
      delay: 0.25,
      maxDelay: 0.25,
      damage: meteorDmg,
      wardBreak: ult.wardBreak,
      leavesBurningGround: true,
      burnGroundDuration: 3.0,
      burnGroundDps: Math.round(50 * chMult),
    });
    ctx.emit({ type: 'notice', text: `【大招 · 星陨天罚】巨型星陨降临（${meteorDmg} 伤害 + 3 秒灼烧地面）！`, kind: 'boss' });
    return true;
  }

  return false;
}

export function stepActiveSkills(ctx: SimContext, dt: number): void {
  const p = ctx.player;

  // Cooldown recovery for the 3 fixed skills & cooldown-based ultimate
  for (let i = 0; i < 3; i++) {
    if (p.skillCds[i] > 0) p.skillCds[i] = Math.max(0, p.skillCds[i] - dt);
  }
  if (p.ultCd > 0) p.ultCd = Math.max(0, p.ultCd - dt);
  if (p.frenzyTimer > 0) p.frenzyTimer = Math.max(0, p.frenzyTimer - dt);
  if (p.skillCastTimer > 0) p.skillCastTimer = Math.max(0, p.skillCastTimer - dt);
  if (p.attackSwingTimer > 0) p.attackSwingTimer = Math.max(0, p.attackSwingTimer - dt);
  if (p.hitstopEmitCd > 0) p.hitstopEmitCd = Math.max(0, p.hitstopEmitCd - dt);

  // Step Gravity Traps (Skill 2: 3s duration, pull + 20 dmg/s)
  for (let i = ctx.gravityWells.length - 1; i >= 0; i--) {
    const gw = ctx.gravityWells[i];
    gw.life -= dt;
    if (gw.life <= 0) {
      ctx.emit({ type: 'ring', x: gw.x, y: gw.y, radius: gw.radius * 0.9, color: 0xa855f7, life: 0.25 });
      ctx.gravityWells.splice(i, 1);
      continue;
    }

    const near = ctx.enemyGrid.queryRadius(gw.x, gw.y, gw.radius + 24);
    for (const e of near) {
      if (e.hp <= 0) continue;
      const d = dist(gw.x, gw.y, e.x, e.y);
      if (d <= gw.radius + e.radius && d > 14) {
        const pullAng = Math.atan2(gw.y - e.y, gw.x - e.x);
        const pullStrength = e.isBoss ? 42 : 175;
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
      gw.tickCd = 0.5;
      ctx.emit({ type: 'ring', x: gw.x, y: gw.y, radius: gw.radius * 0.85, color: 0xa855f7, life: 0.22 });
      const effectCtx = createEffectContext('skill_gravity_trap', ['skill', 'vortex'], 0.35);
      for (const e of near) {
        if (e.hp > 0 && dist(gw.x, gw.y, e.x, e.y) <= gw.radius + e.radius) {
          ctx.damageEnemy(e, gw.damagePerTick, effectCtx, false, gw.x, gw.y, gw.wardPerTick);
        }
      }
    }
  }

  // Step Meteor / Orbital Strikes (Ultimate 2 Meteor Wrath)
  for (let i = ctx.orbitalStrikes.length - 1; i >= 0; i--) {
    const os = ctx.orbitalStrikes[i];
    os.delay -= dt;
    if (os.delay <= 0) {
      ctx.emit({ type: 'sfx', name: 'explosion' });
      ctx.emit({ type: 'shake', mag: 11 });
      ctx.emit({ type: 'beam', x1: os.x, y1: os.y - 360, x2: os.x, y2: os.y, width: 48, color: 0xf97316, life: 0.3 });
      ctx.emit({ type: 'ring', x: os.x, y: os.y, radius: os.radius, color: 0xf97316, life: 0.4 });
      ctx.emit({ type: 'burst', x: os.x, y: os.y, color: 0xfbbf24, count: 32, speed: 230 });

      const effectCtx = createEffectContext('ult_meteor_wrath', ['ultimate', 'explosion'], 0.8);
      const hits = ctx.enemyGrid.queryRadius(os.x, os.y, os.radius + 36);
      for (const e of hits) {
        if (e.hp > 0 && dist(os.x, os.y, e.x, e.y) <= os.radius + e.radius) {
          ctx.damageEnemy(e, os.damage, effectCtx, true, os.x, os.y, os.wardBreak);
        }
      }

      if (os.leavesBurningGround) {
        ctx.burningGrounds.push({
          id: ctx.nextId(),
          x: os.x,
          y: os.y,
          radius: os.radius,
          life: os.burnGroundDuration ?? 3.0,
          maxLife: os.burnGroundDuration ?? 3.0,
          tickCd: 0.5,
          damagePerTick: Math.round((os.burnGroundDps ?? 50) * 0.5),
        });
      }
      ctx.orbitalStrikes.splice(i, 1);
    }
  }

  // Step Burning Ground Zones (Ultimate 2 Meteor Wrath 3s flame crater)
  for (let i = ctx.burningGrounds.length - 1; i >= 0; i--) {
    const bg = ctx.burningGrounds[i];
    bg.life -= dt;
    if (bg.life <= 0) {
      ctx.burningGrounds.splice(i, 1);
      continue;
    }
    bg.tickCd -= dt;
    if (bg.tickCd <= 0) {
      bg.tickCd = 0.5;
      ctx.emit({ type: 'burst', x: bg.x, y: bg.y, color: 0xf97316, count: 8, speed: 90 });
      const near = ctx.enemyGrid.queryRadius(bg.x, bg.y, bg.radius + 24);
      const effectCtx = createEffectContext('ult_meteor_burn', ['ultimate', 'dot'], 0);
      for (const e of near) {
        if (e.hp > 0 && dist(bg.x, bg.y, e.x, e.y) <= bg.radius + e.radius) {
          ctx.damageEnemy(e, bg.damagePerTick, effectCtx, false, bg.x, bg.y, 0);
        }
      }
    }
  }
}

export function getTrapEnemySpeedFactor(ctx: SimContext, x: number, y: number): number {
  let factor = 1.0;
  for (const gw of ctx.gravityWells) {
    if (dist(gw.x, gw.y, x, y) <= gw.radius) {
      factor *= 0.6;
      break;
    }
  }
  return clamp(factor, 0.35, 1.0);
}
