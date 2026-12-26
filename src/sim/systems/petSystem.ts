import { createEffectContext } from '../core/types';
import { dist, PickupEntity, SimContext } from './simContext';

/**
 * PetSystem:
 * Drives active pet companion following, prioritized loot dashing/auto-collection,
 * and periodic homing assist attacks in dungeons.
 */
export function stepPet(ctx: SimContext, dt: number, inDungeon: boolean): void {
  const petDef = ctx.build.activePet;
  if (!petDef) return;
  const pet = ctx.pet;
  pet.animTimer += dt * 6;

  let goalX = ctx.player.x + (ctx.player.facingLeft ? 34 : -34);
  let goalY = ctx.player.y + 18;
  let moveSpeed = 290;

  if (inDungeon) {
    let chosenPickup: PickupEntity | null = null;
    let bestD = 250 + petDef.pickupRadiusBonus;
    for (const pk of ctx.pickups) {
      if (pk.kind === 'heart' && ctx.player.hp >= ctx.build.stats.maxHp - 2) continue;
      const d = dist(ctx.player.x, ctx.player.y, pk.x, pk.y);
      if (d < bestD) {
        bestD = d;
        chosenPickup = pk;
      }
    }
    if (chosenPickup) {
      goalX = chosenPickup.x;
      goalY = chosenPickup.y;
      moveSpeed = 430;
      if (dist(pet.x, pet.y, chosenPickup.x, chosenPickup.y) < 28) {
        chosenPickup.x = ctx.player.x;
        chosenPickup.y = ctx.player.y;
      }
    }

    pet.assistCd -= dt;
    if (pet.assistCd <= 0 && ctx.enemies.length > 0) {
      const target = ctx.findNearestEnemy(pet.x, pet.y, 440);
      if (target) {
        pet.assistCd = petDef.assistCooldown;
        const ang = Math.atan2(target.y - pet.y, target.x - pet.x);
        ctx.spawnPlayerProj(
          pet.x,
          pet.y,
          ang,
          660,
          ctx.build.stats.damage * petDef.assistDmgMult,
          'star_orb',
          petDef.assistColor,
          0,
          6.5,
          0,
          createEffectContext(`pet_${petDef.id}`, ['pet'], 0.25),
          1.0,
          5.5
        );
      }
    }
  }

  const dx = goalX - pet.x;
  const dy = goalY - pet.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.5) {
    // Smooth exponential-damped velocity following (eliminates start-stop deadzone stutter while walking!)
    const desiredStep = d * (1 - Math.exp(-dt * 9.5));
    const step = Math.min(d, Math.min(moveSpeed * dt, desiredStep));
    pet.x += (dx / d) * step;
    pet.y += (dy / d) * step;
    if (Math.abs(dx) > 4) pet.facingLeft = dx < 0;
  }
}
