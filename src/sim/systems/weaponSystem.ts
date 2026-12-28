import { resolveWeaponAttackDef } from '../../content/weapons/attackDefs';
import { createEffectContext } from '../core/types';
import { dist, SimContext } from './simContext';

export function startGunReload(ctx: SimContext): boolean {
  const p = ctx.player;
  if (ctx.build.weaponArchetype !== 'gun') return false;
  const def = resolveWeaponAttackDef('gun');
  const magSize = def.magSize ?? 12;
  if (p.reloadTimer > 0 || p.ammo >= magSize) return false;
  p.reloadTimer = def.reloadSec ?? 1.2;
  p.reloadDuration = def.reloadSec ?? 1.2;
  ctx.emit({ type: 'sfx', name: 'pickup' });
  ctx.emit({ type: 'text', x: p.x, y: p.y - 30, text: '换弹中…', color: '#78c6ff', size: 13 });
  return true;
}

/**
 * Exact Chapter 1 3-Weapon Attack Executor:
 * 1. 剑 (sword): 30 base dmg, 1.2/s, fan arc melee + Flame Ignite (5/s for 3s)
 * 2. 枪 (gun): 12 base dmg, 3.0/s, non-piercing bullet, 12-round mag, 1.2s reload (moveable, cannot shoot)
 * 3. 法杖 (staff): 55 base dmg, 0.65/s, AoE explosion; 20 mana cost (100 max, 10/s regen)
 */
export function performWeaponAttack(ctx: SimContext): void {
  const p = ctx.player;
  const archetype = ctx.build.weaponArchetype;
  const def = resolveWeaponAttackDef(archetype);
  const chronosAsMult = p.chronosDomainTimer > 0 ? 1.3 : 1.0;
  const atkSpd = Math.max(0.25, ctx.build.stats.attackSpeed * chronosAsMult);
  const baseDmg = ctx.build.stats.damage;

  // Gun magazine & reload gate (movable while reloading, cannot fire!)
  if (def.delivery === 'gun_shot') {
    if (p.reloadTimer > 0) return;
    if (p.ammo <= 0) {
      startGunReload(ctx);
      return;
    }
  }

  // Staff mana cost gate (20 mana per cast)
  if (def.delivery === 'staff_blast') {
    const cost = def.manaCost ?? 20;
    if (p.mana < cost) {
      if (p.manaWarnCd <= 0) {
        p.manaWarnCd = 0.7;
        ctx.emit({ type: 'text', x: p.x, y: p.y - 30, text: '蓝量不足', color: '#93c5fd', size: 13 });
      }
      return;
    }
    p.mana = Math.max(0, p.mana - cost);
  }

  p.attackCounter += 1;
  p.recoil = def.recoil;
  p.muzzleFlash = 0.06;
  p.attackCd = def.baseCd / atkSpd;

  const isMelee = def.delivery === 'melee_fan';
  let comboIdx: 0 | 1 | 2 = 0;
  if (isMelee) {
    comboIdx = p.comboStep;
    p.comboStep = ((p.comboStep + 1) % 3) as 0 | 1 | 2;
    p.comboResetTimer = 1.1;
  }
  const swingDur = Math.min(0.32, Math.max(0.2, p.attackCd * 0.65));
  p.attackDuration = swingDur;
  p.attackSwingTimer = swingDur;
  p.attackSwingDir = comboIdx === 1 ? -1 : 1;
  p.lungeVx = 0;
  p.lungeVy = 0;

  const effectCtx = createEffectContext(`weapon_${def.archetype}`, ['primary'], 1.0);
  ctx.emit({ type: 'sfx', name: def.sfx });
  if (def.shakeMag) {
    ctx.emit({ type: 'shake', mag: def.shakeMag });
  }

  if (def.delivery === 'melee_fan') {
    // 剑: Exact baseDmg per slash in fan arc + Flame Ignite 5/s for 3s!
    const slashRadius = def.meleeRadius ?? 124;
    const slashArc = def.meleeArc ?? 1.95;
    ctx.emit({
      type: 'slash',
      x: p.x,
      y: p.y,
      angle: p.aimAngle,
      radius: slashRadius,
      arc: slashArc,
      color: 0xf97316,
      life: 0.18,
    });

    const nearby = ctx.enemyGrid.queryRadius(p.x, p.y, slashRadius + 28);
    for (const e of nearby) {
      if (e.hp <= 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > slashRadius + e.radius) continue;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(Math.atan2(Math.sin(ang - p.aimAngle), Math.cos(ang - p.aimAngle)));
      if (diff <= slashArc * 0.55 || d < 42) {
        ctx.damageEnemy(
          e,
          baseDmg,
          createEffectContext('weapon_sword', ['primary', 'slash'], 1.0),
          true,
          p.x,
          p.y,
          6
        );
        // Apply Flame Ignite: 5 dmg/sec for 3 seconds!
        if (e.hp > 0 && def.burnDmgPerSec && def.burnDurationSec) {
          e.statuses.apply('burn', def.burnDurationSec, def.burnDmgPerSec, 1);
          ctx.emit({ type: 'burst', x: e.x, y: e.y, color: 0xf97316, count: 5, speed: 95 });
        }
      }
    }
  } else if (def.delivery === 'gun_shot') {
    // 枪: Single non-piercing bullet, consumes 1 round; auto-reloads at 0
    p.ammo = Math.max(0, p.ammo - 1);
    ctx.spawnPlayerProj(
      p.x + Math.cos(p.aimAngle) * 20,
      p.y + Math.sin(p.aimAngle) * 20,
      p.aimAngle,
      def.speed,
      baseDmg,
      def.projShape,
      def.color,
      0, // Strictly non-piercing!
      def.radius,
      0,
      effectCtx,
      def.life,
      0
    );
    if (p.ammo <= 0) {
      startGunReload(ctx);
    }
  } else if (def.delivery === 'staff_blast') {
    // 法杖: Arcane orb that explodes in AoE on enemy/wall hit (single clean damage instance!)
    ctx.spawnPlayerProj(
      p.x + Math.cos(p.aimAngle) * 22,
      p.y + Math.sin(p.aimAngle) * 22,
      p.aimAngle,
      def.speed,
      baseDmg,
      def.projShape,
      def.color,
      0,
      def.radius,
      def.explosiveRadius,
      effectCtx,
      def.life,
      0
    );
  }

  ctx.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx: effectCtx });
}
