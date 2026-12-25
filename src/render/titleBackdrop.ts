import { Container, Graphics, Sprite, Texture } from 'pixi.js';

interface StarNode {
  nx: number; // 0..1
  ny: number; // 0..1
  depth: number; // 0.3..1.0 parallax weight
  size: number;
  color: number;
  phase: number;
  twinkleSpd: number;
  cross: boolean;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  color: number;
  life: number;
  maxLife: number;
}

interface RisingMote {
  x: number;
  y: number;
  vy: number;
  driftPhase: number;
  size: number;
  color: number;
  alpha: number;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

interface BurstRing {
  x: number;
  y: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
}

/**
 * 60fps WebGL2 Animated Title Stage for 《星辉异象录》:
 * Deep drifting starlight nebulae, 140 parallax twinkling stars, sweeping aurora ribbons,
 * giant rotating celestial astrolabe magic circle, periodic shooting meteors, rising embers,
 * and interactive click/tap starbursts.
 */
export class TitleBackdrop {
  readonly container = new Container();

  private nebulaLayer = new Container();
  private skyGfx = new Graphics();
  private astrolabeGfx = new Graphics();
  private fxAddGfx = new Graphics();

  private nebulae: Array<{ sp: Sprite; baseNx: number; baseNy: number; phase: number; scale: number }> = [];
  private stars: StarNode[] = [];
  private meteors: Meteor[] = [];
  private motes: RisingMote[] = [];
  private sparks: BurstSpark[] = [];
  private rings: BurstRing[] = [];

  private time = 0;
  private meteorCd = 0.6;
  private smoothPx = 0;
  private smoothPy = 0;
  private initializedMotes = false;

  constructor(glowTexture: Texture) {
    this.astrolabeGfx.blendMode = 'add';
    this.fxAddGfx.blendMode = 'add';

    this.container.addChild(this.nebulaLayer);
    this.container.addChild(this.skyGfx);
    this.container.addChild(this.astrolabeGfx);
    this.container.addChild(this.fxAddGfx);

    // 4 layered drifting nebula clouds
    const nebulaSpecs = [
      { nx: 0.22, ny: 0.28, color: 0x3b82f6, alpha: 0.24, scale: 6.2 },
      { nx: 0.78, ny: 0.34, color: 0x7c3aed, alpha: 0.24, scale: 6.8 },
      { nx: 0.5, ny: 0.52, color: 0x0ea5e9, alpha: 0.18, scale: 5.5 },
      { nx: 0.52, ny: 0.85, color: 0xf59e0b, alpha: 0.15, scale: 5.8 },
    ];
    nebulaSpecs.forEach((ns, idx) => {
      const sp = new Sprite(glowTexture);
      sp.anchor.set(0.5);
      sp.tint = ns.color;
      sp.alpha = ns.alpha;
      sp.blendMode = 'add';
      this.nebulaLayer.addChild(sp);
      this.nebulae.push({ sp, baseNx: ns.nx, baseNy: ns.ny, phase: idx * 1.6, scale: ns.scale });
    });

    // 140 twinkling stars in 3 parallax layers
    const palette = [0xe0f2fe, 0x7dd3fc, 0xfde047, 0xc4b5fd, 0xffffff, 0x93c5fd];
    for (let i = 0; i < 140; i++) {
      const depth = 0.3 + Math.random() * 0.75;
      this.stars.push({
        nx: Math.random(),
        ny: Math.random(),
        depth,
        size: depth > 0.82 ? 2.4 + Math.random() * 1.4 : 1.0 + Math.random() * 1.5,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2,
        twinkleSpd: 1.4 + Math.random() * 3.4,
        cross: depth > 0.85 && i % 2 === 0,
      });
    }
  }

  spawnClickBurst(x: number, y: number): void {
    const colors = [0x38bdf8, 0xfde047, 0xc084fc, 0x67e8f9, 0xffffff];
    this.rings.push({ x, y, radius: 68, color: 0x38bdf8, life: 0.38, maxLife: 0.38 });
    this.rings.push({ x, y, radius: 42, color: 0xfde047, life: 0.28, maxLife: 0.28 });
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 75 + Math.random() * 185;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 3.2,
        color: colors[i % colors.length],
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
      });
    }
  }

  private ensureMotes(w: number, h: number): void {
    if (this.initializedMotes) return;
    this.initializedMotes = true;
    const cols = [0x38bdf8, 0xfde047, 0x818cf8, 0x67e8f9];
    for (let i = 0; i < 42; i++) {
      this.motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vy: 18 + Math.random() * 36,
        driftPhase: Math.random() * Math.PI * 2,
        size: 1.5 + Math.random() * 2.5,
        color: cols[i % cols.length],
        alpha: 0.35 + Math.random() * 0.5,
      });
    }
  }

  update(dt: number, w: number, h: number, normMouseX: number, normMouseY: number): void {
    this.time += dt;
    this.ensureMotes(w, h);

    // Smooth pointer parallax (-1..+1)
    const lerp = 1 - Math.exp(-dt * 4.5);
    this.smoothPx += (normMouseX - this.smoothPx) * lerp;
    this.smoothPy += (normMouseY - this.smoothPy) * lerp;

    // 1. Drifting nebula clouds
    const minDim = Math.min(w, h);
    for (const n of this.nebulae) {
      const swayX = Math.sin(this.time * 0.28 + n.phase) * 32 - this.smoothPx * 18;
      const swayY = Math.cos(this.time * 0.22 + n.phase) * 22 - this.smoothPy * 12;
      n.sp.position.set(n.baseNx * w + swayX, n.baseNy * h + swayY);
      const pulse = 1 + Math.sin(this.time * 0.65 + n.phase) * 0.08;
      n.sp.scale.set((minDim / 640) * n.scale * pulse);
    }

    this.skyGfx.clear();
    this.astrolabeGfx.clear();
    this.fxAddGfx.clear();

    // 2. Sweeping celestial aurora ribbons in upper sky
    for (let band = 0; band < 2; band++) {
      const col = band === 0 ? 0x38bdf8 : 0x818cf8;
      const baseY = h * (0.2 + band * 0.14);
      const amp = h * 0.055;
      this.fxAddGfx.moveTo(0, baseY + Math.sin(this.time * 0.7 + band) * amp);
      for (let x = 0; x <= w; x += 48) {
        const y =
          baseY +
          Math.sin(x * 0.0045 + this.time * (0.75 + band * 0.2) + band * 2.1) * amp +
          Math.cos(x * 0.0022 - this.time * 0.45) * (amp * 0.55);
        this.fxAddGfx.lineTo(x, y);
      }
      this.fxAddGfx.stroke({ color: col, width: 22 - band * 6, alpha: 0.07 });
    }

    // 3. Parallax twinkling starfield
    for (const s of this.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * s.twinkleSpd + s.phase));
      const sx = ((s.nx * w - this.smoothPx * 28 * s.depth + this.time * 4 * s.depth) % (w + 20) + (w + 20)) % (w + 20) - 10;
      const sy = s.ny * h - this.smoothPy * 18 * s.depth;
      this.skyGfx.circle(sx, sy, s.size).fill({ color: s.color, alpha: tw * 0.9 });
      if (s.cross) {
        const arm = s.size * (2.2 + tw * 1.4);
        this.fxAddGfx
          .moveTo(sx - arm, sy)
          .lineTo(sx + arm, sy)
          .moveTo(sx, sy - arm)
          .lineTo(sx, sy + arm)
          .stroke({ color: s.color, width: 1.2, alpha: tw * 0.6 });
      }
    }

    // 4. Giant Rotating Celestial Astrolabe / Starlight Magic Circle
    const cx = w * 0.5 - this.smoothPx * 14;
    const cy = h * 0.5 - this.smoothPy * 10;
    const R = Math.min(w * 0.44, h * 0.58);
    const pulse = 1 + Math.sin(this.time * 1.6) * 0.025;

    // Outer celestial ring + 24 clock/astrolabe ticks
    const outerR = R * 1.02 * pulse;
    this.astrolabeGfx.circle(cx, cy, outerR).stroke({ color: 0xfacc15, width: 2, alpha: 0.28 });
    this.astrolabeGfx.circle(cx, cy, outerR * 0.92).stroke({ color: 0x38bdf8, width: 1.4, alpha: 0.25 });

    const rotA = this.time * 0.14;
    for (let i = 0; i < 24; i++) {
      const a = rotA + (i / 24) * Math.PI * 2;
      const inner = i % 3 === 0 ? outerR * 0.87 : outerR * 0.93;
      this.astrolabeGfx
        .moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        .lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR)
        .stroke({ color: i % 3 === 0 ? 0xfde047 : 0x7dd3fc, width: i % 3 === 0 ? 2 : 1, alpha: 0.32 });
    }

    // Dual counter-rotating arcane hexagram triangles
    const rotB = -this.time * 0.22;
    const triR = outerR * 0.84;
    for (let set = 0; set < 2; set++) {
      const off = rotB + (set * Math.PI) / 3;
      for (let k = 0; k < 3; k++) {
        const a1 = off + (k * Math.PI * 2) / 3;
        const a2 = off + ((k + 1) * Math.PI * 2) / 3;
        this.astrolabeGfx
          .moveTo(cx + Math.cos(a1) * triR, cy + Math.sin(a1) * triR)
          .lineTo(cx + Math.cos(a2) * triR, cy + Math.sin(a2) * triR)
          .stroke({ color: set === 0 ? 0x38bdf8 : 0x818cf8, width: 1.6, alpha: 0.22 });
      }
    }

    // Inner rune ring + 6 orbiting star orbs
    const midR = outerR * 0.62;
    this.astrolabeGfx.circle(cx, cy, midR).stroke({ color: 0xc084fc, width: 1.5, alpha: 0.22 });
    for (let i = 0; i < 6; i++) {
      const a = this.time * 0.42 + (i / 6) * Math.PI * 2;
      const ox = cx + Math.cos(a) * outerR * 0.92;
      const oy = cy + Math.sin(a) * outerR * 0.92;
      this.astrolabeGfx.circle(ox, oy, 5.5).fill({ color: i % 2 === 0 ? 0x38bdf8 : 0xfde047, alpha: 0.42 });
      this.astrolabeGfx.circle(ox, oy, 2.4).fill({ color: 0xffffff, alpha: 0.85 });
    }

    // 5. Periodic Shooting Meteors / Comets
    this.meteorCd -= dt;
    if (this.meteorCd <= 0) {
      this.meteorCd = 1.1 + Math.random() * 1.6;
      const startX = w * (0.15 + Math.random() * 0.85);
      const startY = -12;
      const ang = Math.PI * (0.64 + Math.random() * 0.14);
      const spd = 460 + Math.random() * 340;
      this.meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        len: 70 + Math.random() * 85,
        color: Math.random() < 0.5 ? 0x38bdf8 : 0xfde047,
        life: 0.95,
        maxLife: 0.95,
      });
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life -= dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life <= 0 || m.y > h + 90 || m.x < -120) {
        this.meteors.splice(i, 1);
        continue;
      }
      const a = Math.min(1, m.life / m.maxLife);
      const mag = Math.hypot(m.vx, m.vy);
      const tx = m.x - (m.vx / mag) * m.len;
      const ty = m.y - (m.vy / mag) * m.len;
      this.fxAddGfx.moveTo(tx, ty).lineTo(m.x, m.y).stroke({ color: m.color, width: 3.5, alpha: 0.65 * a });
      this.fxAddGfx.moveTo((tx + m.x) * 0.5, (ty + m.y) * 0.5).lineTo(m.x, m.y).stroke({ color: 0xffffff, width: 1.6, alpha: 0.95 * a });
      this.fxAddGfx.circle(m.x, m.y, 4).fill({ color: 0xffffff, alpha: 0.9 * a });
    }

    // 6. Rising Starlight Embers
    for (const mt of this.motes) {
      mt.y -= mt.vy * dt;
      mt.x += Math.sin(this.time * 1.4 + mt.driftPhase) * 18 * dt;
      if (mt.y < -12) {
        mt.y = h + 12;
        mt.x = Math.random() * w;
      }
      const fade = Math.min(1, mt.y / (h * 0.25)) * Math.min(1, (h - mt.y) / (h * 0.12));
      this.fxAddGfx.circle(mt.x, mt.y, mt.size * 1.8).fill({ color: mt.color, alpha: mt.alpha * 0.32 * fade });
      this.fxAddGfx.circle(mt.x, mt.y, mt.size).fill({ color: 0xffffff, alpha: mt.alpha * 0.85 * fade });
    }

    // 7. Interactive Click/Tap Starbursts
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      this.fxAddGfx
        .circle(r.x, r.y, r.radius * (0.25 + p * 0.85))
        .stroke({ color: r.color, width: 3.5 * (1 - p), alpha: 0.85 * (1 - p) });
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= Math.pow(0.12, dt);
      sp.vy *= Math.pow(0.12, dt);
      const a = sp.life / sp.maxLife;
      this.fxAddGfx.circle(sp.x, sp.y, sp.size * a).fill({ color: sp.color, alpha: 0.92 * a });
    }
  }
}
