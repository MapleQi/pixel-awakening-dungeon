import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { RARITY_META } from '../content/items/items';
import { SimPresentationEvent } from '../sim/core/types';
import { GameSimulation } from '../sim/simulation';
import { AssetRegistry } from './assetRegistry';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
  star: boolean;
}

interface BeamFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: number;
  life: number;
  maxLife: number;
}

interface SlashFx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  color: number;
  life: number;
  maxLife: number;
  swingDir: 1 | -1;
}

/**
 * Draws a crisp, tapered crescent blade ribbon as a closed polygon.
 * Avoids PixiJS v8 bare `.arc()` path-chaining artifacts (zero stray straight lines!).
 */
function drawCrescentRibbon(
  gfx: Graphics,
  cx: number,
  cy: number,
  radius: number,
  startAng: number,
  endAng: number,
  maxThickness: number,
  color: number,
  alpha: number,
  segments = 14
): void {
  if (maxThickness <= 0.4 || alpha <= 0.01) return;
  const pts: number[] = [];
  // Outer curved edge
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = startAng + (endAng - startAng) * t;
    const taper = Math.sin(t * Math.PI);
    const rOut = radius + maxThickness * 0.55 * taper;
    pts.push(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
  }
  // Inner curved edge reversed
  for (let i = segments; i >= 0; i--) {
    const t = i / segments;
    const a = startAng + (endAng - startAng) * t;
    const taper = Math.sin(t * Math.PI);
    const rIn = Math.max(4, radius - maxThickness * 0.45 * taper);
    pts.push(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
  }
  gfx.poly(pts, true).fill({ color, alpha });
}

interface LightningFx {
  points: Array<{ x: number; y: number }>;
  color: number;
  life: number;
  maxLife: number;
}

interface RingFx {
  x: number;
  y: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
}

interface FloatTextFx {
  node: Text;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  isBig: boolean;
}

interface AfterimageFx {
  sprite: Sprite;
  life: number;
  maxLife: number;
}

/**
 * VfxSystem:
 * Renders all layered combat & loot visual spectacle — gilded triple-layer slashes,
 * tapered projectile ribbons, diamond star bolts, jagged chain lightning, concentric
 * rune shockwaves, elastic crit popups, cathedral loot pillars, and crisp enemy bullets.
 */
export class VfxSystem {
  readonly vfxAddGfx = new Graphics();
  readonly lootBeamGfx = new Graphics();
  readonly enemyBulletGfx = new Graphics();
  readonly textLayer = new Container();

  private particles: Particle[] = [];
  private beams: BeamFx[] = [];
  private slashes: SlashFx[] = [];
  private lightnings: LightningFx[] = [];
  private rings: RingFx[] = [];
  private floatTexts: FloatTextFx[] = [];
  private afterimages: AfterimageFx[] = [];
  private lootLabels: Text[] = [];
  private slashFlipSeq = 0;

  constructor(
    private readonly assets: AssetRegistry,
    private readonly entityLayer: Container,
    private readonly labelLayer: Container
  ) {
    this.vfxAddGfx.blendMode = 'add';
  }

  consumeEvent(ev: SimPresentationEvent): void {
    if (ev.type === 'burst') {
      const count = Math.min(28, Math.round(ev.count * 1.35));
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = ev.speed * (0.28 + Math.random() * 0.88);
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: 2.2 + Math.random() * 3.6,
          color: i % 4 === 0 ? 0xfff3c4 : ev.color,
          life: 0.24 + Math.random() * 0.28,
          maxLife: 0.52,
          star: i % 3 === 0,
        });
      }
    } else if (ev.type === 'slash') {
      const swingDir: 1 | -1 = this.slashFlipSeq++ % 2 === 0 ? 1 : -1;
      this.slashes.push({
        x: ev.x,
        y: ev.y,
        angle: ev.angle,
        radius: ev.radius,
        arc: ev.arc,
        color: ev.color,
        life: ev.life,
        maxLife: ev.life,
        swingDir,
      });
      for (let k = 0; k < 6; k++) {
        const sa = ev.angle - ev.arc * 0.45 + (k / 5) * ev.arc * 0.9;
        const r = ev.radius * (0.78 + Math.random() * 0.24);
        this.particles.push({
          x: ev.x + Math.cos(sa) * r,
          y: ev.y + Math.sin(sa) * r,
          vx: Math.cos(sa) * (65 + Math.random() * 75),
          vy: Math.sin(sa) * (65 + Math.random() * 75),
          size: 2.2 + Math.random() * 2.2,
          color: k % 2 === 0 ? 0xf6dc8d : ev.color,
          life: 0.24 + Math.random() * 0.14,
          maxLife: 0.38,
          star: k % 2 === 0,
        });
      }
    } else if (ev.type === 'beam') {
      this.beams.push({
        x1: ev.x1,
        y1: ev.y1,
        x2: ev.x2,
        y2: ev.y2,
        width: ev.width,
        color: ev.color,
        life: ev.life,
        maxLife: ev.life,
      });
    } else if (ev.type === 'lightning') {
      this.lightnings.push({ points: ev.points, color: ev.color, life: ev.life, maxLife: ev.life });
      for (const pt of ev.points) {
        this.particles.push({
          x: pt.x,
          y: pt.y,
          vx: (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.5) * 90,
          size: 3.2,
          color: 0xf6dc8d,
          life: 0.24,
          maxLife: 0.24,
          star: true,
        });
      }
    } else if (ev.type === 'ring') {
      this.rings.push({ x: ev.x, y: ev.y, radius: ev.radius, color: ev.color, life: ev.life, maxLife: ev.life });
    } else if (ev.type === 'text') {
      const isBig = ev.size >= 18;
      const node = new Text({
        text: ev.text,
        resolution: 3,
        style: new TextStyle({
          fontFamily: '"Noto Serif SC", "Silkscreen", Georgia, serif',
          fontSize: ev.size,
          fontWeight: '900',
          fill: ev.color,
          stroke: { color: '#160e09', width: isBig ? 4.5 : 3.5 },
        }),
      });
      node.anchor.set(0.5);
      node.position.set(ev.x, ev.y);
      if (isBig) node.scale.set(1.42);
      this.textLayer.addChild(node);
      this.floatTexts.push({
        node,
        vx: (Math.random() - 0.5) * 26,
        vy: isBig ? -66 : -52,
        life: isBig ? 0.78 : 0.62,
        maxLife: isBig ? 0.78 : 0.62,
        isBig,
      });
    } else if (ev.type === 'afterimage') {
      const trailCol = ev.tint ?? 0x5ae2ff;
      const heroSet = this.assets.get('hero_dash');
      const sp = new Sprite(heroSet.frames[0]);
      const anc = heroSet.frameAnchors[0] ?? { ax: heroSet.anchorX, ay: heroSet.anchorY };
      sp.anchor.set(anc.ax, anc.ay);
      sp.position.set(ev.x, ev.y + 14);
      const s = heroSet.baseScale;
      sp.scale.set(ev.flipX ? -s : s, s);
      sp.tint = trailCol;
      sp.alpha = 0.52;
      this.entityLayer.addChild(sp);
      this.afterimages.push({ sprite: sp, life: 0.2, maxLife: 0.2 });
      this.particles.push({
        x: ev.x + (Math.random() - 0.5) * 14,
        y: ev.y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 45,
        vy: -25 - Math.random() * 35,
        size: 4,
        color: trailCol,
        life: 0.28,
        maxLife: 0.28,
        star: true,
      });
    }
  }

  clearFrame(): void {
    this.vfxAddGfx.clear();
    this.lootBeamGfx.clear();
    this.enemyBulletGfx.clear();
  }

  clearLootLabels(): void {
    for (const l of this.lootLabels) l.destroy();
    this.lootLabels.length = 0;
  }

  renderDungeonProjectilesAndLoot(sim: GameSimulation): void {
    // 1. Orbiting Soul Orbs
    for (const orb of sim.player.orbPositions) {
      this.vfxAddGfx.circle(orb.x, orb.y, 16).fill({ color: 0xd93b3f, alpha: 0.34 });
      this.vfxAddGfx.circle(orb.x, orb.y, 9).fill({ color: 0xf6dc8d, alpha: 0.72 });
      this.vfxAddGfx.circle(orb.x, orb.y, 5).fill({ color: 0xffffff, alpha: 0.95 });
    }

    // 2. Player Projectiles (Tapered Ribbons + Diamond Star Cores)
    for (const pr of sim.playerProjs.activeList) {
      if (pr.trail.length >= 2) {
        for (let i = 1; i < pr.trail.length; i++) {
          const frac = i / pr.trail.length;
          this.vfxAddGfx
            .moveTo(pr.trail[i - 1].x, pr.trail[i - 1].y)
            .lineTo(pr.trail[i].x, pr.trail[i].y)
            .stroke({ color: pr.color, width: pr.radius * 1.45 * frac, alpha: 0.42 * frac });
        }
      }
      const ang = Math.atan2(pr.vy, pr.vx);
      if (pr.shape === 'slash_wave') {
        const wr = pr.radius * 2.15;
        drawCrescentRibbon(this.vfxAddGfx, pr.x, pr.y, wr + 2, ang - 1.02, ang + 1.02, 11, 0xf1cf7a, 0.36, 12);
        drawCrescentRibbon(this.vfxAddGfx, pr.x, pr.y, wr, ang - 0.94, ang + 0.94, 7.5, pr.color, 0.9, 12);
        drawCrescentRibbon(this.vfxAddGfx, pr.x, pr.y, wr * 0.96, ang - 0.72, ang + 0.72, 3.2, 0xfff8dc, 0.96, 10);
      } else {
        this.vfxAddGfx.circle(pr.x, pr.y, pr.radius * 2.1).fill({ color: pr.color, alpha: 0.24 });
        const len = pr.radius * 1.7;
        const wid = pr.radius * 0.85;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        this.vfxAddGfx
          .poly([
            pr.x + c * len,
            pr.y + s * len,
            pr.x - s * wid,
            pr.y + c * wid,
            pr.x - c * len * 0.85,
            pr.y - s * len * 0.85,
            pr.x + s * wid,
            pr.y - c * wid,
          ])
          .fill({ color: pr.color, alpha: 0.92 });
        this.vfxAddGfx.circle(pr.x, pr.y, pr.radius * 0.62).fill({ color: 0xfffbeb, alpha: 0.98 });
      }
    }

    // 3. Pickups & Cathedral-Grade Loot Pillars
    this.clearLootLabels();
    for (const pk of sim.pickups) {
      const bob = Math.sin(sim.simTime * 5.5 + pk.id) * 3.5;
      if (pk.kind === 'xp') {
        const px = Math.round(pk.x * 0.5) * 2;
        const py = Math.round((pk.y + bob) * 0.5) * 2;
        this.lootBeamGfx.rect(px - 6, py - 6, 12, 12).fill({ color: 0x66c7e8, alpha: 0.34 });
        this.lootBeamGfx.rect(px - 4, py - 4, 8, 8).fill({ color: 0x93e4ff, alpha: 0.96 });
        this.lootBeamGfx.rect(px - 2, py - 2, 4, 4).fill({ color: 0xffffff });
      } else if (pk.kind === 'credits') {
        const px = Math.round(pk.x * 0.5) * 2;
        const py = Math.round((pk.y + bob) * 0.5) * 2;
        this.lootBeamGfx.rect(px - 6, py - 6, 12, 12).fill({ color: 0x191224, alpha: 0.72 });
        this.lootBeamGfx.rect(px - 4, py - 4, 8, 8).fill({ color: 0xf1cf7a });
        this.lootBeamGfx.rect(px - 2, py - 2, 4, 4).fill({ color: 0xfff8dc });
      } else if (pk.kind === 'heart') {
        const px = Math.round(pk.x * 0.5) * 2;
        const py = Math.round((pk.y + bob) * 0.5) * 2;
        this.lootBeamGfx.rect(px - 6, py - 6, 12, 12).fill({ color: 0x191224, alpha: 0.72 });
        this.lootBeamGfx.rect(px - 4, py - 4, 8, 8).fill({ color: 0x6be094 });
        this.lootBeamGfx.rect(px - 2, py - 2, 4, 4).fill({ color: 0xdcfce7 });
      } else {
        const rarity = pk.rarity ?? 'common';
        const rMeta = RARITY_META[rarity];
        const beamH =
          rarity === 'legendary'
            ? 175
            : rarity === 'epic'
              ? 130
              : rarity === 'rare'
                ? 88
                : rarity === 'uncommon'
                  ? 54
                  : 26;
        const beamW = rarity === 'legendary' ? 18 : rarity === 'epic' ? 13 : 8;
        const pulse = 0.85 + Math.sin(sim.simTime * 6 + pk.id) * 0.15;

        this.lootBeamGfx.ellipse(pk.x, pk.y + 4, 16 * pulse, 7 * pulse).stroke({ color: rMeta.hex, width: 2.2, alpha: 0.88 });
        if (rarity === 'epic' || rarity === 'legendary') {
          this.lootBeamGfx.ellipse(pk.x, pk.y + 4, 24 * pulse, 10 * pulse).stroke({ color: 0xfff2c2, width: 1.2, alpha: 0.45 });
        }
        this.lootBeamGfx
          .rect(pk.x - beamW * 0.8, pk.y - beamH * 0.85, beamW * 1.6, beamH * 0.85)
          .fill({ color: rMeta.hex, alpha: rarity === 'legendary' ? 0.2 : 0.13 });
        this.lootBeamGfx
          .rect(pk.x - beamW / 2, pk.y - beamH, beamW, beamH)
          .fill({ color: rMeta.hex, alpha: rarity === 'legendary' ? 0.42 : 0.28 });
        this.lootBeamGfx
          .rect(pk.x - 1.5, pk.y - beamH, 3, beamH)
          .fill({ color: 0xfff8dc, alpha: rarity === 'legendary' ? 0.9 : 0.65 });

        if (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') {
          for (let m = 0; m < 3; m++) {
            const p = (sim.simTime * 0.9 + m * 0.33 + pk.id * 0.17) % 1;
            const my = pk.y - p * beamH;
            const mx = pk.x + Math.sin(sim.simTime * 5 + m * 2.1) * (beamW * 0.5);
            this.lootBeamGfx.circle(mx, my, 2.2 * (1 - p)).fill({ color: 0xfff8dc, alpha: (1 - p) * 0.9 });
          }
        }

        this.lootBeamGfx.circle(pk.x, pk.y + bob, 8).fill({ color: rMeta.hex });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 3.6).fill({ color: 0xfff8dc });

        if ((pk.kind === 'equip' || pk.kind === 'gem') && pk.label) {
          const lbl = new Text({
            text: pk.label,
            resolution: 3,
            style: new TextStyle({
              fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
              fontSize: rarity === 'legendary' ? 12.5 : 11,
              fontWeight: '900',
              fill: rMeta.color,
              stroke: { color: '#160e09', width: 3.5 },
            }),
          });
          lbl.anchor.set(0.5, 1);
          lbl.position.set(pk.x, pk.y - 16 + bob);
          this.labelLayer.addChild(lbl);
          this.lootLabels.push(lbl);
        }
      }
    }

    // 4. Enemy Bullets ALWAYS on Top (Crisp 2x Pixel-Snapped Orbs with #191224 Ink Rim!)
    for (const ep of sim.enemyProjs.activeList) {
      const px = Math.round(ep.x * 0.5) * 2;
      const py = Math.round(ep.y * 0.5) * 2;
      const rr = Math.max(4, Math.round(ep.radius * 0.5) * 2);
      const spd = Math.hypot(ep.vx, ep.vy);
      if (spd > 10) {
        const tx = Math.round((ep.x - (ep.vx / spd) * (rr * 1.8)) * 0.5) * 2;
        const ty = Math.round((ep.y - (ep.vy / spd) * (rr * 1.8)) * 0.5) * 2;
        this.enemyBulletGfx.rect(tx - rr * 0.5, ty - rr * 0.5, rr, rr).fill({ color: ep.color, alpha: 0.42 });
      }
      this.enemyBulletGfx.rect(px - rr - 2, py - rr, (rr + 2) * 2, rr * 2).fill({ color: 0x191224, alpha: 0.96 });
      this.enemyBulletGfx.rect(px - rr, py - rr - 2, rr * 2, (rr + 2) * 2).fill({ color: 0x191224, alpha: 0.96 });
      this.enemyBulletGfx.rect(px - rr, py - rr, rr * 2, rr * 2).fill({ color: ep.color });
      this.enemyBulletGfx.rect(px - rr + 2, py - rr + 2, Math.max(4, rr - 2), Math.max(4, rr - 2)).fill({ color: 0xfff8e6 });
    }
  }

  stepAndRenderFx(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.slashes.splice(i, 1);
        continue;
      }
      const prog = 1 - s.life / s.maxLife; // 0 -> 1
      const fade = Math.sin((1 - prog) * Math.PI * 0.5);
      const r = s.radius * (0.94 + prog * 0.12);
      const halfArc = s.arc * 0.5;
      // Smooth sweeping front-edge that expands cleanly along swingDir
      const sweepLead = Math.min(1, prog * 2.2);
      const sweepTail = Math.max(0, prog * 1.25 - 0.25);
      const a0 =
        s.swingDir > 0
          ? s.angle - halfArc + s.arc * sweepTail
          : s.angle + halfArc - s.arc * sweepLead;
      const a1 =
        s.swingDir > 0
          ? s.angle - halfArc + s.arc * sweepLead
          : s.angle + halfArc - s.arc * sweepTail;
      if (Math.abs(a1 - a0) > 0.08) {
        // Subtle outer starlight echo complementing our hero's baked 160-deg pixel smear crescent!
        drawCrescentRibbon(this.vfxAddGfx, s.x, s.y, r + 4, a0, a1, 14 * fade, 0xf1cf7a, 0.22 * fade, 14);
        drawCrescentRibbon(this.vfxAddGfx, s.x, s.y, r, a0, a1, 8 * fade, s.color, 0.44 * fade, 14);
        drawCrescentRibbon(this.vfxAddGfx, s.x, s.y, r * 0.97, a0, a1, 2.8 * fade, 0xfff8dc, 0.62 * fade, 12);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      const a = pt.life / pt.maxLife;
      const px = Math.round(pt.x * 0.5) * 2;
      const py = Math.round(pt.y * 0.5) * 2;
      const sz = Math.max(2, Math.round((pt.size * a) * 0.5) * 2);
      if (pt.star) {
        const arm = Math.max(4, sz * 2);
        this.vfxAddGfx.rect(px - arm, py - 1, arm * 2 + 2, 2).fill({ color: pt.color, alpha: 0.92 * a });
        this.vfxAddGfx.rect(px - 1, py - arm, 2, arm * 2 + 2).fill({ color: pt.color, alpha: 0.92 * a });
        this.vfxAddGfx.rect(px - 2, py - 2, 4, 4).fill({ color: 0xffffff, alpha: 0.98 * a });
      } else {
        this.vfxAddGfx.rect(px - sz, py - sz, sz * 2, sz * 2).fill({ color: pt.color, alpha: 0.34 * a });
        this.vfxAddGfx.rect(px - sz * 0.5, py - sz * 0.5, sz, sz).fill({ color: pt.color, alpha: 0.96 * a });
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.beams.splice(i, 1);
        continue;
      }
      const a = b.life / b.maxLife;
      this.vfxAddGfx.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ color: 0xf1cf7a, width: b.width * 1.55 * a, alpha: 0.3 * a });
      this.vfxAddGfx.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ color: b.color, width: b.width * a, alpha: 0.82 * a });
      this.vfxAddGfx.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ color: 0xfff8dc, width: b.width * 0.38 * a, alpha: 0.98 * a });
      this.vfxAddGfx.circle(b.x1, b.y1, b.width * 0.8 * a).fill({ color: 0xfff8dc, alpha: 0.85 * a });
    }

    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.lightnings.splice(i, 1);
        continue;
      }
      const a = l.life / l.maxLife;
      if (l.points.length >= 2) {
        const jagged: Array<{ x: number; y: number }> = [l.points[0]];
        for (let k = 1; k < l.points.length; k++) {
          const p0 = l.points[k - 1];
          const p1 = l.points[k];
          jagged.push({ x: (p0.x + p1.x) * 0.5 + (Math.random() - 0.5) * 22, y: (p0.y + p1.y) * 0.5 + (Math.random() - 0.5) * 22 }, p1);
        }
        this.vfxAddGfx.moveTo(jagged[0].x, jagged[0].y);
        for (let k = 1; k < jagged.length; k++) this.vfxAddGfx.lineTo(jagged[k].x, jagged[k].y);
        this.vfxAddGfx.stroke({ color: l.color, width: 8 * a, alpha: 0.38 * a });

        this.vfxAddGfx.moveTo(jagged[0].x, jagged[0].y);
        for (let k = 1; k < jagged.length; k++) this.vfxAddGfx.lineTo(jagged[k].x, jagged[k].y);
        this.vfxAddGfx.stroke({ color: 0xfff7dc, width: 2.6 * a, alpha: 0.96 * a });
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const curR = r.radius * (0.28 + prog * 0.76);
      this.vfxAddGfx.circle(r.x, r.y, curR).stroke({ color: r.color, width: 6.5 * (1 - prog), alpha: 0.85 * (1 - prog) });
      this.vfxAddGfx.circle(r.x, r.y, curR * 0.78).stroke({ color: 0xfff2c2, width: 2.5 * (1 - prog), alpha: 0.65 * (1 - prog) });
      if (r.radius >= 55) {
        for (let t = 0; t < 8; t++) {
          const ang = (t / 8) * Math.PI * 2 + prog * 0.6;
          this.vfxAddGfx
            .moveTo(r.x + Math.cos(ang) * (curR * 0.8), r.y + Math.sin(ang) * (curR * 0.8))
            .lineTo(r.x + Math.cos(ang) * (curR * 1.06), r.y + Math.sin(ang) * (curR * 1.06))
            .stroke({ color: 0xf6dc8d, width: 2 * (1 - prog), alpha: 0.7 * (1 - prog) });
        }
      }
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.node.destroy();
        this.floatTexts.splice(i, 1);
        continue;
      }
      ft.node.x += ft.vx * dt;
      ft.node.y += ft.vy * dt;
      ft.vy *= Math.pow(0.22, dt);
      ft.node.alpha = Math.min(1, (ft.life / ft.maxLife) * 1.45);
      if (ft.isBig) {
        const cur = ft.node.scale.x;
        ft.node.scale.set(cur + (1 - cur) * Math.min(1, dt * 14));
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) {
        ai.sprite.destroy();
        this.afterimages.splice(i, 1);
        continue;
      }
      ai.sprite.alpha = (ai.life / ai.maxLife) * 0.52;
    }
  }
}
