interface ChartStar {
  nx: number;
  ny: number;
  depth: number;
  size: number;
  color: string;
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
  color: string;
  life: number;
  maxLife: number;
}

interface CandleMote {
  x: number;
  y: number;
  vy: number;
  driftPhase: number;
  size: number;
  color: string;
  alpha: number;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BurstRing {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface CandleCloud {
  baseNx: number;
  baseNy: number;
  color: string;
  alpha: number;
  scale: number;
  phase: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/**
 * 60fps Canvas2D Candlelit Arcane Observatory & Engraved Brass Orrery Title Backdrop:
 * Exact faithful restoration of the original Title Screen atmosphere — warm mahogany
 * candlelight clouds (`#17100a` base), antique parchment star-chart meridian border,
 * golden-ink constellation stars, counter-rotating brass astrolabe & compass rose,
 * drifting candle embers, golden comets, parallax drift, and interactive brass-spark bursts.
 */
export class TitleBackdrop2D {
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;

  private readonly clouds: CandleCloud[] = [
    { baseNx: 0.2, baseNy: 0.26, color: '#9c5a22', alpha: 0.26, scale: 0.42, phase: 0 },
    { baseNx: 0.8, baseNy: 0.3, color: '#7a3418', alpha: 0.24, scale: 0.45, phase: 1.7 },
    { baseNx: 0.5, baseNy: 0.52, color: '#c8923a', alpha: 0.18, scale: 0.38, phase: 3.4 },
    { baseNx: 0.52, baseNy: 0.88, color: '#b86b24', alpha: 0.22, scale: 0.41, phase: 5.1 },
  ];

  private readonly stars: ChartStar[] = [];
  private readonly constellationPairs: Array<[number, number]> = [];
  private readonly comets: GoldComet[] = [];
  private readonly motes: CandleMote[] = [];
  private readonly sparks: BurstSpark[] = [];
  private readonly rings: BurstRing[] = [];

  private time = 0;
  private cometCd = 0.9;
  private smoothPx = 0;
  private smoothPy = 0;
  private initializedMotes = false;
  private visible = true;
  private cssW = 1280;
  private cssH = 720;

  constructor(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;

    const palette = ['#f7ebd2', '#f1cf7a', '#e4b252', '#fff7e2', '#d8a148', '#f5d68c'];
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

  setVisible(on: boolean): void {
    if (this.visible === on) return;
    this.visible = on;
    if (this.canvas) {
      this.canvas.style.display = on ? 'block' : 'none';
    }
  }

  resize(w: number, h: number): void {
    this.cssW = Math.max(320, w);
    this.cssH = Math.max(240, h);
    if (!this.canvas || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.cssW * dpr);
    this.canvas.height = Math.round(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  spawnClickBurst(x: number, y: number): void {
    const colors = ['#f1cf7a', '#d99b38', '#f8e7be', '#c9423a', '#fff5d6'];
    this.rings.push({ x, y, radius: 64, color: '#d9a441', life: 0.42, maxLife: 0.42 });
    this.rings.push({ x, y, radius: 38, color: '#f8dc8c', life: 0.3, maxLife: 0.3 });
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
    const cols = ['#f1cf7a', '#d99b38', '#f5e2b5', '#e07a32'];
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

  render(dt: number, normMouseX: number, normMouseY: number): void {
    if (!this.ctx || !this.visible) return;
    const ctx = this.ctx;
    const w = this.cssW;
    const h = this.cssH;

    this.time += dt;
    this.ensureMotes(w, h);

    const lerp = 1 - Math.exp(-dt * 4.2);
    this.smoothPx += (normMouseX - this.smoothPx) * lerp;
    this.smoothPy += (normMouseY - this.smoothPy) * lerp;

    // 0. Deep warm mahogany observatory base
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#17100a';
    ctx.fillRect(0, 0, w, h);

    // 1. Warm candlelight atmosphere washes
    const maxDim = Math.max(w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (const c of this.clouds) {
      const swayX = Math.sin(this.time * 0.25 + c.phase) * 26 - this.smoothPx * 14;
      const swayY = Math.cos(this.time * 0.2 + c.phase) * 18 - this.smoothPy * 10;
      const cx = c.baseNx * w + swayX;
      const cy = c.baseNy * h + swayY;
      const breathe = 1 + Math.sin(this.time * 0.6 + c.phase) * 0.06;
      const rad = maxDim * c.scale * breathe;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, hexToRgba(c.color, c.alpha));
      grad.addColorStop(0.55, hexToRgba(c.color, c.alpha * 0.38));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';

    // 2. Antique star-chart double border rules & brass corner ornaments
    const margin = Math.max(14, Math.min(w, h) * 0.025);
    ctx.strokeStyle = 'rgba(200, 150, 62, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);

    ctx.strokeStyle = 'rgba(156, 110, 41, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(margin + 5, margin + 5, w - (margin + 5) * 2, h - (margin + 5) * 2);

    const cornerSize = 18;
    const corners: Array<[number, number, number, number]> = [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [margin, h - margin, 1, -1],
      [w - margin, h - margin, -1, -1],
    ];
    ctx.strokeStyle = 'rgba(241, 207, 122, 0.45)';
    ctx.fillStyle = 'rgba(241, 207, 122, 0.45)';
    ctx.lineWidth = 2.2;
    for (const [cx0, cy0, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + dy * cornerSize);
      ctx.lineTo(cx0, cy0);
      ctx.lineTo(cx0 + dx * cornerSize, cy0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx0 + dx * 6, cy0 + dy * 6, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Constellation threads & twinkling gold-leaf starfield
    const starCoords: Array<{ x: number; y: number }> = [];
    for (const s of this.stars) {
      const sx =
        (((s.nx * w - this.smoothPx * 22 * s.depth + this.time * 2.5 * s.depth) % (w + 20)) + (w + 20)) % (w + 20) -
        10;
      const sy = s.ny * h - this.smoothPy * 14 * s.depth;
      starCoords.push({ x: sx, y: sy });
    }

    ctx.strokeStyle = 'rgba(200, 150, 62, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [i, j] of this.constellationPairs) {
      const a = starCoords[i];
      const b = starCoords[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < w * 0.25) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const { x: sx, y: sy } = starCoords[i];
      const tw = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(this.time * s.twinkleSpd + s.phase));
      ctx.fillStyle = hexToRgba(s.color, tw * 0.85);
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
      if (s.cross) {
        const arm = s.size * (2.2 + tw * 1.1);
        ctx.strokeStyle = hexToRgba('#f1cf7a', tw * 0.45);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      }
    }

    // 4. Grand Rotating Burnished Brass Celestial Orrery / Astrolabe
    const cx = w * 0.5 - this.smoothPx * 12;
    const cy = h * 0.5 - this.smoothPy * 9;
    const R = Math.min(w * 0.44, h * 0.58);

    const drawRing = (rad: number, color: string, width: number, alpha: number) => {
      ctx.strokeStyle = hexToRgba(color, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawRing(R * 1.04, '#c8963e', 2.2, 0.34);
    drawRing(R * 0.96, '#9c6e29', 1.2, 0.28);
    drawRing(R * 0.72, '#c8963e', 1.6, 0.24);
    drawRing(R * 0.48, '#9c6e29', 1.2, 0.2);

    // 36 Astrolabe graduation ticks on outer brass bezel
    const rotOuter = this.time * 0.1;
    for (let i = 0; i < 36; i++) {
      const a = rotOuter + (i / 36) * Math.PI * 2;
      const major = i % 3 === 0;
      const rIn = major ? R * 0.91 : R * 0.97;
      ctx.strokeStyle = major ? 'rgba(241, 207, 122, 0.42)' : 'rgba(181, 129, 43, 0.25)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * R * 1.04, cy + Math.sin(a) * R * 1.04);
      ctx.stroke();
    }

    // Counter-rotating brass compass rose & geometric inscribed octagon
    const rotMid = -this.time * 0.16;
    const octR = R * 0.72;
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a1 = rotMid + (k * Math.PI) / 4;
      const a2 = rotMid + ((k + 3) * Math.PI) / 4;
      ctx.moveTo(cx + Math.cos(a1) * octR, cy + Math.sin(a1) * octR);
      ctx.lineTo(cx + Math.cos(a2) * octR, cy + Math.sin(a2) * octR);
    }
    ctx.stroke();

    // 5 Orbiting brass & crimson planetary spheres
    const planets = [
      { r: R * 0.96, spd: 0.28, off: 0.4, sz: 5.5, col: '#f1cf7a' },
      { r: R * 0.96, spd: 0.28, off: 3.54, sz: 4.5, col: '#d98a32' },
      { r: R * 0.72, spd: -0.36, off: 1.2, sz: 5.2, col: '#b83236' },
      { r: R * 0.72, spd: -0.36, off: 4.35, sz: 4.2, col: '#f5e2b5' },
      { r: R * 0.48, spd: 0.5, off: 2.1, sz: 4.0, col: '#f1cf7a' },
    ];
    for (const pl of planets) {
      const a = this.time * pl.spd + pl.off;
      const ox = cx + Math.cos(a) * pl.r;
      const oy = cy + Math.sin(a) * pl.r;
      ctx.strokeStyle = 'rgba(200, 150, 62, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ox, oy, pl.sz + 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = hexToRgba(pl.col, 0.72);
      ctx.beginPath();
      ctx.arc(ox, oy, pl.sz, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 247, 226, 0.85)';
      ctx.beginPath();
      ctx.arc(ox - 1, oy - 1, pl.sz * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Additive pass for comets, embers, and click bursts
    ctx.globalCompositeOperation = 'lighter';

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
        color: Math.random() < 0.7 ? '#f1cf7a' : '#e08a38',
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
      ctx.strokeStyle = hexToRgba(m.color, 0.55 * a);
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#fff5d6', 0.85 * a);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo((tx + m.x) * 0.5, (ty + m.y) * 0.5);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      ctx.fillStyle = hexToRgba('#fff7e2', 0.9 * a);
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = hexToRgba(mt.color, mt.alpha * 0.28 * fade);
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, mt.size * 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hexToRgba('#fff4d6', mt.alpha * 0.78 * fade);
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, mt.size, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.strokeStyle = hexToRgba(r.color, 0.82 * (1 - p));
      ctx.lineWidth = 2.8 * (1 - p);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.25 + p * 0.85), 0, Math.PI * 2);
      ctx.stroke();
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
      ctx.fillStyle = hexToRgba(sp.color, 0.9 * a);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * a, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
  }
}
