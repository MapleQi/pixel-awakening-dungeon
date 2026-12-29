import { equippedSwordArt, swordStrike } from '../../content/weapons/swordArts';
import { TILE_SIZE } from '../world/tileGrid';
import { resolveWeaponAttackDef } from '../../content/weapons/attackDefs';
import { createEffectContext } from '../core/types';
import { dist, SimContext } from './simContext';

/**
 * Steps the Staff's raise-and-charge energy orb windup and launches the explosive orb on release.
 */
export function stepStaffCharge(ctx: SimContext, dt: number): void {
  const p = ctx.player;
  if (!p.staffChargePending) return;
  p.staffChargeTimer -= dt;
  if (p.staffChargeTimer > 0) return;

  p.staffChargePending = false;
  p.staffChargeTimer = 0;

  const def = resolveWeaponAttackDef('staff');
  const frenzyMult = p.frenzyTimer > 0 ? 2.0 : 1.0;
  const baseDmg = ctx.build.stats.damage * frenzyMult;
  const effectCtx = createEffectContext('weapon_staff', ['primary'], 1.0);

  p.recoil = def.recoil;
  p.muzzleFlash = 0.08;
  ctx.emit({ type: 'sfx', name: 'explosion' });
  ctx.emit({
    type: 'burst',
    x: p.x + Math.cos(p.aimAngle) * 26,
    y: p.y + Math.sin(p.aimAngle) * 26,
    color: 0xc084fc,
    count: 9,
    speed: 135,
  });

  ctx.spawnPlayerProj(
    p.x + Math.cos(p.aimAngle) * 24,
    p.y + Math.sin(p.aimAngle) * 24,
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
  ctx.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx: effectCtx });
}

/**
 * Exact 3-Weapon Attack Executor (all ~36 base DPS, distinct tactile feel):
 * 1. 剑 (sword): 20 base dmg, 1.8/s, wide alternating L/R fan arc, sword trail, slight forward step + Flame Ignite (25% ATK/s for 3s)
 * 2. 枪 (gun): 8 base dmg, 4.5/s, non-piercing rapid fire, muzzle flash + recoil, NO reload
 * 3. 法杖 (staff): 36 base dmg, 1.0/s, raise staff & charge orb windup -> AoE explosion, NO mana cost
 */
export function performWeaponAttack(ctx: SimContext): void {
  const p = ctx.player;
  const archetype = ctx.build.weaponArchetype;
  const def = resolveWeaponAttackDef(archetype);
  const frenzyMult = p.frenzyTimer > 0 ? 2.0 : 1.0;
  const atkSpd = Math.max(0.25, ctx.build.stats.attackSpeed * frenzyMult);
  const baseDmg = ctx.build.stats.damage * frenzyMult;

  p.attackCounter += 1;
  // Carry only the fractional fixed step into the next shot during sustained fire.
  const strike = swordStrike(equippedSwordArt(ctx.profile), p.attackCounter, def.attacksPerSec * atkSpd);
  p.attackCd = (archetype === 'sword' ? strike.seconds : def.baseCd / atkSpd) + Math.min(0, p.attackCd);

  const isMelee = def.delivery === 'melee_fan';
  if (isMelee) {
    // Strictly alternate wide L/R slash arcs on every swing!
    p.attackSwingDir = strike.heavy ? (p.attackCounter % 3 === 2 ? -1 : 1) : p.attackCounter % 2 === 1 ? 1 : -1;
    p.comboStep = strike.slam ? 3 : p.attackSwingDir === 1 ? 1 : 2;
    p.comboResetTimer = 1.1;
  }

  const swingDur =
    def.delivery === 'staff_blast'
      ? Math.min(0.42, Math.max(0.26, p.attackCd * 0.55))
      : Math.min(0.3, Math.max(0.18, p.attackCd * 0.72));
  p.attackDuration = isMelee && (strike.heavy || strike.spin) ? strike.seconds : swingDur;
  p.attackSwingTimer = p.attackDuration;

  if (def.delivery === 'melee_fan') {
    if (strike.slam) {
      p.slam = { delay: strike.seconds * 0.42, angle: p.aimAngle, rate: def.attacksPerSec * atkSpd, damage: baseDmg };
      return;
    }
    p.recoil = def.recoil;
    p.muzzleFlash = 0.05;
    // Tactile subtle forward step along aim direction (~6-8px net micro-step)
    p.lungeVx = Math.cos(p.aimAngle) * 135;
    p.lungeVy = Math.sin(p.aimAngle) * 135;

    ctx.emit({ type: 'sfx', name: def.sfx });
    if (def.shakeMag) ctx.emit({ type: 'shake', mag: def.shakeMag });

    resolveSwordStrike(ctx, strike, baseDmg);
    return;
  }

  if (def.delivery === 'gun_shot') {
    p.recoil = def.recoil;
    p.muzzleFlash = 0.065;
    p.lungeVx = 0;
    p.lungeVy = 0;

    ctx.emit({ type: 'sfx', name: def.sfx });
    if (def.shakeMag) ctx.emit({ type: 'shake', mag: def.shakeMag });

    const mx = p.x + Math.cos(p.aimAngle) * 24;
    const my = p.y + Math.sin(p.aimAngle) * 24;
    ctx.emit({ type: 'burst', x: mx, y: my, color: 0xfde047, count: 4, speed: 140 });

    const effectCtx = createEffectContext('weapon_gun', ['primary'], 1.0);
    ctx.spawnPlayerProj(
      mx,
      my,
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
    ctx.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx: effectCtx });
    return;
  }

  if (def.delivery === 'staff_blast') {
    // Staff: raise overhead and condense glowing arcane orb before releasing!
    p.lungeVx = 0;
    p.lungeVy = 0;
    const windup = Math.max(0.08, (def.castWindupSec ?? 0.16) / Math.min(2.0, atkSpd));
    p.staffChargeDuration = windup;
    p.staffChargeTimer = windup;
    p.staffChargePending = true;
    ctx.emit({ type: 'sfx', name: def.sfx });
    ctx.emit({
      type: 'burst',
      x: p.x + Math.cos(p.aimAngle) * 16,
      y: p.y + Math.sin(p.aimAngle) * 16,
      color: 0xa78bfa,
      count: 6,
      speed: 75,
    });
  }
}

function resolveSwordStrike(ctx: SimContext, strike: ReturnType<typeof swordStrike>, baseDmg: number) {
  const p = ctx.player, def = resolveWeaponAttackDef('sword');
  const slashRadius = strike.metres * TILE_SIZE;
  const slashArc = strike.arc;
  const slash = { type: 'slash' as const, x: p.x, y: p.y, angle: p.aimAngle, radius: slashRadius,
    arc: slashArc, color: strike.colour, life: strike.dual ? 0.14 : 0.21, dir: p.attackSwingDir };
  ctx.emit(slash);
  if (strike.dual) ctx.emit({ ...slash, angle: p.aimAngle - p.attackSwingDir * 0.18,
    radius: slashRadius * 0.82, color: 0x549fcc, life: 0.21 });
  if (strike.spin) {
    p.lungeVx = p.lungeVy = 0;
    ctx.emit({ type: 'ring', x:p.x, y:p.y, radius:slashRadius*0.65, color:strike.colour, life:strike.seconds });
  }
  if (strike.slam) {
    const x=p.x+Math.cos(p.aimAngle)*slashRadius, y=p.y+Math.sin(p.aimAngle)*slashRadius;
    ctx.emit({ type: 'sfx', name: 'explosion' });
    ctx.emit({ type: 'shake', mag: 6 });
    ctx.emit({ type: 'hitstop', sec: 0.065 });
    ctx.emit({ type: 'burst', x,y,color:0xbf905a,count:24,speed:170 });
    ctx.emit({ type: 'ring', x,y,radius:85,life:0.36,color:0xffbd65 });
    ctx.emit({ type: 'lightning', points:[{x:p.x,y:p.y},{x:(p.x+x)/2+9,y:(p.y+y)/2-6},{x,y}],color:0xffdc86,life:0.36 });
  }
  const effectCtx = createEffectContext('weapon_sword', ['primary', 'slash'], 1);
  for (const e of ctx.enemyGrid.queryRadius(p.x, p.y, slashRadius + 72)) {
    if (e.hp <= 0 || dist(p.x,p.y,e.x,e.y) > slashRadius + e.radius) continue;
    const ang = Math.atan2(e.y-p.y,e.x-p.x);
    const diff = Math.abs(Math.atan2(Math.sin(ang-p.aimAngle),Math.cos(ang-p.aimAngle)));
    if (diff > slashArc * 0.5 + 1e-9) continue;
    ctx.damageEnemy(e, baseDmg*strike.ratio, effectCtx, true, p.x,p.y,5);
    if (e.hp > 0 && strike.ignite) {
      e.statuses.apply('burn',def.burnDurationSec!,baseDmg*def.burnRatio!,1);
      ctx.emit({ type: 'burst', x:e.x,y:e.y,color:0xf97316,count:6,speed:110 });
    }
    if (e.hp > 0 && !e.isBoss && strike.slam) {
      e.kbX=e.kbY=0;
      e.shock={x:Math.cos(ang)*2*TILE_SIZE,y:Math.sin(ang)*2*TILE_SIZE,progress:0};
    }
  }
  ctx.bus.emit('OnAttack', { aimAngle: p.aimAngle, attackIndex: p.attackCounter, ctx: effectCtx });
}

export function stepHeavySlam(ctx: SimContext, dt: number) {
  const p = ctx.player, pending = p.slam;
  if (!pending || (pending.delay -= dt) > 0) return;
  p.slam = undefined;
  const aim = p.aimAngle;
  p.aimAngle = pending.angle;
  resolveSwordStrike(ctx, swordStrike('heavy', 3, pending.rate), pending.damage);
  p.aimAngle = aim;
}
