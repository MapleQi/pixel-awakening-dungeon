import { InputState } from '../core/types';
import { TownNpcDef } from '../rpg/types';
import { TILE_SIZE } from '../world/tileGrid';
import { stepPet } from './petSystem';
import { dist, SimContext } from './simContext';

/**
 * TownSystem:
 * Drives walkable Hub movement, NPC proximity highlights, and debounced NPC interactions
 * for any Act's TownSceneDef.
 */
export function stepTown(ctx: SimContext, dt: number, input: InputState): void {
  if (!ctx.town) return;
  ctx.simTime += dt;
  const p = ctx.player;
  p.hurtFlash = 0;
  p.invulnTimer = 0;
  p.dashTime = 0;
  const spd = ctx.build.stats.moveSpeed;
  const mag = Math.hypot(input.moveX, input.moveY);
  if (mag > 0.05) {
    p.vx = (input.moveX / mag) * spd;
    p.vy = (input.moveY / mag) * spd;
    p.aimAngle = Math.atan2(p.vy, p.vx);
    p.facingLeft = p.vx < -10;
    p.animTimer += dt * 7;
  } else {
    p.vx = 0;
    p.vy = 0;
    p.animTimer += dt * 2.2;
  }

  const res = ctx.town.grid.resolveCircleMove(p.x, p.y, p.vx * dt, p.vy * dt, p.radius);
  p.x = res.x;
  p.y = res.y;

  stepPet(ctx, dt);

  let closest: TownNpcDef | null = null;
  let bestD = Infinity;
  for (const npc of ctx.town.npcs) {
    const nx = npc.tileX * TILE_SIZE;
    const ny = npc.tileY * TILE_SIZE;
    const reach = npc.id.startsWith('portal') ? 116 : 92;
    const d = dist(p.x, p.y, nx, ny);
    if (d < reach && d < bestD) {
      bestD = d;
      closest = npc;
    }
  }
  ctx.nearbyTownNpc = closest;
  if (ctx.townInteractCd > 0) {
    ctx.townInteractCd = Math.max(0, ctx.townInteractCd - dt);
  } else if (closest && input.interactPressed) {
    ctx.townInteractCd = 0.28;
    ctx.emit({ type: 'sfx', name: 'pickup' });
    ctx.onTownNpcInteract?.(closest.id);
  }
}
