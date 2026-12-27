import { resolveWeaponAttackDef } from '../../content/weapons/attackDefs';
import { createEffectContext } from '../core/types';
import { dist, SimContext } from './simContext';

function computeFanAngles(baseAngle: number, count: number, spreadRad: number): number[] {
  if (count <= 1) return [baseAngle];
  const out: number[] = [];
  const half = (count - 1) * 0.5;
  for (let i = 0; i < count; i++) {
    out.push(baseAngle + (i - half) * spreadRad);
  }
  return out;
}

/**
 * Data-driven Weapon Attack Executor:
 * Reads WeaponAttackDef (and optional weapon template overrides) to execute
 * melee sweeps, multi-burst fans, explosive mortars, homing orbs, or beams.
 */
export function performWeaponAttack(ctx: SimContext): void {
  const p = ctx.player;
  const wpnTemplateId = ctx.profile.equipped.weapon?.templateId;
  const def = resolveWeaponAttackDef(ctx.build.weaponArchetype, wpnTemplateId);
  const chronosAsMult = p.chronosDomainTimer > 0 ? 1.3 : 1.0;
  const atkSpd = Math.max(0.25, ctx.build.stats.attackSpeed * chronosAsMult);
  const baseDmg = ctx.build.stats.damage;
  const hasMulti = ctx.activeMechanics.has('mech_multishot');

  p.attackCounter += 1;
  p.recoil = def.recoil;
  p.muzzleFlash = 0.06;
  p.attackCd = def.baseCd / atkSpd;

  const isMelee = def.delivery === 'melee_wave';
  let comboIdx: 0 | 1 | 2 = 0;
  if (isMelee) {
    comboIdx = p.comboStep;
    p.comboStep = ((p.comboStep + 1) % 3) as 0 | 1 | 2;
    p.comboResetTimer = 0.88;
  }
  const isFinisher = isMelee && comboIdx === 2;
  const swingDur = Math.min(isFinisher ? 0.36 : 0.28, Math.max(0.22, p.attackCd * (isFinisher ? 1.05 : 0.92)));
  p.attackDuration = swingDur;
  p.attackSwingTimer = swingDur;
  p.attackSwingDir = comboIdx === 1 ? -1 : 1;

  // Tactile ARPG forward combat footwork step on every melee strike (stronger lunge on Hit 3 Finisher!)
  if (isMelee && p.dashTime <= 0) {
    const lungeSpd = isFinisher ? 260 : 155;
    p.lungeVx = Math.cos(p.aimAngle) * lungeSpd;
    p.lungeVy = Math.sin(p.aimAngle) * lungeSpd;
  }

  const effectCtx = createEffectContext(`weapon_${def.archetype}`, ['primary'], 1.0);
  ctx.emit({ type: 'sfx', name: isFinisher ? 'crit' : def.sfx });
  if (isFinisher) {
    ctx.emit({ type: 'shake', mag: 3.5 });
    ctx.emit({ type: 'hitstop', sec: 0.028 });
  } else if (def.shakeMag) {
    ctx.emit({ type: 'shake', mag: def.shakeMag });
  }

  const totalCount = def.baseCount + (hasMulti ? def.multishotBonus : 0);
  const vis = ctx.build.visualLoadout;
  const useCustomColor = vis.weaponRarity !== 'common' || vis.weaponTier >= 4;
  const attackColor = useCustomColor ? vis.weaponAccentColor : def.color;

  if (def.delivery === 'melee_wave') {
    const finMult = isFinisher ? 1.38 : comboIdx === 1 ? 1.06 : 1.0;
    const slashRadius = (hasMulti ? (def.meleeMultiRadius ?? 148) : (def.meleeRadius ?? 126)) * (isFinisher ? 1.18 : 1.0);
    const slashArc = (hasMulti ? (def.meleeMultiArc ?? 2.45) : (def.meleeArc ?? 1.95)) * (isFinisher ? 1.18 : 1.0);
    ctx.emit({
      type: 'slash',
      x: p.x,
      y: p.y,
      angle: p.aimAngle,
      radius: slashRadius,
      arc: slashArc,
      color: isFinisher ? 0xf6dc8d : attackColor,
      life: isFinisher ? 0.21 : 0.16,
    });

    const nearby = ctx.enemyGrid.queryRadius(p.x, p.y, slashRadius + 24);
    for (const e of nearby) {
      if (e.hp <= 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > slashRadius + e.radius) continue;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(Math.atan2(Math.sin(ang - p.aimAngle), Math.cos(ang - p.aimAngle)));
      if (diff <= slashArc * 0.55 || d < 40) {
        ctx.damageEnemy(
          e,
          baseDmg * def.damageMult * finMult,
          createEffectContext(def.archetype, ['primary', 'slash'], 1.0),
          true,
          p.x,
          p.y,
          isFinisher ? 8 : 4
        );
      }
    }
    for (const c of ctx.crates) {
      if (c.hp <= 0) continue;
      if (dist(p.x, p.y, c.x, c.y) <= slashRadius + c.radius) {
        ctx.damageCrate(c, baseDmg);
      }
    }

    const waveAngles = computeFanAngles(p.aimAngle, totalCount, def.spreadRad);
    const waveDmg = baseDmg * (def.waveDamageMult ?? 0.65);
    for (const wa of waveAngles) {
      ctx.spawnPlayerProj(
        p.x + Math.cos(wa) * 20,
        p.y + Math.sin(wa) * 20,
        wa,
        def.speed,
        waveDmg,
        def.projShape,
        useCustomColor ? attackColor : (def.waveColor ?? def.color),
        def.pierce,
        def.radius,
        def.explosiveRadius,
        effectCtx,
        def.life,
        def.homing
      );
    }
  } else if (def.delivery === 'beam') {
    const beamAngles = computeFanAngles(p.aimAngle, totalCount, def.spreadRad);
    const dmg = baseDmg * (hasMulti && def.multishotDmgMult ? def.multishotDmgMult : def.damageMult);
    for (const ang of beamAngles) {
      ctx.firePiercingBeam(ang, dmg, attackColor, effectCtx);
    }
  } else {
    // projectile_fan, mortar_blast, homing_orb
    const angles = computeFanAngles(p.aimAngle, totalCount, def.spreadRad);
    const spd = def.useStatProjSpeed ? ctx.build.stats.projectileSpeed : def.speed;
    const dmg = baseDmg * (hasMulti && def.multishotDmgMult ? def.multishotDmgMult : def.damageMult);
    const muzzleDist = def.delivery === 'mortar_blast' ? 22 : 20;
    for (const rawAng of angles) {
      const ang = def.jitterRad ? rawAng + ctx.rng.range(-def.jitterRad, def.jitterRad) : rawAng;
      ctx.spawnPlayerProj(
        p.x + Math.cos(ang) * muzzleDist,
        p.y + Math.sin(ang) * muzzleDist,
        ang,
        spd,
        dmg,
        def.projShape,
        attackColor,
        def.pierce,
        def.radius,
        def.explosiveRadius,
        effectCtx,
        def.life,
        def.homing
      );
    }
  }

  ctx.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx: effectCtx });
}
