import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { BiomeDef } from '../content/biomes';
import { SimPresentationEvent } from '../sim/core/types';
import { GameSimulation } from '../sim/simulation';
import { TILE_SIZE, TileType } from '../sim/world/tileGrid';
import { AssetRegistry } from './assetRegistry';

interface ActiveBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: number;
  life: number;
  maxLife: number;
}

interface ActiveLightning {
  points: Array<{ x: number; y: number }>;
  color: number;
  thick: boolean;
  life: number;
  maxLife: number;
}

interface ActiveRing {
  x: number;
  y: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
}

interface ActiveParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

interface ActiveAfterimage {
  sprite: Sprite;
  life: number;
  maxLife: number;
}

interface FloatingText {
  node: Text;
  life: number;
  maxLife: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hexColor(n: number): string {
  return '#' + (n & 0xffffff).toString(16).padStart(6, '0');
}

function shadeHex(n: number, delta: number): string {
  const r = clamp(((n >> 16) & 255) + delta, 0, 255);
  const g = clamp(((n >> 8) & 255) + delta, 0, 255);
  const b = clamp((n & 255) + delta, 0, 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Exquisite PixiJS v8 7-Layer WebGL2 Pixel Renderer:
 * - Handcrafted multi-tone 2px-grid pixel dungeon tilesets (per biome!) + banners + AO shadows
 * - Smooth Gaussian radial torchlight, chest/shrine/portal glows, and subtle screen vignette
 * - HD 32x32 / 64x64 transparent PNG sprites + sprite-based evolving held weapons
 * - Real 2.5D Y-Sort depth sorting + animated plasma doorway gates + enemy-bullets-on-top readability
 */
export class PixiRenderer {
  readonly app = new Application();
  readonly assets: AssetRegistry;
  private initialized = false;

  // World Layers
  private readonly worldRoot = new Container();
  private readonly floorLayer = new Container();
  private readonly gateGfx = new Graphics();
  private readonly torchLayer = new Container();
  private readonly lightLayer = new Container();
  private readonly telegraphGfx = new Graphics();
  private readonly propGfx = new Graphics();
  private readonly propLayer = new Container();
  private readonly entityLayer = new Container();
  private readonly playerVfxGfx = new Graphics();
  private readonly enemyBulletGfx = new Graphics();
  private readonly overlayLayer = new Container();
  private readonly crosshairGfx = new Graphics();

  // Screen-space atmospheric vignette
  private readonly vignetteGfx = new Graphics();

  // Persistent entity sprites
  private playerSprite!: Sprite;
  private playerWeaponSprite!: Sprite;
  private playerGlowSprite!: Sprite;
  private playerShadowGfx = new Graphics();
  private muzzleGlowSprite!: Sprite;
  private cloneSprite!: Sprite;

  private readonly enemySprites = new Map<number, { root: Container; sprite: Sprite; shadow: Graphics; hpBar: Graphics }>();
  private readonly crateSprites = new Map<number, Sprite>();
  private readonly chestSprites = new Map<number, { sprite: Sprite; glow: Sprite }>();
  private shrineSprite: Sprite | null = null;
  private shrineGlow: Sprite | null = null;
  private portalGlow: Sprite | null = null;
  private torchSprites: Array<{ sprite: Sprite; glow: Sprite; x: number; y: number; phase: number }> = [];
  private interactPrompt!: Text;

  // Floor chunk cache
  private bakedFloorKey = '';
  private floorChunkTextures: Texture[] = [];

  // VFX pools
  private beams: ActiveBeam[] = [];
  private lightnings: ActiveLightning[] = [];
  private rings: ActiveRing[] = [];
  private particles: ActiveParticle[] = [];
  private afterimages: ActiveAfterimage[] = [];
  private floatingTexts: FloatingText[] = [];

  // Camera
  camX = 0;
  camY = 0;
  zoom = 1.15;
  private zoomPulse = 0;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  hitstopSec = 0;

  constructor(private readonly canvas: HTMLCanvasElement, assets: AssetRegistry) {
    this.assets = assets;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.app.init({
      canvas: this.canvas,
      resizeTo: window,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      backgroundColor: 0x13101c,
      roundPixels: true,
    });

    this.entityLayer.sortableChildren = true;
    this.playerVfxGfx.blendMode = 'add';

    this.worldRoot.addChild(this.floorLayer);
    this.worldRoot.addChild(this.gateGfx);
    this.worldRoot.addChild(this.torchLayer);
    this.worldRoot.addChild(this.lightLayer);
    this.worldRoot.addChild(this.telegraphGfx);
    this.worldRoot.addChild(this.propGfx);
    this.worldRoot.addChild(this.propLayer);
    this.worldRoot.addChild(this.entityLayer);
    this.worldRoot.addChild(this.playerVfxGfx);
    this.worldRoot.addChild(this.enemyBulletGfx);
    this.worldRoot.addChild(this.overlayLayer);
    this.worldRoot.addChild(this.crosshairGfx);
    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.vignetteGfx);

    const kSet = this.assets.get('knight');
    this.playerSprite = new Sprite(kSet.frames[0]);
    this.playerSprite.anchor.set(0.5, 0.56);

    const wSet = this.assets.get('weapon_pistol');
    this.playerWeaponSprite = new Sprite(wSet.frames[0]);
    this.playerWeaponSprite.anchor.set(0.22, 0.5);

    this.muzzleGlowSprite = new Sprite(this.assets.glowTexture);
    this.muzzleGlowSprite.anchor.set(0.5);
    this.muzzleGlowSprite.blendMode = 'add';
    this.muzzleGlowSprite.tint = 0xffe46b;
    this.muzzleGlowSprite.visible = false;

    this.playerGlowSprite = new Sprite(this.assets.glowTexture);
    this.playerGlowSprite.anchor.set(0.5);
    this.playerGlowSprite.blendMode = 'add';
    this.playerGlowSprite.tint = 0xffe0a3;
    this.playerGlowSprite.alpha = 0.14;
    this.playerGlowSprite.scale.set(1.7);
    this.lightLayer.addChild(this.playerGlowSprite);

    this.cloneSprite = new Sprite(kSet.frames[0]);
    this.cloneSprite.anchor.set(0.5, 0.56);
    this.cloneSprite.alpha = 0.55;
    this.cloneSprite.tint = 0x7df5ff;

    this.entityLayer.addChild(this.playerShadowGfx);
    this.entityLayer.addChild(this.cloneSprite);
    this.entityLayer.addChild(this.playerSprite);
    this.entityLayer.addChild(this.playerWeaponSprite);
    this.entityLayer.addChild(this.muzzleGlowSprite);

    this.interactPrompt = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Microsoft YaHei", sans-serif',
        fontSize: 14,
        fontWeight: '900',
        fill: '#ffe875',
        stroke: { color: '#140e24', width: 4 },
      }),
    });
    this.interactPrompt.anchor.set(0.5);
    this.interactPrompt.visible = false;
    this.overlayLayer.addChild(this.interactPrompt);

    this.initialized = true;
  }

  /**
   * Paints authentic handcrafted 2px-pixel-art cobblestone flagstones, beveled 2.5D brick walls,
   * decorative wall banners, fluted rune pillars, and soft ambient-occlusion shadows into <=1440px GPU chunks.
   */
  private ensureFloorBaked(sim: GameSimulation): void {
    const key = `${sim.floorIndex}:${sim.floor.seed}`;
    if (this.bakedFloorKey === key) return;
    this.bakedFloorKey = key;

    this.floorLayer.removeChildren();
    for (const tex of this.floorChunkTextures) tex.destroy(true);
    this.floorChunkTextures = [];

    this.torchLayer.removeChildren();
    this.lightLayer.removeChildren();
    this.lightLayer.addChild(this.playerGlowSprite);
    this.torchSprites = [];
    this.clearDynamicSpriteCaches();

    const grid = sim.floor.grid;
    const biome: BiomeDef = sim.biome;
    const pal = biome.palette;
    this.app.renderer.background.color = pal.voidBg;

    const CHUNK_TILES = 36;
    const chunksX = Math.ceil(grid.cols / CHUNK_TILES);
    const chunksY = Math.ceil(grid.rows / CHUNK_TILES);

    for (let cy = 0; cy < chunksY; cy++) {
      for (let cx = 0; cx < chunksX; cx++) {
        const txStart = cx * CHUNK_TILES;
        const tyStart = cy * CHUNK_TILES;
        const txEnd = Math.min(grid.cols, txStart + CHUNK_TILES);
        const tyEnd = Math.min(grid.rows, tyStart + CHUNK_TILES);

        let hasContent = false;
        for (let ty = tyStart; ty < tyEnd && !hasContent; ty++) {
          for (let tx = txStart; tx < txEnd; tx++) {
            if (grid.get(tx, ty) !== TileType.VOID) {
              hasContent = true;
              break;
            }
          }
        }
        if (!hasContent) continue;

        const c = document.createElement('canvas');
        c.width = (txEnd - txStart) * TILE_SIZE;
        c.height = (tyEnd - tyStart) * TILE_SIZE;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;

        for (let ty = tyStart; ty < tyEnd; ty++) {
          for (let tx = txStart; tx < txEnd; tx++) {
            const t = grid.get(tx, ty);
            if (t === TileType.VOID) continue;
            const px = (tx - txStart) * TILE_SIZE;
            const py = (ty - tyStart) * TILE_SIZE;
            const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;

            if (t === TileType.FLOOR || t === TileType.GATE) {
              this.paintStoneFloorTile(ctx, px, py, hash, biome);

              // Soft Ambient Occlusion shadows from neighboring walls!
              if (grid.get(tx, ty - 1) === TileType.WALL) {
                const gTop = ctx.createLinearGradient(px, py, px, py + 16);
                gTop.addColorStop(0, 'rgba(8, 5, 16, 0.58)');
                gTop.addColorStop(1, 'rgba(8, 5, 16, 0)');
                ctx.fillStyle = gTop;
                ctx.fillRect(px, py, TILE_SIZE, 16);
              }
              if (grid.get(tx - 1, ty) === TileType.WALL) {
                const gLeft = ctx.createLinearGradient(px, py, px + 10, py);
                gLeft.addColorStop(0, 'rgba(8, 5, 16, 0.36)');
                gLeft.addColorStop(1, 'rgba(8, 5, 16, 0)');
                ctx.fillStyle = gLeft;
                ctx.fillRect(px, py, 10, TILE_SIZE);
              }
              if (grid.get(tx + 1, ty) === TileType.WALL) {
                const gRight = ctx.createLinearGradient(px + TILE_SIZE, py, px + TILE_SIZE - 10, py);
                gRight.addColorStop(0, 'rgba(8, 5, 16, 0.36)');
                gRight.addColorStop(1, 'rgba(8, 5, 16, 0)');
                ctx.fillStyle = gRight;
                ctx.fillRect(px + TILE_SIZE - 10, py, 10, TILE_SIZE);
              }
            } else if (t === TileType.WALL) {
              const floorBelow = grid.get(tx, ty + 1) === TileType.FLOOR || grid.get(tx, ty + 1) === TileType.GATE;
              this.paintWallTile(ctx, px, py, hash, floorBelow, biome);
            } else if (t === TileType.PILLAR) {
              this.paintStoneFloorTile(ctx, px, py, hash, biome);
              this.paintPillarTile(ctx, px, py, biome);
            }
          }
        }

        // Ornate carved stone room-center magic medallions!
        for (const r of sim.floor.rooms) {
          const lx = r.cx - txStart * TILE_SIZE;
          const ly = r.cy - tyStart * TILE_SIZE;
          if (lx < -170 || ly < -170 || lx > c.width + 170 || ly > c.height + 170) continue;
          this.paintRoomMedallion(ctx, lx, ly, r.type);
        }

        const tex = Texture.from(c);
        tex.source.scaleMode = 'nearest';
        this.floorChunkTextures.push(tex);
        const spr = new Sprite(tex);
        spr.x = txStart * TILE_SIZE;
        spr.y = tyStart * TILE_SIZE;
        this.floorLayer.addChild(spr);
      }
    }

    // Wall Torches + Smooth Gaussian Radial Light Halos!
    const tSet = this.assets.get('torch');
    for (let i = 0; i < sim.floor.torches.length; i++) {
      const t = sim.floor.torches[i];
      const spr = new Sprite(tSet.frames[0]);
      spr.anchor.set(0.5);
      spr.x = t.x;
      spr.y = t.y;
      spr.scale.set(tSet.baseScale);
      this.torchLayer.addChild(spr);

      const glow = new Sprite(this.assets.glowTexture);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = pal.torchGlow;
      glow.x = t.x;
      glow.y = t.y + 8;
      glow.scale.set(2.5);
      glow.alpha = 0.34;
      this.lightLayer.addChild(glow);

      this.torchSprites.push({ sprite: spr, glow, x: t.x, y: t.y, phase: i * 1.7 });
    }

    if (sim.player) {
      this.camX = sim.player.x;
      this.camY = sim.player.y;
    } else {
      const start = sim.floor.rooms[sim.floor.startRoomId];
      this.camX = start.cx;
      this.camY = start.cy;
    }
  }

  private paintStoneFloorTile(ctx: CanvasRenderingContext2D, px: number, py: number, hash: number, biome: BiomeDef): void {
    const pal = biome.palette;
    const baseNum = pal.floorTones[hash % pal.floorTones.length];
    const base = hexColor(baseNum);
    const hi = shadeHex(baseNum, 15);
    const lo = shadeHex(baseNum, -14);
    const grout = hexColor(pal.grout);

    // Base recessed grout
    ctx.fillStyle = grout;
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    const variant = hash % 6;
    if (variant <= 2) {
      // Single sculpted flagstone slab with beveled highlights & chipped corners
      ctx.fillStyle = base;
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.fillStyle = hi;
      ctx.fillRect(px + 4, py + 2, TILE_SIZE - 8, 2);
      ctx.fillRect(px + 2, py + 4, 2, TILE_SIZE - 8);
      ctx.fillStyle = lo;
      ctx.fillRect(px + 4, py + TILE_SIZE - 4, TILE_SIZE - 6, 2);
      ctx.fillRect(px + TILE_SIZE - 4, py + 4, 2, TILE_SIZE - 6);
      // Chipped stone corner pixels
      ctx.fillStyle = grout;
      ctx.fillRect(px + 2, py + 2, 2, 2);
      ctx.fillRect(px + TILE_SIZE - 4, py + TILE_SIZE - 4, 2, 2);
    } else {
      // Split twin-stone masonry slab (adds huge organic dungeon texture!)
      const splitY = variant === 3 ? 20 : 18;
      ctx.fillStyle = base;
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, splitY - 3);
      ctx.fillRect(px + 2, py + splitY + 1, TILE_SIZE - 4, TILE_SIZE - splitY - 3);
      ctx.fillStyle = hi;
      ctx.fillRect(px + 4, py + 2, TILE_SIZE - 8, 2);
      ctx.fillRect(px + 4, py + splitY + 1, TILE_SIZE - 8, 2);
      ctx.fillStyle = lo;
      ctx.fillRect(px + 2, py + splitY - 3, TILE_SIZE - 4, 2);
      ctx.fillRect(px + 2, py + TILE_SIZE - 4, TILE_SIZE - 4, 2);
    }

    // Subtle internal stone speckles
    if ((hash >> 4) % 3 === 0) {
      const sx = px + 8 + ((hash >> 8) % 20);
      const sy = py + 8 + ((hash >> 12) % 20);
      ctx.fillStyle = lo;
      ctx.fillRect(sx, sy, 4, 2);
      ctx.fillStyle = hi;
      ctx.fillRect(sx, sy - 2, 2, 2);
    }

    // Cracked tile detail
    if (hash % 11 === 0) {
      ctx.fillStyle = grout;
      ctx.fillRect(px + 10, py + 14, 6, 2);
      ctx.fillRect(px + 14, py + 16, 4, 2);
      ctx.fillRect(px + 18, py + 18, 6, 2);
    }

    // Biome-themed micro-accents (low-contrast & tasteful!)
    if (hash % 17 === 0) {
      if (biome.id === 'crypt_stone') {
        // Lush dungeon moss pixel tuft
        ctx.fillStyle = '#255c42';
        ctx.fillRect(px + 4, py + 4, 6, 4);
        ctx.fillStyle = '#38875b';
        ctx.fillRect(px + 6, py + 4, 4, 2);
        ctx.fillRect(px + 4, py + 8, 2, 2);
      } else if (biome.id === 'void_tomb') {
        // Tiny glowing amethyst shard
        ctx.fillStyle = '#6c34b8';
        ctx.fillRect(px + 6, py + 6, 4, 6);
        ctx.fillStyle = '#b97aff';
        ctx.fillRect(px + 6, py + 6, 2, 4);
      } else if (biome.id === 'inferno_lair') {
        // Glowing magma fissure peeking between stones!
        ctx.fillStyle = '#b83214';
        ctx.fillRect(px + 8, py + 20, 14, 2);
        ctx.fillStyle = '#ff8c24';
        ctx.fillRect(px + 12, py + 20, 6, 2);
      }
    }
  }

  private paintWallTile(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    hash: number,
    floorBelow: boolean,
    biome: BiomeDef
  ): void {
    const pal = biome.palette;
    const grout = hexColor(pal.grout);
    if (floorBelow) {
      // Sculpted 2.5D top wall face with cornice + shaded masonry bricks + baseboard molding!
      ctx.fillStyle = hexColor(pal.wallTop);
      ctx.fillRect(px, py, TILE_SIZE, 12);
      ctx.fillStyle = hexColor(pal.wallTrim);
      ctx.fillRect(px, py, TILE_SIZE, 3);
      ctx.fillStyle = shadeHex(pal.wallTop, -18);
      ctx.fillRect(px, py + 10, TILE_SIZE, 2);

      // Brick facade
      ctx.fillStyle = grout;
      ctx.fillRect(px, py + 12, TILE_SIZE, TILE_SIZE - 12);
      const b1 = hexColor(pal.wallBrick);
      const bHi = shadeHex(pal.wallBrick, 16);
      const bLo = shadeHex(pal.wallBrick, -14);

      // Row 1 bricks
      for (const [bx, bw] of [[2, 17], [21, 17]]) {
        ctx.fillStyle = b1;
        ctx.fillRect(px + bx, py + 14, bw, 9);
        ctx.fillStyle = bHi;
        ctx.fillRect(px + bx, py + 14, bw, 2);
        ctx.fillStyle = bLo;
        ctx.fillRect(px + bx, py + 21, bw, 2);
      }
      // Row 2 staggered bricks
      for (const [bx, bw] of [[0, 9], [11, 18], [31, 9]]) {
        ctx.fillStyle = b1;
        ctx.fillRect(px + bx, py + 25, bw, 9);
        ctx.fillStyle = bHi;
        ctx.fillRect(px + bx, py + 25, bw, 2);
        ctx.fillStyle = bLo;
        ctx.fillRect(px + bx, py + 32, bw, 2);
      }
      // Carved stone baseboard
      ctx.fillStyle = hexColor(pal.wallFace);
      ctx.fillRect(px, py + 36, TILE_SIZE, 4);
      ctx.fillStyle = hexColor(pal.wallTrim);
      ctx.fillRect(px, py + 36, TILE_SIZE, 1);

      // Decorative royal pixel wall banner on occasional wall tiles!
      if (hash % 13 === 0) {
        const bannerMain = biome.id === 'void_tomb' ? '#7a2ed1' : biome.id === 'inferno_lair' ? '#cc2936' : '#a82238';
        const bannerTrim = '#ffd452';
        ctx.fillStyle = '#181224';
        ctx.fillRect(px + 12, py + 13, 16, 22);
        ctx.fillStyle = bannerTrim;
        ctx.fillRect(px + 11, py + 12, 18, 3);
        ctx.fillStyle = bannerMain;
        ctx.fillRect(px + 14, py + 15, 12, 16);
        ctx.fillStyle = bannerTrim;
        ctx.fillRect(px + 18, py + 18, 4, 8);
        // Swallowtail notch
        ctx.fillStyle = hexColor(pal.wallBrick);
        ctx.fillRect(px + 18, py + 31, 4, 4);
      }
    } else {
      // Top-down masonry wall cap with subtle stone block tiling
      ctx.fillStyle = hexColor(pal.wallTop);
      ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      ctx.fillStyle = hexColor(pal.wallTrim);
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 3);
      ctx.fillStyle = shadeHex(pal.wallTop, -14);
      ctx.fillRect(px + 2, py + TILE_SIZE - 4, TILE_SIZE - 4, 2);
      ctx.strokeStyle = grout;
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    }
  }

  private paintPillarTile(ctx: CanvasRenderingContext2D, px: number, py: number, biome: BiomeDef): void {
    const pal = biome.palette;
    // Soft directional drop shadow
    ctx.fillStyle = 'rgba(8, 5, 16, 0.5)';
    ctx.fillRect(px + 6, py + 10, TILE_SIZE - 4, TILE_SIZE - 6);
    // Pedestal base
    ctx.fillStyle = '#161124';
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    ctx.fillStyle = hexColor(pal.pillarFace);
    ctx.fillRect(px + 4, py + TILE_SIZE - 16, TILE_SIZE - 8, 12);
    // Fluted vertical column ridges
    ctx.fillStyle = shadeHex(pal.pillarFace, 18);
    ctx.fillRect(px + 8, py + TILE_SIZE - 15, 4, 10);
    ctx.fillRect(px + 18, py + TILE_SIZE - 15, 4, 10);
    ctx.fillRect(px + 28, py + TILE_SIZE - 15, 4, 10);
    // Ornate beveled capital top
    ctx.fillStyle = hexColor(pal.pillarTop);
    ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 18);
    ctx.fillStyle = hexColor(pal.wallTrim);
    ctx.fillRect(px + 6, py + 6, TILE_SIZE - 12, 4);
    // Embedded Glowing Biome Jewel!
    ctx.fillStyle = '#161124';
    ctx.fillRect(px + 15, py + 12, 10, 10);
    ctx.fillStyle = hexColor(pal.gateColor);
    ctx.fillRect(px + 17, py + 14, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px + 17, py + 14, 2, 2);
  }

  private paintRoomMedallion(ctx: CanvasRenderingContext2D, lx: number, ly: number, type: string): void {
    const isBoss = type === 'boss';
    const isTreasure = type === 'treasure';
    const isShrine = type === 'shrine';
    const r = isBoss ? 116 : 84;
    const strokeCol = isBoss
      ? 'rgba(255, 72, 96, 0.28)'
      : isTreasure
        ? 'rgba(255, 212, 82, 0.3)'
        : isShrine
          ? 'rgba(72, 245, 255, 0.28)'
          : 'rgba(175, 160, 230, 0.14)';

    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    // Carved compass spokes
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(lx + Math.cos(a) * r * 0.76, ly + Math.sin(a) * r * 0.76);
      ctx.lineTo(lx + Math.cos(a) * r, ly + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  private clearDynamicSpriteCaches(): void {
    for (const entry of this.enemySprites.values()) this.entityLayer.removeChild(entry.root);
    this.enemySprites.clear();
    for (const spr of this.crateSprites.values()) this.propLayer.removeChild(spr);
    this.crateSprites.clear();
    for (const ch of this.chestSprites.values()) {
      this.propLayer.removeChild(ch.sprite);
      this.lightLayer.removeChild(ch.glow);
    }
    this.chestSprites.clear();
    if (this.shrineSprite) {
      this.propLayer.removeChild(this.shrineSprite);
      this.shrineSprite = null;
    }
    if (this.shrineGlow) {
      this.lightLayer.removeChild(this.shrineGlow);
      this.shrineGlow = null;
    }
    if (this.portalGlow) {
      this.lightLayer.removeChild(this.portalGlow);
      this.portalGlow = null;
    }
  }

  consumeEvents(events: SimPresentationEvent[]): void {
    const kSet = this.assets.get('knight');
    for (const ev of events) {
      switch (ev.type) {
        case 'shake':
          this.shakeMag = Math.min(20, Math.max(this.shakeMag, ev.mag));
          break;
        case 'hitstop':
          this.hitstopSec = Math.min(0.05, Math.max(this.hitstopSec, ev.sec));
          break;
        case 'zoom_pulse':
          this.zoomPulse = Math.max(this.zoomPulse, ev.amount);
          break;
        case 'beam':
          this.beams.push({ ...ev, maxLife: ev.life });
          break;
        case 'lightning':
          this.lightnings.push({ ...ev, thick: !!ev.thick, maxLife: ev.life });
          break;
        case 'ring':
          this.rings.push({ ...ev, maxLife: ev.life });
          break;
        case 'burst':
          if (this.particles.length < 320) {
            for (let i = 0; i < ev.count; i++) {
              const a = Math.random() * Math.PI * 2;
              const s = ev.speed * (0.3 + Math.random() * 0.7);
              const life = 0.22 + Math.random() * 0.24;
              this.particles.push({
                x: ev.x,
                y: ev.y,
                vx: Math.cos(a) * s,
                vy: Math.sin(a) * s,
                size: 3 + Math.random() * 4,
                color: ev.color,
                life,
                maxLife: life,
              });
            }
          }
          break;
        case 'text': {
          if (this.floatingTexts.length > 42) {
            const old = this.floatingTexts.shift()!;
            this.overlayLayer.removeChild(old.node);
            old.node.destroy();
          }
          const node = new Text({
            text: ev.text,
            style: new TextStyle({
              fontFamily: '"Microsoft YaHei", sans-serif',
              fontSize: ev.size,
              fontWeight: '900',
              fill: ev.color,
              stroke: { color: '#120b1c', width: 3.5 },
            }),
          });
          node.anchor.set(0.5);
          node.x = ev.x;
          node.y = ev.y;
          this.overlayLayer.addChild(node);
          this.floatingTexts.push({ node, life: 0.6, maxLife: 0.6 });
          break;
        }
        case 'afterimage': {
          const spr = new Sprite(kSet.flashFrames[0]);
          spr.anchor.set(0.5, 0.56);
          const ds = kSet.baseScale * (ev.scale / 3.0);
          spr.x = ev.x;
          spr.y = ev.y;
          spr.scale.set(ev.flipX ? -ds : ds, ds);
          spr.tint = 0x7df5ff;
          spr.alpha = 0.45;
          spr.zIndex = Math.round(ev.y) - 2;
          this.entityLayer.addChild(spr);
          this.afterimages.push({ sprite: spr, life: 0.18, maxLife: 0.18 });
          break;
        }
      }
    }
  }

  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    return {
      x: (clientX - sw / 2) / this.zoom + this.camX,
      y: (clientY - sh / 2) / this.zoom + this.camY,
    };
  }

  render(sim: GameSimulation, dt: number, mouseScreenX: number, mouseScreenY: number, autoFire: boolean): void {
    if (!this.initialized) return;
    this.ensureFloorBaked(sim);

    if (this.shakeMag > 0.1) {
      this.shakeX = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeMag *= Math.pow(0.0008, dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
    if (this.zoomPulse > 0.001) this.zoomPulse *= Math.pow(0.015, dt);
    else this.zoomPulse = 0;

    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const baseZoom = clamp(Math.min(sw / 980, sh / 640), 0.9, 1.55);
    this.zoom = baseZoom * (1 + this.zoomPulse);

    const worldMouse = this.screenToWorld(mouseScreenX, mouseScreenY);
    if (sim.player) {
      const lookX = clamp((worldMouse.x - sim.player.x) * 0.12, -75, 75);
      const lookY = clamp((worldMouse.y - sim.player.y) * 0.12, -55, 55);
      const lerp = 1 - Math.pow(0.0003, dt);
      this.camX += (sim.player.x + lookX - this.camX) * lerp;
      this.camY += (sim.player.y + lookY - this.camY) * lerp;
    }

    this.worldRoot.position.set(Math.round(sw / 2 + this.shakeX * this.zoom), Math.round(sh / 2 + this.shakeY * this.zoom));
    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.pivot.set(Math.round(this.camX), Math.round(this.camY));

    // Flickering Wall Torches + Smooth Gaussian Radial Light Halos!
    const torchFrames = this.assets.get('torch').frames;
    for (const ts of this.torchSprites) {
      const fIdx = Math.floor(sim.simTime * 8 + ts.phase) % torchFrames.length;
      ts.sprite.texture = torchFrames[fIdx];
      const breathe = 2.3 + Math.sin(sim.simTime * 9 + ts.phase) * 0.22;
      ts.glow.scale.set(breathe);
      ts.glow.alpha = 0.28 + Math.sin(sim.simTime * 13 + ts.phase) * 0.06;
    }

    // Animated Plasma Laser Doorway Gates (replaces flat wireframe boxes!)
    this.renderPlasmaGates(sim);

    if (!sim.player) return;

    this.playerGlowSprite.x = sim.player.x;
    this.playerGlowSprite.y = sim.player.y;

    this.renderTelegraphsAndZones(sim);
    this.renderPropsAndPickups(sim);
    this.renderEntitiesYSorted(sim);
    this.renderPlayerVfx(sim, dt);
    this.renderEnemyBullets(sim);
    this.renderOverlay(sim, dt, worldMouse.x, worldMouse.y, autoFire);
    this.renderVignette(sw, sh);
  }

  private renderPlasmaGates(sim: GameSimulation): void {
    const g = this.gateGfx;
    g.clear();
    const col = sim.biome.palette.gateColor;
    const pulse = 0.72 + Math.sin(sim.simTime * 12) * 0.24;

    for (const room of sim.floor.rooms) {
      if (room.state !== 'locked') continue;
      for (const gt of room.gateTiles) {
        const gx = gt.tx * TILE_SIZE;
        const gy = gt.ty * TILE_SIZE;
        // Metal emitter floor strips
        g.rect(gx + 2, gy + 2, TILE_SIZE - 4, 6).fill({ color: 0x262038 });
        g.rect(gx + 2, gy + TILE_SIZE - 8, TILE_SIZE - 4, 6).fill({ color: 0x262038 });
        // Translucent energy field + twin glowing plasma bars!
        g.rect(gx + 3, gy + 7, TILE_SIZE - 6, TILE_SIZE - 14).fill({ color: col, alpha: 0.16 * pulse });
        for (const bx of [gx + 12, gx + 28]) {
          g.moveTo(bx, gy + 5).lineTo(bx, gy + TILE_SIZE - 5).stroke({ width: 5, color: col, alpha: 0.6 * pulse });
          g.moveTo(bx, gy + 5).lineTo(bx, gy + TILE_SIZE - 5).stroke({ width: 2, color: 0xffffff, alpha: 0.9 * pulse });
        }
      }
    }
  }

  private renderTelegraphsAndZones(sim: GameSimulation): void {
    const g = this.telegraphGfx;
    g.clear();
    const p = sim.player;

    if (p.drainAuraRadius > 0) {
      g.circle(p.x, p.y, p.drainAuraRadius).fill({ color: 0xff2850, alpha: 0.08 });
      g.circle(p.x, p.y, p.drainAuraRadius).stroke({ width: 2, color: 0xff3b5f, alpha: 0.5 });
    }
    if (p.lowHpRage && p.hp < sim.stats.get('maxHp') * 0.55) {
      g.circle(p.x, p.y + 4, 32 + Math.sin(sim.simTime * 8) * 4).stroke({ width: 2.5, color: 0x4dff88, alpha: 0.65 });
    }

    for (const z of sim.zones) {
      if (z.kind === 'enemy_bomb') {
        const prog = 1 - z.life / z.maxLife;
        g.circle(z.x, z.y, z.radius).fill({ color: 0xff2d2d, alpha: 0.12 });
        g.circle(z.x, z.y, z.radius * prog).fill({ color: 0xff5a28, alpha: 0.3 });
        g.circle(z.x, z.y, z.radius).stroke({ width: 2.2, color: 0xff5555, alpha: 0.9 });
        // Stylized target crosshair ticks
        const tk = 10;
        g.moveTo(z.x - z.radius - 4, z.y).lineTo(z.x - z.radius + tk, z.y)
          .moveTo(z.x + z.radius - tk, z.y).lineTo(z.x + z.radius + 4, z.y)
          .moveTo(z.x, z.y - z.radius - 4).lineTo(z.x, z.y - z.radius + tk)
          .moveTo(z.x, z.y + z.radius - tk).lineTo(z.x, z.y + z.radius + 4)
          .stroke({ width: 2, color: 0xffd452, alpha: 0.85 });
      } else if (z.kind === 'vortex') {
        g.circle(z.x, z.y, z.radius).fill({ color: 0x6f29d9, alpha: 0.16 });
        g.circle(z.x, z.y, z.radius * 0.42).fill({ color: 0x110524, alpha: 0.72 });
        g.circle(z.x, z.y, z.radius * 0.72).stroke({ width: 2.5, color: 0xd19eff, alpha: 0.8 });
      }
    }

    for (const sp of sim.spawnPortals) {
      const prog = 1 - sp.timer / sp.maxTimer;
      const r = (sp.isBoss ? 54 : sp.elite ? 34 : 24) * (0.4 + 0.6 * prog);
      g.circle(sp.x, sp.y, r).fill({ color: sp.color, alpha: 0.22 });
      g.circle(sp.x, sp.y, r).stroke({ width: sp.isBoss ? 3.5 : 2.2, color: sp.isBoss ? 0xff384b : sp.color });
      g.circle(sp.x, sp.y, r * 0.55).stroke({ width: 1.5, color: 0xffffff, alpha: 0.6 });
    }

    for (const e of sim.enemies) {
      if (e.brain === 'archer' && e.aiState === 'aiming') {
        g.moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 400, e.y + Math.sin(e.aimAngle) * 400)
          .stroke({ width: 1.8, color: 0xff4a4a, alpha: 0.65 });
      } else if ((e.brain === 'charger' || e.brain === 'boss_cannon') && e.aiState === 'telegraph') {
        const len = 320;
        const hw = e.radius * 0.7;
        const ca = Math.cos(e.aimAngle);
        const sa = Math.sin(e.aimAngle);
        const px = -sa * hw;
        const py = ca * hw;
        const polyPts = [
          e.x + px, e.y + py,
          e.x + ca * len + px, e.y + sa * len + py,
          e.x + ca * len - px, e.y + sa * len - py,
          e.x - px, e.y - py,
        ];
        g.poly(polyPts).fill({ color: 0xff3232, alpha: 0.22 });
        g.poly(polyPts).stroke({ width: 2, color: 0xff5252, alpha: 0.85 });
      } else if ((e.brain === 'boss_necro' && e.aiState === 'laser_windup') || (e.brain === 'boss_dragon' && e.aiState === 'breath_windup')) {
        const angles = e.brain === 'boss_dragon' && e.phase >= 2 ? [e.aimAngle, e.aimAngle + Math.PI * 0.55] : [e.aimAngle];
        for (const a of angles) {
          g.moveTo(e.x, e.y).lineTo(e.x + Math.cos(a) * 900, e.y + Math.sin(a) * 900).stroke({ width: 3, color: 0xff4242, alpha: 0.8 });
        }
      }
    }
  }

  private renderPropsAndPickups(sim: GameSimulation): void {
    const g = this.propGfx;
    g.clear();

    // Crates
    const crateSet = this.assets.get('crate');
    const aliveCrates = new Set<number>();
    for (const cr of sim.crates) {
      aliveCrates.add(cr.id);
      let spr = this.crateSprites.get(cr.id);
      if (!spr) {
        spr = new Sprite(crateSet.frames[0]);
        spr.anchor.set(0.5);
        spr.scale.set(crateSet.baseScale);
        this.propLayer.addChild(spr);
        this.crateSprites.set(cr.id, spr);
      }
      spr.x = cr.x;
      spr.y = cr.y;
      spr.texture = cr.hitFlash > 0 ? crateSet.flashFrames[0] : crateSet.frames[0];
      g.ellipse(cr.x, cr.y + 18, 20, 7).fill({ color: 0x000000, alpha: 0.42 });
    }
    for (const [id, spr] of this.crateSprites.entries()) {
      if (!aliveCrates.has(id)) {
        this.propLayer.removeChild(spr);
        this.crateSprites.delete(id);
      }
    }

    // Golden Chests + Soft Radial Gold Halo!
    const chestSet = this.assets.get('chest');
    const cFrame = Math.floor(sim.simTime * 4) % chestSet.frames.length;
    const aliveChests = new Set<number>();
    for (const ch of sim.chests) {
      if (ch.opened) continue;
      aliveChests.add(ch.id);
      let rec = this.chestSprites.get(ch.id);
      if (!rec) {
        const sprite = new Sprite(chestSet.frames[0]);
        sprite.anchor.set(0.5);
        sprite.scale.set(chestSet.baseScale);
        this.propLayer.addChild(sprite);

        const glow = new Sprite(this.assets.glowTexture);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = 0xffd452;
        glow.scale.set(1.5);
        this.lightLayer.addChild(glow);

        rec = { sprite, glow };
        this.chestSprites.set(ch.id, rec);
      }
      const bobY = Math.sin(ch.bob) * 3.5;
      rec.sprite.x = ch.x;
      rec.sprite.y = ch.y + bobY;
      rec.sprite.texture = chestSet.frames[cFrame];
      rec.glow.x = ch.x;
      rec.glow.y = ch.y;
      rec.glow.alpha = 0.36 + Math.sin(sim.simTime * 5) * 0.08;
      g.ellipse(ch.x, ch.y + 20, 22, 8).fill({ color: 0x000000, alpha: 0.48 });
    }
    for (const [id, rec] of this.chestSprites.entries()) {
      if (!aliveChests.has(id)) {
        this.propLayer.removeChild(rec.sprite);
        this.lightLayer.removeChild(rec.glow);
        this.chestSprites.delete(id);
      }
    }

    // Mysterious Shrine Altar + Soft Cyan-Violet Halo
    if (sim.shrine) {
      const shSet = this.assets.get('shrine');
      if (!this.shrineSprite) {
        this.shrineSprite = new Sprite(shSet.frames[0]);
        this.shrineSprite.anchor.set(0.5);
        this.shrineSprite.scale.set(shSet.baseScale);
        this.propLayer.addChild(this.shrineSprite);

        this.shrineGlow = new Sprite(this.assets.glowTexture);
        this.shrineGlow.anchor.set(0.5);
        this.shrineGlow.blendMode = 'add';
        this.shrineGlow.tint = 0x48f5ff;
        this.shrineGlow.scale.set(1.8);
        this.lightLayer.addChild(this.shrineGlow);
      }
      this.shrineSprite.x = sim.shrine.x;
      this.shrineSprite.y = sim.shrine.y;
      this.shrineSprite.alpha = sim.shrine.used ? 0.45 : 1;
      this.shrineSprite.texture = shSet.frames[Math.floor(sim.simTime * 3) % shSet.frames.length];
      g.ellipse(sim.shrine.x, sim.shrine.y + 24, 26, 9).fill({ color: 0x000000, alpha: 0.48 });
      if (this.shrineGlow) {
        this.shrineGlow.x = sim.shrine.x;
        this.shrineGlow.y = sim.shrine.y - 6;
        this.shrineGlow.visible = !sim.shrine.used;
        this.shrineGlow.alpha = 0.34 + Math.sin(sim.simTime * 4) * 0.08;
      }
    }

    // Multi-Ring Swirling Next-Floor Boss Portal!
    if (sim.portal && sim.portal.active) {
      const col = sim.biome.palette.portalColor;
      if (!this.portalGlow) {
        this.portalGlow = new Sprite(this.assets.glowTexture);
        this.portalGlow.anchor.set(0.5);
        this.portalGlow.blendMode = 'add';
        this.portalGlow.tint = col;
        this.portalGlow.scale.set(2.3);
        this.lightLayer.addChild(this.portalGlow);
      }
      this.portalGlow.x = sim.portal.x;
      this.portalGlow.y = sim.portal.y;
      this.portalGlow.alpha = 0.45 + Math.sin(sim.simTime * 6) * 0.1;

      const r = 36 + Math.sin(sim.simTime * 5) * 3;
      g.circle(sim.portal.x, sim.portal.y, r).fill({ color: 0x14082b, alpha: 0.92 });
      g.circle(sim.portal.x, sim.portal.y, r).stroke({ width: 4, color: col });
      g.circle(sim.portal.x, sim.portal.y, r * 0.66).stroke({ width: 2.5, color: 0xffffff, alpha: 0.85 });
      for (let i = 0; i < 6; i++) {
        const a = sim.simTime * 2.6 + (i / 6) * Math.PI * 2;
        g.circle(sim.portal.x + Math.cos(a) * r * 0.82, sim.portal.y + Math.sin(a) * r * 0.82, 3.5).fill({ color: 0xffffff });
      }
    }

    // Pickups (Faceted XP Gems, Ruby Potions, Magnet Orbs)
    const bob = Math.sin(sim.simTime * 7) * 2.5;
    for (const pk of sim.pickups) {
      if (pk.kind === 'xp') {
        const col = pk.tier === 'gold' ? 0xffd452 : 0x48f5ff;
        const sz = pk.tier === 'gold' ? 7 : 5.5;
        const py = pk.y + bob * 0.6;
        g.poly([pk.x, py - sz - 2, pk.x + sz + 2, py, pk.x, py + sz + 2, pk.x - sz - 2, py]).fill({ color: 0x120b1f });
        g.poly([pk.x, py - sz, pk.x + sz, py, pk.x, py + sz, pk.x - sz, py]).fill({ color: col });
        g.rect(pk.x - 2, py - sz * 0.55, 2.5, 2.5).fill({ color: 0xffffff });
      } else if (pk.kind === 'heart') {
        const py = pk.y + bob;
        g.circle(pk.x, py, 10).fill({ color: 0x15101f });
        g.circle(pk.x, py, 8).fill({ color: 0xff385c });
        g.rect(pk.x - 4, py - 1.5, 8, 3).fill({ color: 0xffffff });
        g.rect(pk.x - 1.5, py - 4, 3, 8).fill({ color: 0xffffff });
      } else if (pk.kind === 'magnet') {
        const py = pk.y + bob;
        g.circle(pk.x, py, 11).fill({ color: 0x15101f });
        g.circle(pk.x, py, 8.5).fill({ color: 0x38e8ff });
        g.circle(pk.x, py, 4).fill({ color: 0xffffff });
      }
    }
  }

  private renderEntitiesYSorted(sim: GameSimulation): void {
    const p = sim.player;
    const scaleRatio = sim.stats.get('scale') / 3.0;
    const kSet = this.assets.get('knight');
    const ds = kSet.baseScale * scaleRatio;
    const pFrame = Math.floor(p.animTimer) % kSet.frames.length;
    const walkBob = Math.hypot(p.vx, p.vy) > 10 ? Math.abs(Math.sin(p.animTimer * 1.4)) * 3.5 : Math.sin(sim.simTime * 4) * 1;

    // Ground shadow + crisp Shield ring
    this.playerShadowGfx.clear();
    this.playerShadowGfx.zIndex = Math.round(p.y) - 1;
    this.playerShadowGfx.ellipse(p.x, p.y + 20 * scaleRatio, 17 * scaleRatio, 7 * scaleRatio).fill({ color: 0x000000, alpha: 0.45 });
    if (p.shield > 0) {
      const sr = 28 * scaleRatio;
      this.playerShadowGfx.circle(p.x, p.y, sr).fill({ color: 0x38e8ff, alpha: 0.12 });
      this.playerShadowGfx.circle(p.x, p.y, sr).stroke({ width: 2, color: 0x38e8ff, alpha: 0.85 });
    }

    // HD Knight Sprite
    this.playerSprite.texture = p.hurtFlash > 0 ? kSet.flashFrames[pFrame] : kSet.frames[pFrame];
    this.playerSprite.x = p.x;
    this.playerSprite.y = p.y - walkBob;
    this.playerSprite.scale.set(p.facingLeft ? -ds : ds, ds);
    this.playerSprite.alpha = p.invulnTimer > 0 && Math.floor(sim.simTime * 24) % 2 === 0 ? 0.55 : 1;
    this.playerSprite.zIndex = Math.round(p.y);

    // HD Evolving Pixel Weapon Sprite!
    let wKey = 'weapon_pistol';
    if (p.gatlingEnabled || p.awakenings.has('awaken_rapid')) wKey = 'weapon_gatling';
    else if (p.awakenings.has('awaken_storm') || (p.cardStacks.get('triple_laser') ?? 0) > 0) wKey = 'weapon_staff';
    else if (p.awakenings.has('awaken_tank') || (p.cardStacks.get('titan_body') ?? 0) > 0) wKey = 'weapon_cannon';

    const wSet = this.assets.get(wKey);
    const wFrame = wSet.frames.length > 1 ? Math.floor(sim.simTime * 22) % wSet.frames.length : 0;
    const wScale = wSet.baseScale * scaleRatio;
    const flipW = Math.cos(p.aimAngle) < 0;
    const recoil = p.recoil * 7;

    this.playerWeaponSprite.texture = wSet.frames[wFrame];
    this.playerWeaponSprite.x = p.x - Math.cos(p.aimAngle) * recoil;
    this.playerWeaponSprite.y = p.y + 4 * scaleRatio - walkBob - Math.sin(p.aimAngle) * recoil;
    this.playerWeaponSprite.rotation = p.aimAngle;
    this.playerWeaponSprite.scale.set(wScale, flipW ? -wScale : wScale);
    this.playerWeaponSprite.zIndex = Math.round(p.y) + 1;

    if (p.muzzleFlash > 0) {
      this.muzzleGlowSprite.visible = true;
      this.muzzleGlowSprite.x = p.x + Math.cos(p.aimAngle) * (34 * scaleRatio);
      this.muzzleGlowSprite.y = p.y + 4 * scaleRatio + Math.sin(p.aimAngle) * (34 * scaleRatio);
      this.muzzleGlowSprite.scale.set(0.45 * scaleRatio);
      this.muzzleGlowSprite.zIndex = Math.round(p.y) + 2;
    } else {
      this.muzzleGlowSprite.visible = false;
    }

    // Mirror Clone
    this.cloneSprite.visible = p.hasClone;
    if (p.hasClone) {
      this.cloneSprite.texture = kSet.frames[pFrame];
      this.cloneSprite.x = p.cloneX;
      this.cloneSprite.y = p.cloneY - walkBob * 0.7;
      this.cloneSprite.scale.set(p.facingLeft ? -ds * 0.88 : ds * 0.88, ds * 0.88);
      this.cloneSprite.zIndex = Math.round(p.cloneY);
    }

    // Enemies & Giant HD Bosses with Y-Sort!
    const aliveIds = new Set<number>();
    for (const e of sim.enemies) {
      aliveIds.add(e.id);
      let rec = this.enemySprites.get(e.id);
      const set = this.assets.get(e.spriteKey);
      if (!rec) {
        const root = new Container();
        const shadow = new Graphics();
        const sprite = new Sprite(set.frames[0]);
        sprite.anchor.set(0.5, 0.56);
        const hpBar = new Graphics();
        root.addChild(shadow, sprite, hpBar);
        this.entityLayer.addChild(root);
        rec = { root, sprite, shadow, hpBar };
        this.enemySprites.set(e.id, rec);
      }

      const hop = e.isBoss ? Math.sin(sim.simTime * 4) * 2.5 : Math.abs(Math.sin(e.animTimer)) * 3;
      rec.root.x = e.x;
      rec.root.y = e.y;
      rec.root.zIndex = Math.round(e.y);

      const fIdx = Math.floor(e.animTimer) % set.frames.length;
      rec.sprite.texture = e.hitFlash > 0 ? set.flashFrames[fIdx] : set.frames[fIdx];
      rec.sprite.y = -hop;

      const eliteMult = e.elite ? 1.22 : 1.0;
      const drawScale = set.baseScale * eliteMult;
      const sx = drawScale * (1 + e.squash * 0.22);
      const sy = drawScale * (1 - e.squash * 0.18);
      rec.sprite.scale.set(e.facingLeft ? -sx : sx, sy);

      rec.shadow.clear();
      rec.shadow.ellipse(0, e.radius * 0.85, e.radius * 0.95, e.radius * 0.42).fill({ color: 0x000000, alpha: 0.46 });
      if (e.elite || (e.isBoss && e.phase >= 2)) {
        rec.shadow.circle(0, 0, e.radius + 9).stroke({ width: 2.5, color: e.isBoss ? 0xff4d2e : 0xffd452 });
      }

      rec.hpBar.clear();
      if (!e.isBoss && (e.hp < e.maxHp || e.elite)) {
        const bw = Math.max(30, e.radius * 1.9);
        const bx = -bw / 2;
        const by = -e.radius - 16;
        rec.hpBar.rect(bx - 1, by - 1, bw + 2, 5).fill({ color: 0x000000, alpha: 0.8 });
        rec.hpBar.rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 3).fill({ color: e.elite ? 0xffd452 : 0xff4757 });
      }
    }

    for (const [id, rec] of this.enemySprites.entries()) {
      if (!aliveIds.has(id)) {
        this.entityLayer.removeChild(rec.root);
        rec.root.destroy({ children: true });
        this.enemySprites.delete(id);
      }
    }
  }

  private renderPlayerVfx(sim: GameSimulation, dt: number): void {
    const g = this.playerVfxGfx;
    g.clear();
    const p = sim.player;

    // Luminous Soul Orbs + Curved Comet Tails + Awakened Laser Ring
    if (p.orbPositions.length > 0) {
      const aw = p.awakenings.has('awaken_vamp');
      const orbR = aw ? 13 : 10;
      if (aw && p.orbPositions.length >= 2) {
        g.moveTo(p.orbPositions[0].x, p.orbPositions[0].y);
        for (let i = 1; i <= p.orbPositions.length; i++) {
          const pt = p.orbPositions[i % p.orbPositions.length];
          g.lineTo(pt.x, pt.y);
        }
        g.stroke({ width: 5, color: 0xc06bff, alpha: 0.75 });
      }
      for (const op of p.orbPositions) {
        const orbCol = aw ? 0xff4fd8 : 0xa855f7;
        g.circle(op.x, op.y, orbR * 2.0).fill({ color: orbCol, alpha: 0.22 });
        g.circle(op.x, op.y, orbR * 1.15).fill({ color: orbCol, alpha: 0.65 });
        g.circle(op.x, op.y, orbR * 0.55).fill({ color: 0xffffff, alpha: 0.98 });
      }
    }

    // Glowing Shaped Player Projectiles + Smooth Tapered Comet Trails
    const projs = sim.playerProjectiles.getRawArray();
    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      if (!pr.active) continue;
      if (pr.trail.length > 1) {
        for (let t = 1; t < pr.trail.length; t++) {
          const f = t / pr.trail.length;
          g.moveTo(pr.trail[t - 1].x, pr.trail[t - 1].y)
            .lineTo(pr.trail[t].x, pr.trail[t].y)
            .stroke({ width: pr.radius * f * 1.15, color: pr.color, alpha: f * 0.45 });
        }
      }
      const ang = Math.atan2(pr.vy, pr.vx);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      if (pr.shape === 'rocket') {
        g.circle(pr.x, pr.y, 13).fill({ color: pr.color, alpha: 0.35 });
        g.circle(pr.x, pr.y, 7.5).fill({ color: pr.color, alpha: 0.95 });
        g.circle(pr.x + ca * 3, pr.y + sa * 3, 4).fill({ color: 0xffffff });
      } else if (pr.shape === 'axe') {
        g.circle(pr.x, pr.y, 11).fill({ color: pr.color, alpha: 0.32 });
        g.circle(pr.x, pr.y, 7).fill({ color: pr.color, alpha: 0.9 });
        g.circle(pr.x, pr.y, 3.2).fill({ color: 0xffe588 });
      } else {
        g.moveTo(pr.x - ca * 10, pr.y - sa * 10)
          .lineTo(pr.x + ca * 10, pr.y + sa * 10)
          .stroke({ width: 9, color: pr.color, alpha: 0.32 });
        g.moveTo(pr.x - ca * 9, pr.y - sa * 9)
          .lineTo(pr.x + ca * 9, pr.y + sa * 9)
          .stroke({ width: 4.8, color: pr.color, alpha: 0.95 });
        g.moveTo(pr.x - ca * 4, pr.y - sa * 4)
          .lineTo(pr.x + ca * 7, pr.y + sa * 7)
          .stroke({ width: 2.2, color: 0xffffff });
      }
    }

    // Shockwave Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const curR = r.radius * (0.25 + 0.75 * prog);
      g.circle(r.x, r.y, curR).fill({ color: r.color, alpha: (1 - prog) * 0.14 });
      g.circle(r.x, r.y, curR).stroke({ width: 6 * (1 - prog) + 2, color: r.color, alpha: 1 - prog });
    }

    // Beams with Outer Bloom Halo
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.beams.splice(i, 1);
        continue;
      }
      const a = Math.min(1, (b.life / b.maxLife) * 1.4);
      g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: b.width * 1.6, color: b.color, alpha: a * 0.28 });
      g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: b.width, color: b.color, alpha: a * 0.9 });
      g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: b.width * 0.38, color: 0xffffff, alpha: a });
    }

    // Lightning Bolts with Outer Halo
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.lightnings.splice(i, 1);
        continue;
      }
      const a = l.life / l.maxLife;
      const pts: Array<{ x: number; y: number }> = [l.points[0]];
      for (let k = 1; k < l.points.length; k++) {
        const prev = l.points[k - 1];
        const cur = l.points[k];
        pts.push({ x: (prev.x + cur.x) / 2 + (Math.random() - 0.5) * 18, y: (prev.y + cur.y) / 2 + (Math.random() - 0.5) * 18 });
        pts.push(cur);
      }
      g.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
      g.stroke({ width: l.thick ? 12 : 7, color: l.color, alpha: a * 0.35 });
      g.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
      g.stroke({ width: l.thick ? 4 : 2.2, color: 0xffffff, alpha: a });
    }

    // Sparks & Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.06, dt);
      pt.vy *= Math.pow(0.06, dt);
      g.rect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size).fill({ color: pt.color, alpha: pt.life / pt.maxLife });
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) {
        this.entityLayer.removeChild(ai.sprite);
        ai.sprite.destroy();
        this.afterimages.splice(i, 1);
      } else {
        ai.sprite.alpha = (ai.life / ai.maxLife) * 0.42;
      }
    }
  }

  private renderEnemyBullets(sim: GameSimulation): void {
    const g = this.enemyBulletGfx;
    g.clear();
    const raw = sim.enemyProjectiles.getRawArray();
    for (let i = 0; i < raw.length; i++) {
      const pr = raw[i];
      if (!pr.active) continue;
      g.circle(pr.x, pr.y, pr.radius + 3).fill({ color: 0x140612 });
      g.circle(pr.x, pr.y, pr.radius).fill({ color: pr.color });
      g.circle(pr.x - pr.radius * 0.25, pr.y - pr.radius * 0.25, pr.radius * 0.38).fill({ color: 0xfff8de });
    }
  }

  private renderOverlay(sim: GameSimulation, dt: number, mx: number, my: number, autoFire: boolean): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.overlayLayer.removeChild(ft.node);
        ft.node.destroy();
        this.floatingTexts.splice(i, 1);
      } else {
        ft.node.y -= 44 * dt;
        ft.node.alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      }
    }

    if (sim.nearInteractable === 'shrine' && sim.shrine) {
      this.interactPrompt.visible = true;
      this.interactPrompt.text = '[E] 触碰神秘祭坛';
      this.interactPrompt.x = sim.shrine.x;
      this.interactPrompt.y = sim.shrine.y - 46;
    } else if (sim.nearInteractable === 'portal' && sim.portal) {
      this.interactPrompt.visible = true;
      this.interactPrompt.text = `[E] 进入第 ${sim.floorIndex + 1} 层传送门`;
      this.interactPrompt.x = sim.portal.x;
      this.interactPrompt.y = sim.portal.y - 54;
    } else {
      this.interactPrompt.visible = false;
    }

    this.crosshairGfx.clear();
    if (sim.state === 'playing') {
      const col = autoFire ? 0x4dff9b : 0xffd452;
      this.crosshairGfx.circle(mx, my, 9).stroke({ width: 2, color: col });
      this.crosshairGfx
        .moveTo(mx - 14, my).lineTo(mx - 5, my)
        .moveTo(mx + 5, my).lineTo(mx + 14, my)
        .moveTo(mx, my - 14).lineTo(mx, my - 5)
        .moveTo(mx, my + 5).lineTo(mx, my + 14)
        .stroke({ width: 2, color: col });
    }
  }

  private renderVignette(sw: number, sh: number): void {
    const g = this.vignetteGfx;
    g.clear();
    const border = 26;
    g.rect(0, 0, sw, border).fill({ color: 0x090612, alpha: 0.25 });
    g.rect(0, sh - border, sw, border).fill({ color: 0x090612, alpha: 0.28 });
    g.rect(0, 0, border, sh).fill({ color: 0x090612, alpha: 0.22 });
    g.rect(sw - border, 0, border, sh).fill({ color: 0x090612, alpha: 0.22 });
  }
}
