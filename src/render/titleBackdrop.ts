import { Container, Graphics, Sprite, Texture } from 'pixi.js';

interface ChartStar {
  nx: number;
  ny: number;
  depth: number;
  size: number;
  color: number;
  phase: number;
  twinkleSpd: number;
  cross: boolean;
}

interface GoldComet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  color: number;
  life: number;
  maxLife: number;
}

interface CandleMote {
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
 * 60fps WebGL2 Candlelit Arcane Observatory & Engraved Brass Orrery Title Stage:
 * Warm mahogany candlelight clouds, antique parchment star-chart meridian lines,
 * golden-ink constellation stars, counter-rotating brass astrolabe & compass rose,
 * drifting candle embers, golden comets, and interactive brass-spark bursts.
 */
export class TitleBackdrop {
  readonly container = new Container();

  private glowLayer = new Container();
  private chartGfx = new Graphics();
  private orreryGfx = new Graphics();
  private fxAddGfx = new Graphics();

  private clouds: Array<{ sp: Sprite; baseNx: number; baseNy: number; phase: number; scale: number }> = [];
  private stars: ChartStar[] = [];
  private constellationPairs: Array<[number, number]> = [];
  private comets: GoldComet[] = [];
  private motes: CandleMote[] = [];
  private sparks: BurstSpark[] = [];
  private rings: BurstRing[] = [];

  private time = 0;
  private cometCd = 0.9;
  private smoothPx = 0;
  private smoothPy = 0;
  private initializedMotes = false;

  constructor(glowTexture: Texture) {
    this.fxAddGfx.blendMode = 'add';

    this.container.addChild(this.glowLayer);
    this.container.addChild(this.chartGfx);
    this.container.addChild(this.orreryGfx);
    this.container.addChild(this.fxAddGfx);

    // 4 warm candlelit library & antique parchment washes (zero neon cyber hues!)
    const cloudSpecs = [
      { nx: 0.2, ny: 0.26, color: 0x9c5a22, alpha: 0.24, scale: 6.4 },
      { nx: 0.8, ny: 0.3, color: 0x7a3418, alpha: 0.22, scale: 6.8 },
      { nx: 0.5, ny: 0.52, color: 0xc8923a, alpha: 0.16, scale: 5.8 },
      { nx: 0.52, ny: 0.88, color: 0xb86b24, alpha: 0.2, scale: 6.2 },
    ];
    cloudSpecs.forEach((cs, idx) => {
      const sp = new Sprite(glowTexture);
      sp.anchor.set(0.5);
      sp.tint = cs.color;
      sp.alpha = cs.alpha;
      sp.blendMode = 'add';
      this.glowLayer.addChild(sp);
      this.clouds.push({ sp, baseNx: cs.nx, baseNy: cs.ny, phase: idx * 1.7, scale: cs.scale });
    });

    // 115 gold-leaf & warm ivory stars
    const palette = [0xf7ebd2, 0xf1cf7a, 0xe4b252, 0xfff7e2, 0xd8a148, 0xf5d68c];
    for (let i = 0; i < 115; i++) {
      const depth = 0.3 + Math.random() * 0.72;
      this.stars.push({
        nx: Math.random(),
        ny: Math.random(),
        depth,
        size: depth > 0.82 ? 2.1 + Math.random() * 1.2 : 0.9 + Math.random() * 1.3,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2,
        twinkleSpd: 1.2 + Math.random() * 2.6,
        cross: depth > 0.84 && i % 2 === 0,
      });
    }

    // Precompute delicate gold-ink constellation lines between nearby bright stars
    for (let i = 0; i < this.stars.length; i++) {
      if (this.stars[i].depth < 0.72) continue;
      for (let j = i + 1; j < this.stars.length; j++) {
        if (this.stars[j].depth < 0.72) continue;
        const d = Math.hypot(this.stars[i].nx - this.stars[j].nx, this.stars[i].ny - this.stars[j].ny);
        if (d > 0.05 && d < 0.145 && this.constellationPairs.length < 22) {
          this.constellationPairs.push([i, j]);
        }
      }
    }
  }

  spawnClickBurst(x: number, y: number): void {
    const colors = [0xf1cf7a, 0xd99b38, 0xf8e7be, 0xc9423a, 0xfff5d6];
    this.rings.push({ x, y, radius: 64, color: 0xd9a441, life: 0.42, maxLife: 0.42 });
    this.rings.push({ x, y, radius: 38, color: 0xf8dc8c, life: 0.3, maxLife: 0.3 });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 65 + Math.random() * 165;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.0 + Math.random() * 2.8,
        color: colors[i % colors.length],
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
      });
    }
  }

  private ensureMotes(w: number, h: number): void {
    if (this.initializedMotes) return;
    this.initializedMotes = true;
    const cols = [0xf1cf7a, 0xd99b38, 0xf5e2b5, 0xe07a32];
    for (let i = 0; i < 40; i++) {
      this.motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vy: 14 + Math.random() * 28,
        driftPhase: Math.random() * Math.PI * 2,
        size: 1.4 + Math.random() * 2.2,
        color: cols[i % cols.length],
        alpha: 0.32 + Math.random() * 0.46,
      });
    }
  }

  update(dt: number, w: number, h: number, normMouseX: number, normMouseY: number): void {
    this.time += dt;
    this.ensureMotes(w, h);

    const lerp = 1 - Math.exp(-dt * 4.2);
    this.smoothPx += (normMouseX - this.smoothPx) * lerp;
    this.smoothPy += (normMouseY - this.smoothPy) * lerp;

    // 1. Warm candlelight atmosphere clouds
    const minDim = Math.min(w, h);
    for (const c of this.clouds) {
      const swayX = Math.sin(this.time * 0.25 + c.phase) * 26 - this.smoothPx * 14;
      const swayY = Math.cos(this.time * 0.2 + c.phase) * 18 - this.smoothPy * 10;
      c.sp.position.set(c.baseNx * w + swayX, c.baseNy * h + swayY);
      const breathe = 1 + Math.sin(this.time * 0.6 + c.phase) * 0.06;
      c.sp.scale.set((minDim / 640) * c.scale * breathe);
    }

    this.chartGfx.clear();
    this.orreryGfx.clear();
    this.fxAddGfx.clear();

    // 2. Antique star-chart border rules & celestial latitude/longitude arcs
    const margin = Math.max(14, Math.min(w, h) * 0.025);
    this.chartGfx
      .rect(margin, margin, w - margin * 2, h - margin * 2)
      .stroke({ color: 0xc8963e, width: 1.2, alpha: 0.24 });
    this.chartGfx
      .rect(margin + 5, margin + 5, w - (margin + 5) * 2, h - (margin + 5) * 2)
      .stroke({ color: 0x9c6e29, width: 1, alpha: 0.16 });

    // Subtle brass corner ornaments on outer viewport frame
    const cornerSize = 18;
    const corners = [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [margin, h - margin, 1, -1],
      [w - margin, h - margin, -1, -1],
    ];
    for (const [cx0, cy0, dx, dy] of corners) {
      this.chartGfx
        .moveTo(cx0, cy0 + dy * cornerSize)
        .lineTo(cx0, cy0)
        .lineTo(cx0 + dx * cornerSize, cy0)
        .stroke({ color: 0xf1cf7a, width: 2.2, alpha: 0.45 });
      this.chartGfx.circle(cx0 + dx * 6, cy0 + dy * 6, 2).fill({ color: 0xf1cf7a, alpha: 0.45 });
    }

    // 3. Constellation lines & warm gold-leaf starfield
    const starCoords: Array<{ x: number; y: number }> = [];
    for (const s of this.stars) {
      const sx =
        (((s.nx * w - this.smoothPx * 22 * s.depth + this.time * 2.5 * s.depth) % (w + 20)) + (w + 20)) % (w + 20) -
        10;
      const sy = s.ny * h - this.smoothPy * 14 * s.depth;
      starCoords.push({ x: sx, y: sy });
    }

    for (const [i, j] of this.constellationPairs) {
      const a = starCoords[i];
      const b = starCoords[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < w * 0.25) {
        this.chartGfx.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xc8963e, width: 1, alpha: 0.14 });
      }
    }

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const { x: sx, y: sy } = starCoords[i];
      const tw = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(this.time * s.twinkleSpd + s.phase));
      this.chartGfx.circle(sx, sy, s.size).fill({ color: s.color, alpha: tw * 0.85 });
      if (s.cross) {
        const arm = s.size * (2.2 + tw * 1.1);
        this.fxAddGfx
          .moveTo(sx - arm, sy)
          .lineTo(sx + arm, sy)
          .moveTo(sx, sy - arm)
          .lineTo(sx, sy + arm)
          .stroke({ color: 0xf1cf7a, width: 1.1, alpha: tw * 0.45 });
      }
    }

    // 4. Grand Rotating Burnished Brass Celestial Orrery / Astrolabe
    const cx = w * 0.5 - this.smoothPx * 12;
    const cy = h * 0.5 - this.smoothPy * 9;
    const R = Math.min(w * 0.44, h * 0.58);

    // Outer engraved brass rings
    this.orreryGfx.circle(cx, cy, R * 1.04).stroke({ color: 0xc8963e, width: 2.2, alpha: 0.34 });
    this.orreryGfx.circle(cx, cy, R * 0.96).stroke({ color: 0x9c6e29, width: 1.2, alpha: 0.28 });
    this.orreryGfx.circle(cx, cy, R * 0.72).stroke({ color: 0xc8963e, width: 1.6, alpha: 0.24 });
    this.orreryGfx.circle(cx, cy, R * 0.48).stroke({ color: 0x9c6e29, width: 1.2, alpha: 0.2 });

    // 36 Astrolabe graduation ticks on outer brass bezel
    const rotOuter = this.time * 0.1;
    for (let i = 0; i < 36; i++) {
      const a = rotOuter + (i / 36) * Math.PI * 2;
      const major = i % 3 === 0;
      const rIn = major ? R * 0.91 : R * 0.97;
      this.orreryGfx
        .moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn)
        .lineTo(cx + Math.cos(a) * R * 1.04, cy + Math.sin(a) * R * 1.04)
        .stroke({ color: major ? 0xf1cf7a : 0xb5812b, width: major ? 2 : 1, alpha: major ? 0.42 : 0.25 });
    }

    // Counter-rotating brass compass rose & geometric inscribed octagon
    const rotMid = -this.time * 0.16;
    const octR = R * 0.72;
    for (let k = 0; k < 8; k++) {
      const a1 = rotMid + (k * Math.PI) / 4;
      const a2 = rotMid + ((k + 3) * Math.PI) / 4;
      this.orreryGfx
        .moveTo(cx + Math.cos(a1) * octR, cy + Math.sin(a1) * octR)
        .lineTo(cx + Math.cos(a2) * octR, cy + Math.sin(a2) * octR)
        .stroke({ color: 0xd9a441, width: 1.1, alpha: 0.18 });
    }

    // 5 Orbiting brass & crimson planetary spheres along ecliptic rings
    const planets = [
      { r: R * 0.96, spd: 0.28, off: 0.4, sz: 5.5, col: 0xf1cf7a },
      { r: R * 0.96, spd: 0.28, off: 3.54, sz: 4.5, col: 0xd98a32 },
      { r: R * 0.72, spd: -0.36, off: 1.2, sz: 5.2, col: 0xb83236 },
      { r: R * 0.72, spd: -0.36, off: 4.35, sz: 4.2, col: 0xf5e2b5 },
      { r: R * 0.48, spd: 0.5, off: 2.1, sz: 4.0, col: 0xf1cf7a },
    ];
    for (const pl of planets) {
      const a = this.time * pl.spd + pl.off;
      const ox = cx + Math.cos(a) * pl.r;
      const oy = cy + Math.sin(a) * pl.r;
      this.orreryGfx.circle(ox, oy, pl.sz + 3).stroke({ color: 0xc8963e, width: 1, alpha: 0.32 });
      this.orreryGfx.circle(ox, oy, pl.sz).fill({ color: pl.col, alpha: 0.72 });
      this.orreryGfx.circle(ox - 1, oy - 1, pl.sz * 0.42).fill({ color: 0xfff7e2, alpha: 0.85 });
    }

    // 5. Periodic Warm Gold Ink Comets
    this.cometCd -= dt;
    if (this.cometCd <= 0) {
      this.cometCd = 1.6 + Math.random() * 2.2;
      const startX = w * (0.2 + Math.random() * 0.8);
      const startY = -12;
      const ang = Math.PI * (0.65 + Math.random() * 0.12);
      const spd = 410 + Math.random() * 280;
      this.comets.push({
        x: startX,
        y: startY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        len: 65 + Math.random() * 75,
        color: Math.random() < 0.7 ? 0xf1cf7a : 0xe08a38,
        life: 0.9,
        maxLife: 0.9,
      });
    }
    for (let i = this.comets.length - 1; i >= 0; i--) {
      const m = this.comets[i];
      m.life -= dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life <= 0 || m.y > h + 90 || m.x < -120) {
        this.comets.splice(i, 1);
        continue;
      }
      const a = Math.min(1, m.life / m.maxLife);
      const mag = Math.hypot(m.vx, m.vy);
      const tx = m.x - (m.vx / mag) * m.len;
      const ty = m.y - (m.vy / mag) * m.len;
      this.fxAddGfx.moveTo(tx, ty).lineTo(m.x, m.y).stroke({ color: m.color, width: 2.8, alpha: 0.55 * a });
      this.fxAddGfx
        .moveTo((tx + m.x) * 0.5, (ty + m.y) * 0.5)
        .lineTo(m.x, m.y)
        .stroke({ color: 0xfff5d6, width: 1.4, alpha: 0.85 * a });
      this.fxAddGfx.circle(m.x, m.y, 3.2).fill({ color: 0xfff7e2, alpha: 0.9 * a });
    }

    // 6. Floating Candle Embers & Gold Dust Motes
    for (const mt of this.motes) {
      mt.y -= mt.vy * dt;
      mt.x += Math.sin(this.time * 1.2 + mt.driftPhase) * 14 * dt;
      if (mt.y < -12) {
        mt.y = h + 12;
        mt.x = Math.random() * w;
      }
      const fade = Math.min(1, mt.y / (h * 0.25)) * Math.min(1, (h - mt.y) / (h * 0.14));
      this.fxAddGfx.circle(mt.x, mt.y, mt.size * 1.8).fill({ color: mt.color, alpha: mt.alpha * 0.28 * fade });
      this.fxAddGfx.circle(mt.x, mt.y, mt.size).fill({ color: 0xfff4d6, alpha: mt.alpha * 0.78 * fade });
    }

    // 7. Interactive Click/Tap Brass Compass Bursts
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
        .stroke({ color: r.color, width: 2.8 * (1 - p), alpha: 0.82 * (1 - p) });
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
      sp.vx *= Math.pow(0.14, dt);
      sp.vy *= Math.pow(0.14, dt);
      const a = sp.life / sp.maxLife;
      this.fxAddGfx.circle(sp.x, sp.y, sp.size * a).fill({ color: sp.color, alpha: 0.9 * a });
    }
  }
}
