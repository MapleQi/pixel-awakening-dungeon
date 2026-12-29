import type { SimContext } from './simContext';

export function stepPet(ctx: SimContext, dt: number): void {
  if (!ctx.build.activePet) return;
  const pet = ctx.pet;
  pet.animTimer += dt * 6;
  const goalX = ctx.player.x + (ctx.player.facingLeft ? 34 : -34);
  const goalY = ctx.player.y + 18;
  const moveSpeed = 290;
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
