import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { AcademyBiomeTheme } from '../content/acts/act1_academy';
import { RARITY_META } from '../content/items/items';
import { SimPresentationEvent } from '../sim/core/types';
import { isMainQuestReadyToClaim } from '../sim/rpg/progression';
import { GameSimulation } from '../sim/simulation';
import { TILE_SIZE, TileGrid, TileType } from '../sim/world/tileGrid';
import { AssetRegistry } from './assetRegistry';
import { TitleBackdrop } from './titleBackdrop';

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

interface AnimatedDecorProp {
  sprite: Sprite;
  spriteKey: string;
  fps: number;
}

interface FlickerLight {
  sprite: Sprite;
  baseScale: number;
  baseAlpha: number;
  phase: number;
}

function tileHash(x: number, y: number, salt = 0): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function rgbCss(hex: number, mult = 1, alpha = 1): string {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * mult)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * mult)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * mult)));
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

/**
 * HD-2D Arcane Academy PixiJS v8 WebGL2 Renderer for 《星辉异象录》:
 * - Warm Limestone & Burnished Brass Grand Academy Hall (Town Hub) with stained-glass sunbeams,
 *   ceremonial crimson carpets, central astrolabe mosaic, and animated NPC alcove set-dressing.
 * - 4 Handcrafted Dungeon Biome Tilemaps (Library Vaults, Alchemy Lab, Parquet Gym, Star Clocktower).
 * - Rich Layered Combat VFX: gilded triple-layer slashes, tapered ribbon trails, diamond star bolts,
 *   jagged branching lightning, Boss rotating arcane floor seals, cathedral loot pillars, and warm candlelight.
 */
export class PixiRenderer {
  app!: Application;
  readonly assets = new AssetRegistry();

  private world = new Container();
  private floorLayer = new Container();
  private groundFxLayer = new Graphics();
  private lightLayer = new Container();
  private sunbeamGfx = new Graphics();
  private gateGfx = new Graphics();
  private entityLayer = new Container();
  private enemyHpGfx = new Graphics();
  private vfxAddGfx = new Graphics();
  private lootBeamGfx = new Graphics();
  private enemyBulletGfx = new Graphics();
  private labelLayer = new Container();
  private textLayer = new Container();
  private vignetteSprite: Sprite | null = null;
  private titleBackdrop: TitleBackdrop | null = null;
  private ambientMotes: Array<{ wx: number; wy: number; phase: number; spd: number; size: number; rect: boolean }> = [];
  pointerNormX = 0;
  pointerNormY = 0;

  private bakedKey = '';
  private bakedChunkTextures: Texture[] = [];
  private flickerLights: FlickerLight[] = [];
  private decorProps: AnimatedDecorProp[] = [];
  private activeNpcLabels = new Map<string, Text>();
  private lootLabels: Text[] = [];
  private playerTitleText: Text | null = null;
  private npcInteractPrompt: Text | null = null;

  private playerSprite!: Sprite;
  private weaponSprite!: Sprite;
  private petSprite!: Sprite;
  private enemySprites = new Map<number, Sprite>();
  private crateSprites = new Map<number, Sprite>();
  private chestSprites = new Map<number, Sprite>();
  private shrineSprites = new Map<number, Sprite>();
  private lampSprites: Sprite[] = [];
  private npcSprites = new Map<string, Sprite>();

  private particles: Particle[] = [];
  private beams: BeamFx[] = [];
  private slashes: SlashFx[] = [];
  private lightnings: LightningFx[] = [];
  private rings: RingFx[] = [];
  private floatTexts: FloatTextFx[] = [];
  private afterimages: AfterimageFx[] = [];

  camX = 0;
  camY = 0;
  shakeMag = 0;
  zoom = 1.0;

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.app = new Application();
    await this.app.init({
      canvas,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: 0x17100a,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    await this.assets.loadAll();

    this.entityLayer.sortableChildren = true;
    this.vfxAddGfx.blendMode = 'add';
    this.sunbeamGfx.blendMode = 'add';

    this.world.addChild(this.floorLayer);
    this.world.addChild(this.groundFxLayer);
    this.world.addChild(this.lightLayer);
    this.world.addChild(this.gateGfx);
    this.world.addChild(this.entityLayer);
    this.world.addChild(this.enemyHpGfx);
    this.world.addChild(this.vfxAddGfx);
    this.world.addChild(this.sunbeamGfx);
    this.world.addChild(this.lootBeamGfx);
    this.world.addChild(this.enemyBulletGfx);
    this.world.addChild(this.labelLayer);
    this.world.addChild(this.textLayer);
    this.app.stage.addChild(this.world);

    this.titleBackdrop = new TitleBackdrop(this.assets.glowTexture);
    this.app.stage.addChild(this.titleBackdrop.container);

    this.vignetteSprite = this.createVignetteSprite();
    this.app.stage.addChild(this.vignetteSprite);

    for (let i = 0; i < 72; i++) {
      this.ambientMotes.push({
        wx: Math.random() * 1440,
        wy: Math.random() * 920,
        phase: Math.random() * Math.PI * 2,
        spd: 10 + Math.random() * 22,
        size: 1.4 + Math.random() * 2.1,
        rect: i % 4 === 0,
      });
    }

    this.playerSprite = new Sprite(this.assets.get('student').frames[0]);
    this.playerSprite.anchor.set(0.5, 0.68);
    this.entityLayer.addChild(this.playerSprite);

    this.weaponSprite = new Sprite(this.assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.24, 0.52);
    this.entityLayer.addChild(this.weaponSprite);

    this.petSprite = new Sprite(this.assets.get('pet_cat').frames[0]);
    this.petSprite.anchor.set(0.5, 0.68);
    this.petSprite.visible = false;
    this.entityLayer.addChild(this.petSprite);

    this.playerTitleText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 11,
        fontWeight: '900',
        fill: '#f1cf7a',
        stroke: { color: '#160e09', width: 3.5 },
      }),
    });
    this.playerTitleText.anchor.set(0.5, 1);
    this.labelLayer.addChild(this.playerTitleText);

    this.npcInteractPrompt = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 12,
        fontWeight: '900',
        fill: '#f6dc8d',
        stroke: { color: '#160e09', width: 4 },
      }),
    });
    this.npcInteractPrompt.anchor.set(0.5, 1);
    this.npcInteractPrompt.visible = false;
    this.labelLayer.addChild(this.npcInteractPrompt);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  private createVignetteSprite(): Sprite {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(256, 256, 160, 256, 256, 360);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.76, 'rgba(20,12,7,0.12)');
    g.addColorStop(1, 'rgba(16,9,5,0.46)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    const sp = new Sprite(Texture.from(c));
    sp.eventMode = 'none';
    return sp;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.app.renderer.resize(w, h);
    if (this.vignetteSprite) {
      this.vignetteSprite.width = w;
      this.vignetteSprite.height = h;
    }
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const hw = this.app.screen.width / 2;
    const hh = this.app.screen.height / 2;
    return {
      x: (sx - hw) / this.zoom + this.camX,
      y: (sy - hh) / this.zoom + this.camY,
    };
  }

  consumeEvents(events: SimPresentationEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'shake') {
        this.shakeMag = Math.max(this.shakeMag, ev.mag);
      } else if (ev.type === 'zoom_pulse') {
        this.zoom = Math.min(1.12, this.zoom + ev.amount);
      } else if (ev.type === 'burst') {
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
        this.slashes.push({
          x: ev.x,
          y: ev.y,
          angle: ev.angle,
          radius: ev.radius,
          arc: ev.arc,
          color: ev.color,
          life: ev.life,
          maxLife: ev.life,
        });
        // Spray gilded calligraphy sparks along the sword sweep arc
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
        const heroSet = this.assets.get('student');
        const sp = new Sprite(heroSet.frames[0]);
        sp.anchor.set(0.5, 0.68);
        sp.position.set(ev.x, ev.y);
        const s = heroSet.baseScale;
        sp.scale.set(ev.flipX ? -s : s, s);
        sp.tint = 0xf1cf7a;
        sp.alpha = 0.52;
        this.entityLayer.addChild(sp);
        this.afterimages.push({ sprite: sp, life: 0.24, maxLife: 0.24 });
        // Golden dash feather spark
        this.particles.push({
          x: ev.x + (Math.random() - 0.5) * 14,
          y: ev.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 35,
          size: 3,
          color: 0xf6dc8d,
          life: 0.3,
          maxLife: 0.3,
          star: true,
        });
      }
    }
  }

  private clearSceneCaches(): void {
    this.floorLayer.removeChildren();
    for (const tex of this.bakedChunkTextures) tex.destroy(true);
    this.bakedChunkTextures.length = 0;

    for (const s of this.lampSprites) s.destroy();
    this.lampSprites.length = 0;
    for (const fl of this.flickerLights) fl.sprite.destroy();
    this.flickerLights.length = 0;
    this.lightLayer.removeChildren();

    for (const dp of this.decorProps) dp.sprite.destroy();
    this.decorProps.length = 0;

    for (const s of this.npcSprites.values()) s.destroy();
    this.npcSprites.clear();
    for (const t of this.activeNpcLabels.values()) t.destroy();
    this.activeNpcLabels.clear();

    for (const s of this.enemySprites.values()) s.destroy();
    this.enemySprites.clear();
    for (const s of this.crateSprites.values()) s.destroy();
    this.crateSprites.clear();
    for (const s of this.chestSprites.values()) s.destroy();
    this.chestSprites.clear();
    for (const s of this.shrineSprites.values()) s.destroy();
    this.shrineSprites.clear();
  }

  private addFlickerLight(x: number, y: number, color: number, scale: number, alpha: number): void {
    const glow = new Sprite(this.assets.glowTexture);
    glow.anchor.set(0.5);
    glow.position.set(x, y);
    glow.scale.set(scale);
    glow.tint = color;
    glow.alpha = alpha;
    glow.blendMode = 'add';
    this.lightLayer.addChild(glow);
    this.flickerLights.push({
      sprite: glow,
      baseScale: scale,
      baseAlpha: alpha,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private bakeGridChunks(grid: TileGrid, theme: AcademyBiomeTheme, isTown: boolean): void {
    const CHUNK_TILES = 36;
    const chunksX = Math.ceil(grid.cols / CHUNK_TILES);
    const chunksY = Math.ceil(grid.rows / CHUNK_TILES);

    for (let cy = 0; cy < chunksY; cy++) {
      for (let cx = 0; cx < chunksX; cx++) {
        const tx0 = cx * CHUNK_TILES;
        const ty0 = cy * CHUNK_TILES;
        const tx1 = Math.min(grid.cols, tx0 + CHUNK_TILES);
        const ty1 = Math.min(grid.rows, ty0 + CHUNK_TILES);

        let hasAny = false;
        for (let ty = ty0; ty < ty1 && !hasAny; ty++) {
          for (let tx = tx0; tx < tx1; tx++) {
            if (grid.get(tx, ty) !== TileType.VOID) {
              hasAny = true;
              break;
            }
          }
        }
        if (!hasAny) continue;

        const c = document.createElement('canvas');
        c.width = (tx1 - tx0) * TILE_SIZE;
        c.height = (ty1 - ty0) * TILE_SIZE;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;

        for (let ty = ty0; ty < ty1; ty++) {
          for (let tx = tx0; tx < tx1; tx++) {
            const tile = grid.get(tx, ty);
            if (tile === TileType.VOID) continue;
            const px = (tx - tx0) * TILE_SIZE;
            const py = (ty - ty0) * TILE_SIZE;
            const h1 = tileHash(tx, ty, 1);
            const h2 = tileHash(tx, ty, 2);

            if (tile === TileType.FLOOR || tile === TileType.GATE) {
              this.paintFloorTile(ctx, tx, ty, px, py, h1, h2, theme, isTown);

              // Soft architectural wall & pillar drop shadow onto floor
              const above = grid.get(tx, ty - 1);
              if (above === TileType.WALL || above === TileType.PILLAR) {
                const grad = ctx.createLinearGradient(px, py, px, py + 18);
                grad.addColorStop(0, 'rgba(14, 8, 4, 0.54)');
                grad.addColorStop(1, 'rgba(14, 8, 4, 0)');
                ctx.fillStyle = grad;
                ctx.fillRect(px, py, TILE_SIZE, 18);
              }
              if (grid.get(tx - 1, ty) === TileType.WALL || grid.get(tx - 1, ty) === TileType.PILLAR) {
                const grad = ctx.createLinearGradient(px, py, px + 10, py);
                grad.addColorStop(0, 'rgba(14, 8, 4, 0.34)');
                grad.addColorStop(1, 'rgba(14, 8, 4, 0)');
                ctx.fillStyle = grad;
                ctx.fillRect(px, py, 10, TILE_SIZE);
              }
            } else if (tile === TileType.WALL) {
              this.paintWallTile(ctx, grid, tx, ty, px, py, h1, theme, isTown);
            } else if (tile === TileType.PILLAR) {
              this.paintPillarTile(ctx, px, py, theme, isTown);
            }
          }
        }

        // Grand Town Hall Floor Carpets, NPC Alcove Mats & Celestial Astrolabe Plaza Mosaic!
        if (isTown && tx0 === 0 && ty0 === 0) {
          this.paintTownHallFloorDecor(ctx);
        }

        const tex = Texture.from(c);
        tex.source.scaleMode = 'nearest';
        this.bakedChunkTextures.push(tex);
        const sp = new Sprite(tex);
        sp.position.set(tx0 * TILE_SIZE, ty0 * TILE_SIZE);
        this.floorLayer.addChild(sp);
      }
    }
  }

  private paintFloorTile(
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    px: number,
    py: number,
    h1: number,
    h2: number,
    theme: AcademyBiomeTheme,
    isTown: boolean
  ): void {
    const checker = (tx + ty) % 2 === 0;
    const baseHex = checker ? theme.floorBase : theme.floorAlt;
    ctx.fillStyle = rgbCss(baseHex, 0.94 + h1 * 0.12);
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    if (isTown) {
      // Warm carved sandstone flagstones with bevelled mortar & occasional gilded corner tile
      ctx.fillStyle = 'rgba(255, 240, 200, 0.08)';
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
      ctx.fillRect(px + 2, py + 2, 2, TILE_SIZE - 4);
      ctx.fillStyle = 'rgba(20, 12, 6, 0.32)';
      ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
      ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
      // Sub-stone seam variation
      if (h2 < 0.42) {
        ctx.fillStyle = 'rgba(20, 12, 6, 0.16)';
        ctx.fillRect(px + 18, py + 3, 2, TILE_SIZE - 6);
      }
      if (h1 < 0.14) {
        ctx.fillStyle = 'rgba(241, 207, 122, 0.12)';
        ctx.fillRect(px + 8 + Math.floor(h2 * 18), py + 10, 4, 4);
      }
      return;
    }

    // Biome-specific handcrafted floor tilework!
    if (theme.id === 'library_cellar') {
      // Warm oak parquet & aged stone library vaults + fallen parchment pages
      ctx.fillStyle = 'rgba(255, 232, 185, 0.055)';
      ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, 2);
      ctx.fillStyle = 'rgba(18, 10, 5, 0.28)';
      ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
      ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
      // Subtle wood/stone seam
      ctx.fillStyle = 'rgba(18, 10, 5, 0.14)';
      ctx.fillRect(px + 2, py + 19, TILE_SIZE - 4, 2);
      if (h1 < 0.065) {
        // Scattered yellowed parchment page on library floor!
        const ox = px + 8 + Math.floor(h2 * 14);
        const oy = py + 9 + Math.floor(h1 * 120);
        ctx.fillStyle = 'rgba(20, 12, 6, 0.35)';
        ctx.fillRect(ox + 1, oy + 1, 9, 11);
        ctx.fillStyle = '#e8d4a6';
        ctx.fillRect(ox, oy, 9, 11);
        ctx.fillStyle = '#8c6942';
        ctx.fillRect(ox + 2, oy + 3, 5, 1);
        ctx.fillRect(ox + 2, oy + 6, 4, 1);
      }
    } else if (theme.id === 'alchemy_lab') {
      // Verdigris stone tiles + brass floor grates & glowing emerald rune seams
      ctx.fillStyle = 'rgba(180, 240, 210, 0.045)';
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
      ctx.fillStyle = 'rgba(8, 16, 14, 0.32)';
      ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
      ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
      if (h1 < 0.08) {
        // Brass alchemy drain grate with faint emerald glow underneath
        ctx.fillStyle = '#14382a';
        ctx.fillRect(px + 8, py + 8, 24, 24);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(px + 12, py + 12, 16, 16);
        ctx.fillStyle = '#805a28';
        for (let g = 8; g <= 28; g += 6) {
          ctx.fillRect(px + g, py + 8, 2, 24);
          ctx.fillRect(px + 8, py + g, 24, 2);
        }
      } else if (h2 < 0.08) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
        ctx.fillRect(px + 2, py + TILE_SIZE - 2, TILE_SIZE - 4, 2);
      }
    } else if (theme.id === 'arcane_gym') {
      // Polished honey-oak hardwood court planks with inlaid brass boundary streaks
      ctx.fillStyle = 'rgba(255, 224, 165, 0.06)';
      for (let pyOff = 4; pyOff < TILE_SIZE; pyOff += 10) {
        ctx.fillRect(px + 1, py + pyOff, TILE_SIZE - 2, 1);
      }
      ctx.fillStyle = 'rgba(30, 14, 8, 0.24)';
      for (let pyOff = 9; pyOff < TILE_SIZE; pyOff += 10) {
        ctx.fillRect(px, py + pyOff, TILE_SIZE, 1);
      }
      const jointX = Math.floor(h1 * 28) + 6;
      ctx.fillRect(px + jointX, py, 1, 20);
      ctx.fillRect(px + ((jointX + 18) % 34) + 2, py + 20, 1, 20);
      if ((tx + ty) % 7 === 0 && h2 < 0.22) {
        ctx.fillStyle = 'rgba(241, 207, 122, 0.2)';
        ctx.fillRect(px + 4, py + 18, TILE_SIZE - 8, 3);
      }
    } else {
      // Star Clocktower: Obsidian-indigo veined marble + inlaid gold clockwork studs
      ctx.fillStyle = 'rgba(241, 207, 122, 0.05)';
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
      ctx.fillStyle = 'rgba(10, 8, 22, 0.34)';
      ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
      ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
      if (h1 < 0.11) {
        // Subtle inlaid brass clockwork ring etched in marble
        ctx.strokeStyle = 'rgba(241, 207, 122, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px + 20, py + 20, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(241, 207, 122, 0.32)';
        ctx.fillRect(px + 19, py + 19, 3, 3);
      }
    }
  }

  private paintWallTile(
    ctx: CanvasRenderingContext2D,
    grid: TileGrid,
    tx: number,
    ty: number,
    px: number,
    py: number,
    h1: number,
    theme: AcademyBiomeTheme,
    isTown: boolean
  ): void {
    ctx.fillStyle = rgbCss(theme.wallTop);
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    const below = grid.get(tx, ty + 1);
    if (below === TileType.FLOOR || below === TileType.GATE) {
      // 3/4 Top-down architectural masonry wall front with carved cap & brass trim!
      ctx.fillStyle = rgbCss(theme.wallFront);
      ctx.fillRect(px, py + 10, TILE_SIZE, TILE_SIZE - 10);

      // Carved stone cornice cap
      ctx.fillStyle = rgbCss(theme.wallHighlight);
      ctx.fillRect(px, py + 7, TILE_SIZE, 5);
      ctx.fillStyle = 'rgba(246, 220, 141, 0.25)';
      ctx.fillRect(px, py + 7, TILE_SIZE, 2);

      // Mortar stone blocks
      ctx.fillStyle = 'rgba(18, 10, 5, 0.32)';
      ctx.fillRect(px, py + 23, TILE_SIZE, 2);
      ctx.fillRect(px + (tx % 2 === 0 ? 18 : 10), py + 12, 2, 11);
      ctx.fillRect(px + (tx % 2 === 0 ? 8 : 26), py + 25, 2, 12);

      // Base wainscot / stone plinth trim
      ctx.fillStyle = rgbCss(theme.wallTop, 1.35);
      ctx.fillRect(px, py + TILE_SIZE - 5, TILE_SIZE, 5);
      ctx.fillStyle = 'rgba(200, 150, 62, 0.35)';
      ctx.fillRect(px, py + TILE_SIZE - 6, TILE_SIZE, 1);

      // Town Hall North Wall Stained-Glass Warm Amber Lancet Windows!
      if (isTown && ty === 1 && (tx === 4 || tx === 7 || tx === 10 || tx === 17 || tx === 20 || tx === 23)) {
        ctx.fillStyle = '#2b1a11';
        ctx.fillRect(px + 10, py + 12, 20, 23);
        ctx.fillStyle = '#c89131';
        ctx.fillRect(px + 11, py + 13, 18, 21);
        ctx.fillStyle = '#f6dc8d';
        ctx.fillRect(px + 13, py + 15, 14, 17);
        ctx.fillStyle = '#fff8dc';
        ctx.fillRect(px + 15, py + 17, 10, 10);
        // Window lead mullions
        ctx.fillStyle = '#472c1c';
        ctx.fillRect(px + 19, py + 14, 2, 19);
        ctx.fillRect(px + 12, py + 22, 16, 2);
      } else if (!isTown && h1 < 0.2) {
        // Subtle carved gothic wall niche / brass sconce plate in dungeons
        ctx.fillStyle = 'rgba(16, 10, 6, 0.42)';
        ctx.fillRect(px + 13, py + 14, 14, 17);
        ctx.fillStyle = rgbCss(theme.accentGlow, 1, 0.42);
        ctx.fillRect(px + 17, py + 18, 6, 6);
      }
    } else {
      // Upper parapet stone trim
      ctx.fillStyle = rgbCss(theme.wallHighlight, 0.38);
      ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(px + 2, py + TILE_SIZE - 3, TILE_SIZE - 4, 2);
    }
  }

  private paintPillarTile(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    theme: AcademyBiomeTheme,
    isTown: boolean
  ): void {
    ctx.fillStyle = rgbCss(theme.floorBase);
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    // Ground base shadow
    ctx.fillStyle = 'rgba(16, 10, 6, 0.42)';
    ctx.fillRect(px + 2, py + TILE_SIZE - 6, TILE_SIZE - 4, 6);
    // Fluted column shaft
    ctx.fillStyle = rgbCss(theme.pillarColor);
    ctx.fillRect(px + 6, py + 4, TILE_SIZE - 12, TILE_SIZE - 7);
    ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
    ctx.fillRect(px + 9, py + 6, 4, TILE_SIZE - 12);
    ctx.fillStyle = 'rgba(16, 10, 6, 0.28)';
    ctx.fillRect(px + TILE_SIZE - 10, py + 6, 4, TILE_SIZE - 12);
    // Carved capital + brass collar
    ctx.fillStyle = rgbCss(theme.wallHighlight);
    ctx.fillRect(px + 3, py, TILE_SIZE - 6, 9);
    ctx.fillStyle = isTown ? '#c89131' : rgbCss(theme.accentGlow, 0.85);
    ctx.fillRect(px + 5, py + 9, TILE_SIZE - 10, 3);
    // Glowing rune jewel inset
    ctx.fillStyle = isTown ? '#f6dc8d' : rgbCss(theme.accentGlow, 1, 0.88);
    ctx.fillRect(px + 16, py + 17, 8, 8);
    ctx.fillStyle = '#fff8dc';
    ctx.fillRect(px + 18, py + 19, 4, 4);
  }

  private paintTownHallFloorDecor(ctx: CanvasRenderingContext2D): void {
    // 1. Ceremonial Royal Crimson & Gold Academy Carpet Runners
    const drawCarpet = (x: number, y: number, w: number, h: number, main: string, trim: string) => {
      ctx.fillStyle = 'rgba(16, 10, 6, 0.35)';
      ctx.fillRect(x + 2, y + 2, w, h);
      ctx.fillStyle = main;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
      ctx.strokeStyle = 'rgba(255, 244, 200, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
    };

    // North-South grand aisle from Trial Portal through Central Plaza
    drawCarpet(13 * TILE_SIZE + 6, 4 * TILE_SIZE, 2 * TILE_SIZE - 12, 11 * TILE_SIZE, '#7d1e22', '#d4a246');
    // East-West grand aisle
    drawCarpet(5 * TILE_SIZE, 8 * TILE_SIZE + 8, 18 * TILE_SIZE, 2 * TILE_SIZE - 16, '#7d1e22', '#d4a246');

    // Mentor Study Carpet (West)
    drawCarpet(4 * TILE_SIZE, 5 * TILE_SIZE + 8, 4 * TILE_SIZE, 3 * TILE_SIZE, '#253159', '#c89131');
    // Blacksmith Forge Stone Hearth Pad (South-West)
    drawCarpet(4 * TILE_SIZE, 11 * TILE_SIZE + 8, 4 * TILE_SIZE + 12, 3 * TILE_SIZE, '#3d281c', '#b56e2b');
    // Merchant Lina Supply Carpet (South-East)
    drawCarpet(20 * TILE_SIZE, 11 * TILE_SIZE + 8, 4 * TILE_SIZE + 12, 3 * TILE_SIZE, '#1d5438', '#d4a246');
    // Act II Sealed Threshold Border (East)
    drawCarpet(21 * TILE_SIZE, 5 * TILE_SIZE + 8, 3 * TILE_SIZE + 16, 3 * TILE_SIZE, '#36322f', '#c89131');

    // 2. Grand Inlaid Lapis & Burnished Brass Celestial Astrolabe Mosaic at Center (14, 9)
    const cx = 14 * TILE_SIZE;
    const cy = 9 * TILE_SIZE;

    // Outer stepped stone octagon / circular dais
    ctx.fillStyle = '#33251a';
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#202b47';
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fill();

    // Concentric inlaid brass rings
    ctx.strokeStyle = '#c89131';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f1cf7a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#c89131';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();

    // 8 Cardinal Brass Compass Spokes & 12 Zodiac Studs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(241, 207, 122, 0.55)' : 'rgba(200, 145, 49, 0.35)';
      ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * 95, cy + Math.sin(a) * 95);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = '#f6dc8d';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center 4-point Academy Brass Star Emblem
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 30 : 11;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff2c2';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();

    // North Portal Stepped Dais Halo
    const px0 = 14 * TILE_SIZE;
    const py0 = 3.8 * TILE_SIZE;
    ctx.strokeStyle = 'rgba(121, 220, 242, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px0, py0, 44, 0, Math.PI * 2);
    ctx.stroke();
  }

  private addTownDecorProp(spriteKey: string, tileX: number, tileY: number, zOffset = 0, fps = 0): void {
    const set = this.assets.get(spriteKey);
    const sp = new Sprite(set.frames[0]);
    sp.anchor.set(0.5, 0.78);
    sp.position.set(tileX * TILE_SIZE, tileY * TILE_SIZE);
    sp.scale.set(set.baseScale);
    sp.zIndex = tileY * TILE_SIZE + zOffset;
    this.entityLayer.addChild(sp);
    this.decorProps.push({ sprite: sp, spriteKey, fps });
  }

  private ensureSceneBaked(sim: GameSimulation): void {
    const key =
      sim.sceneMode === 'town'
        ? 'town_academy_v2'
        : sim.floor
          ? `dungeon_${sim.floor.floorIndex}_${sim.floor.seed}`
          : 'none';
    if (key === this.bakedKey) return;
    this.bakedKey = key;
    this.clearSceneCaches();

    // Snap camera and zoom immediately to player spawn on every Town <-> Dungeon transition!
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.zoom = this.app.screen.height < 460 ? 0.78 : this.app.screen.height < 640 ? 0.9 : 1.0;

    if (sim.sceneMode === 'town' && sim.town) {
      const townTheme: AcademyBiomeTheme = {
        id: 'library_cellar',
        name: '星辉魔导学院广场',
        floorBase: 0x4c3c2d,
        floorAlt: 0x574534,
        floorAccent: 0x3b2d21,
        wallTop: 0x1e130c,
        wallFront: 0x6b4e38,
        wallHighlight: 0xa6835c,
        pillarColor: 0x806348,
        accentGlow: 0xf1cf7a,
        fogTint: 0x17100a,
        torchColor: 0xf6c968,
      };
      this.bakeGridChunks(sim.town.grid, townTheme, true);

      // Town Hall Architectural Set-Dressing Props (Zero collision interference!)
      // Hanging Crimson & Gold Academy Banners along North Wall
      for (const bx of [5.5, 8.5, 11.8, 16.2, 19.5, 22.5]) {
        this.addTownDecorProp('prop_banner', bx, 2.02, -40, 2.4);
      }
      // Mentor Elwin's Scholar Bookshelves framing his study alcove cleanly
      this.addTownDecorProp('prop_bookshelf', 4.5, 4.95, -12);
      this.addTownDecorProp('prop_bookshelf', 7.5, 4.95, -12);
      // Blacksmith Hawk's Blazing Forge Hearth + Warm Fire Glow
      this.addTownDecorProp('prop_forge_hearth', 4.3, 12.6, -6, 6.0);
      this.addFlickerLight(4.3 * TILE_SIZE, 12.2 * TILE_SIZE, 0xff8c2b, 2.6, 0.34);
      // Merchant Lina's Striped Supply Stall
      this.addTownDecorProp('prop_stall', 23.6, 12.6, -6);
      this.addFlickerLight(23.6 * TILE_SIZE, 12.2 * TILE_SIZE, 0xf6dc8d, 2.1, 0.24);
      // Central Astrolabe Warm Glow Pool
      this.addFlickerLight(14 * TILE_SIZE, 9 * TILE_SIZE, 0xf1cf7a, 3.8, 0.16);

      // Town Lanterns + Warm Flickering Candlelight Pools
      const lampSet = this.assets.get('lamp');
      for (const lp of sim.town.lamps) {
        const sp = new Sprite(lampSet.frames[0]);
        sp.anchor.set(0.5, 0.82);
        sp.position.set(lp.x, lp.y);
        sp.scale.set(lampSet.baseScale);
        sp.zIndex = lp.y;
        this.entityLayer.addChild(sp);
        this.lampSprites.push(sp);
        this.addFlickerLight(lp.x, lp.y - 18, 0xf6c968, 2.65, 0.28);
      }

      // Town NPCs & Portals
      for (const npc of sim.town.npcs) {
        const wx = (npc.tileX + 0.5) * TILE_SIZE;
        const wy = (npc.tileY + 0.5) * TILE_SIZE;
        const set = this.assets.get(npc.spriteKey);
        const sp = new Sprite(set.frames[0]);
        sp.anchor.set(0.5, 0.74);
        sp.position.set(wx, wy);
        sp.scale.set(set.baseScale);
        sp.zIndex = wy;
        this.entityLayer.addChild(sp);
        this.npcSprites.set(npc.id, sp);

        this.addFlickerLight(wx, wy - 8, npc.glowColor, 2.1, 0.22);

        const lbl = new Text({
          text: `${npc.name}\n[${npc.roleTag}]`,
          style: new TextStyle({
            fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
            fontSize: 11.5,
            fontWeight: '900',
            fill: '#f8ecd3',
            align: 'center',
            stroke: { color: '#160e09', width: 3.8 },
          }),
        });
        lbl.anchor.set(0.5, 1);
        lbl.position.set(wx, wy - 38);
        this.labelLayer.addChild(lbl);
        this.activeNpcLabels.set(npc.id, lbl);
      }
    } else if (sim.sceneMode === 'dungeon' && sim.floor) {
      this.bakeGridChunks(sim.floor.grid, sim.currentBiome, false);

      const lampSet = this.assets.get('lamp');
      for (const lp of sim.floor.torches) {
        const sp = new Sprite(lampSet.frames[0]);
        sp.anchor.set(0.5, 0.82);
        sp.position.set(lp.x, lp.y);
        sp.scale.set(lampSet.baseScale * 0.94);
        sp.zIndex = lp.y;
        this.entityLayer.addChild(sp);
        this.lampSprites.push(sp);
        this.addFlickerLight(lp.x, lp.y - 16, sim.currentBiome.torchColor, 2.45, 0.27);
      }
    }
  }

  spawnTitleBurst(screenX: number, screenY: number): void {
    this.titleBackdrop?.spawnClickBurst(screenX, screenY);
  }

  render(sim: GameSimulation, dt: number): void {
    if (sim.sceneMode === 'title') {
      this.world.visible = false;
      if (this.titleBackdrop) {
        this.titleBackdrop.container.visible = true;
        this.titleBackdrop.update(
          dt,
          this.app.screen.width,
          this.app.screen.height,
          this.pointerNormX,
          this.pointerNormY
        );
      }
      return;
    }

    this.world.visible = true;
    if (this.titleBackdrop) this.titleBackdrop.container.visible = false;

    this.ensureSceneBaked(sim);

    const targetBaseZoom = this.app.screen.height < 460 ? 0.78 : this.app.screen.height < 640 ? 0.9 : 1.0;
    this.zoom += (targetBaseZoom - this.zoom) * Math.min(1, dt * 8);

    const targetCamX = sim.player.x;
    const targetCamY = sim.player.y;
    if (this.camX === 0 && this.camY === 0) {
      this.camX = targetCamX;
      this.camY = targetCamY;
    } else {
      const lerp = 1 - Math.exp(-dt * 11);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeMag > 0.1) {
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeMag *= Math.pow(0.001, dt);
    }

    this.world.scale.set(this.zoom);
    this.world.position.set(
      Math.round(this.app.screen.width / 2 - this.camX * this.zoom + sx),
      Math.round(this.app.screen.height / 2 - this.camY * this.zoom + sy)
    );

    // Animate flickering lamps, candlelight haloes & Town Hall set-dressing
    const lampFrames = this.assets.get('lamp').frames;
    const lampIdx = Math.floor(sim.simTime * 7) % lampFrames.length;
    for (const ls of this.lampSprites) ls.texture = lampFrames[lampIdx];

    for (const fl of this.flickerLights) {
      const pulse = Math.sin(sim.simTime * 5.2 + fl.phase) * 0.05 + Math.sin(sim.simTime * 11.7 + fl.phase) * 0.025;
      fl.sprite.scale.set(fl.baseScale * (1 + pulse));
      fl.sprite.alpha = fl.baseAlpha * (0.9 + pulse * 1.4);
    }

    for (const dp of this.decorProps) {
      if (dp.fps <= 0) continue;
      const frames = this.assets.get(dp.spriteKey).frames;
      dp.sprite.texture = frames[Math.floor(sim.simTime * dp.fps) % frames.length];
    }

    this.groundFxLayer.clear();
    this.sunbeamGfx.clear();
    this.gateGfx.clear();
    this.enemyHpGfx.clear();
    this.vfxAddGfx.clear();
    this.lootBeamGfx.clear();
    this.enemyBulletGfx.clear();

    // Update Player Sprite + Overhead Title + Held Weapon
    const heroSet = this.assets.get('student');
    const frameIdx = Math.floor(sim.player.animTimer) % heroSet.frames.length;
    this.playerSprite.texture = sim.player.hurtFlash > 0 ? heroSet.flashFrames[frameIdx] : heroSet.frames[frameIdx];
    this.playerSprite.position.set(sim.player.x, sim.player.y);
    const pScale = heroSet.baseScale;
    this.playerSprite.scale.set(sim.player.facingLeft ? -pScale : pScale, pScale);
    this.playerSprite.alpha = sim.player.invulnTimer > 0 && Math.floor(sim.simTime * 22) % 2 === 0 ? 0.55 : 1;
    this.playerSprite.zIndex = sim.player.y;

    this.groundFxLayer.ellipse(sim.player.x, sim.player.y + 14, 15, 6.5).fill({ color: 0x160e09, alpha: 0.42 });

    // Overhead Title Badge
    if (this.playerTitleText) {
      const title = sim.build.activeTitle;
      if (title) {
        this.playerTitleText.visible = true;
        this.playerTitleText.text = `【${title.name}】`;
        this.playerTitleText.style.fill = title.color;
        this.playerTitleText.position.set(sim.player.x, sim.player.y - 38);
      } else {
        this.playerTitleText.visible = false;
      }
    }

    // Held Ornate Weapon (dungeon combat)
    if (sim.sceneMode === 'dungeon') {
      const wSet = this.assets.get(sim.build.weaponSpriteKey);
      const wIdx = Math.floor(sim.simTime * 10) % wSet.frames.length;
      this.weaponSprite.visible = true;
      this.weaponSprite.texture = wSet.frames[wIdx];
      const ang = sim.player.aimAngle;
      const distOff = 15 - sim.player.recoil * 0.6;
      this.weaponSprite.position.set(
        sim.player.x + Math.cos(ang) * distOff,
        sim.player.y - 2 + Math.sin(ang) * distOff
      );
      this.weaponSprite.rotation = ang;
      const flipY = Math.cos(ang) < 0 ? -1 : 1;
      this.weaponSprite.scale.set(wSet.baseScale, wSet.baseScale * flipY);
      this.weaponSprite.zIndex = sim.player.y + 2;
    } else {
      this.weaponSprite.visible = false;
    }

    // Pet Companion
    const petDef = sim.build.activePet;
    if (petDef) {
      const pSet = this.assets.get(petDef.spriteKey);
      const pf = Math.floor(sim.pet.animTimer) % pSet.frames.length;
      this.petSprite.visible = true;
      this.petSprite.texture = pSet.frames[pf];
      this.petSprite.position.set(sim.pet.x, sim.pet.y - Math.abs(Math.sin(sim.pet.animTimer)) * 3.5);
      this.petSprite.scale.set(sim.pet.facingLeft ? -pSet.baseScale : pSet.baseScale, pSet.baseScale);
      this.petSprite.zIndex = sim.pet.y;
      this.groundFxLayer.ellipse(sim.pet.x, sim.pet.y + 10, 11, 4.8).fill({ color: 0x160e09, alpha: 0.34 });
    } else {
      this.petSprite.visible = false;
    }

    if (sim.sceneMode === 'town') {
      this.renderTownDynamic(sim);
    } else if (sim.sceneMode === 'dungeon') {
      this.renderDungeonDynamic(sim);
    }

    // World-Space Ambient Motes (anchored to the map so they parallax naturally with movement,
    // and culled outside walkable/walled map bounds so nothing floats in pitch-black void!)
    const moteColor = sim.sceneMode === 'town' ? 0xf6dc8d : sim.currentBiome.accentGlow;
    const isLibrary = sim.sceneMode === 'dungeon' && sim.currentBiome.id === 'library_cellar';
    const activeGrid = sim.sceneMode === 'town' ? sim.town?.grid : sim.floor?.grid;
    const halfW = 720;
    const halfH = 460;
    const spanW = halfW * 2;
    const spanH = halfH * 2;
    for (const m of this.ambientMotes) {
      m.wy -= m.spd * dt;
      const relX = ((((m.wx - this.camX + halfW) % spanW) + spanW) % spanW) - halfW;
      const relY = ((((m.wy - this.camY + halfH) % spanH) + spanH) % spanH) - halfH;
      const wx = this.camX + relX + Math.sin(sim.simTime * 1.3 + m.phase) * 18;
      const wy = this.camY + relY;
      if (activeGrid) {
        const tx = Math.floor(wx / TILE_SIZE);
        const ty = Math.floor(wy / TILE_SIZE);
        const tile = activeGrid.get(tx, ty);
        if (tile !== TileType.FLOOR && tile !== TileType.GATE) continue;
      }
      const tw = 0.28 + 0.54 * (0.5 + 0.5 * Math.sin(sim.simTime * 2.5 + m.phase));
      if (isLibrary && m.rect) {
        this.vfxAddGfx.rect(wx - 2, wy - 2.5, 4, 5).fill({ color: 0xf5e8cb, alpha: tw * 0.44 });
      } else {
        this.vfxAddGfx.circle(wx, wy, m.size * 2.1).fill({ color: moteColor, alpha: tw * 0.26 });
        this.vfxAddGfx.circle(wx, wy, m.size).fill({ color: 0xfff7dc, alpha: tw * 0.74 });
      }
    }

    this.stepAndRenderFx(dt);
  }

  private renderTownDynamic(sim: GameSimulation): void {
    if (!sim.town) return;
    const questReady = isMainQuestReadyToClaim(sim.profile);

    // Subtle slowly rotating golden astrolabe ring on central Town plaza floor
    const cx = 14 * TILE_SIZE;
    const cy = 9 * TILE_SIZE;
    const rot = sim.simTime * 0.22;
    this.groundFxLayer.circle(cx, cy, 72).stroke({ color: 0xf6dc8d, width: 1.5, alpha: 0.24 });
    for (let i = 0; i < 6; i++) {
      const a = rot + (i / 6) * Math.PI * 2;
      const ox = cx + Math.cos(a) * 72;
      const oy = cy + Math.sin(a) * 72;
      this.groundFxLayer.circle(ox, oy, 3.2).fill({ color: 0xf6dc8d, alpha: 0.58 });
    }

    // Diagonal Warm Golden Sunbeams streaming down from the 6 North Stained-Glass Windows!
    const winTiles = [4, 7, 10, 17, 20, 23];
    for (let i = 0; i < winTiles.length; i++) {
      const wx = (winTiles[i] + 0.5) * TILE_SIZE;
      const wy = 2 * TILE_SIZE;
      const sway = Math.sin(sim.simTime * 0.7 + i * 1.1) * 6;
      const alpha = 0.048 + Math.sin(sim.simTime * 1.1 + i) * 0.012;
      this.sunbeamGfx
        .poly([wx - 12, wy, wx + 12, wy, wx + 66 + sway, wy + 185, wx + 10 + sway, wy + 185])
        .fill({ color: 0xf6dc8d, alpha });
    }

    for (const npc of sim.town.npcs) {
      const sp = this.npcSprites.get(npc.id);
      if (!sp) continue;
      const set = this.assets.get(npc.spriteKey);
      const idx = Math.floor(sim.simTime * 3.2) % set.frames.length;
      sp.texture = set.frames[idx];
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      this.groundFxLayer.ellipse(wx, wy + 13, 17, 7).fill({ color: 0x160e09, alpha: 0.38 });

      const lbl = this.activeNpcLabels.get(npc.id);
      if (lbl) {
        if (npc.id === 'mentor' && questReady) {
          lbl.text = `[!] ${npc.name}\n[可交付主线]`;
          lbl.style.fill = '#f6dc8d';
        } else if (npc.id === 'portal_tower') {
          lbl.text = sim.profile.graduated
            ? `[已解锁] ${npc.name}\n[已获毕业推荐函]`
            : `[封印] ${npc.name}\n[毕业后解锁第二幕]`;
          lbl.style.fill = sim.profile.graduated ? '#f6dc8d' : '#c7b8a1';
        } else {
          lbl.text = `${npc.name}\n[${npc.roleTag}]`;
          lbl.style.fill = '#f8ecd3';
        }
      }
    }

    // Highlight nearest interactive NPC with double brass compass ring
    if (sim.nearbyTownNpc && this.npcInteractPrompt) {
      const wx = (sim.nearbyTownNpc.tileX + 0.5) * TILE_SIZE;
      const wy = (sim.nearbyTownNpc.tileY + 0.5) * TILE_SIZE;
      const pulse = 1 + Math.sin(sim.simTime * 5.5) * 0.08;
      this.groundFxLayer
        .circle(wx, wy + 6, 34 * pulse)
        .stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.88 });
      this.groundFxLayer
        .circle(wx, wy + 6, 28 * pulse)
        .stroke({ color: 0xc89131, width: 1.4, alpha: 0.65 });
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] 交谈 · ${sim.nearbyTownNpc.name}`;
      this.npcInteractPrompt.position.set(wx, wy - 70);
    } else if (this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = false;
    }

    for (const l of this.lootLabels) l.destroy();
    this.lootLabels.length = 0;
  }

  private renderDungeonDynamic(sim: GameSimulation): void {
    if (!sim.floor) return;

    // 1. Gilded Arcane Barrier Seals (locked combat rooms)
    const grid = sim.floor.grid;
    for (const r of sim.floor.rooms) {
      if (r.state !== 'locked') continue;
      for (const g of r.gateTiles) {
        if (grid.get(g.tx, g.ty) !== TileType.GATE) continue;
        const x = g.tx * TILE_SIZE;
        const y = g.ty * TILE_SIZE;
        const pulse = 0.58 + Math.sin(sim.simTime * 8 + g.tx + g.ty) * 0.25;
        this.gateGfx.rect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4).fill({ color: 0xd9a441, alpha: 0.16 * pulse });
        this.gateGfx.rect(x + 5, y + 14, TILE_SIZE - 10, 8).fill({ color: 0x9b2226, alpha: 0.85 });
        this.gateGfx.rect(x + 8, y + 16, TILE_SIZE - 16, 4).fill({ color: 0xf6dc8d, alpha: 0.92 * pulse });
        this.gateGfx.rect(x + 17, y + 12, 6, 12).fill({ color: 0xfff5d6, alpha: 0.8 * pulse });
      }
    }

    // 2. Spawn Portals & High-Visibility Arcane Rune AoE Telegraphs
    for (const sp of sim.spawnPortals) {
      const p = 1 - sp.timer / sp.maxTimer;
      const rad = (sp.isBoss ? 58 : 26) * (0.4 + p * 0.72);
      this.groundFxLayer.circle(sp.x, sp.y, rad).fill({ color: sp.color, alpha: 0.22 });
      this.groundFxLayer.circle(sp.x, sp.y, rad).stroke({ color: sp.color, width: 2.6, alpha: 0.9 });
      this.groundFxLayer.circle(sp.x, sp.y, rad * 0.65).stroke({ color: 0xfff3c4, width: 1.4, alpha: 0.75 });
    }
    for (const z of sim.zones) {
      const prog = 1 - z.life / z.maxLife;
      this.groundFxLayer.circle(z.x, z.y, z.radius).fill({ color: 0xb82328, alpha: 0.16 });
      this.groundFxLayer.circle(z.x, z.y, z.radius * prog).fill({ color: 0xe63946, alpha: 0.28 });
      this.groundFxLayer.circle(z.x, z.y, z.radius).stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.9 });
      // Rotating warning crosshairs inside AoE telegraph
      const ang = sim.simTime * 2.2;
      for (let k = 0; k < 4; k++) {
        const a = ang + (k * Math.PI) / 2;
        this.groundFxLayer
          .moveTo(z.x + Math.cos(a) * (z.radius * 0.72), z.y + Math.sin(a) * (z.radius * 0.72))
          .lineTo(z.x + Math.cos(a) * z.radius, z.y + Math.sin(a) * z.radius)
          .stroke({ color: 0xf6dc8d, width: 2, alpha: 0.85 });
      }
    }

    // 3. Crates, Chests, Marble Starlight Fountains
    const crateSet = this.assets.get('crate');
    const activeCrates = new Set<number>();
    for (const c of sim.crates) {
      activeCrates.add(c.id);
      let sp = this.crateSprites.get(c.id);
      if (!sp) {
        sp = new Sprite(crateSet.frames[0]);
        sp.anchor.set(0.5, 0.7);
        sp.scale.set(crateSet.baseScale);
        this.entityLayer.addChild(sp);
        this.crateSprites.set(c.id, sp);
      }
      sp.texture = c.hitFlash > 0 ? crateSet.flashFrames[0] : crateSet.frames[0];
      sp.position.set(c.x, c.y);
      sp.zIndex = c.y;
    }
    for (const [id, sp] of this.crateSprites.entries()) {
      if (!activeCrates.has(id)) {
        sp.destroy();
        this.crateSprites.delete(id);
      }
    }

    const chestSet = this.assets.get('chest');
    for (const ch of sim.chests) {
      let sp = this.chestSprites.get(ch.id);
      if (!sp) {
        sp = new Sprite(chestSet.frames[0]);
        sp.anchor.set(0.5, 0.7);
        sp.scale.set(chestSet.baseScale);
        this.entityLayer.addChild(sp);
        this.chestSprites.set(ch.id, sp);
      }
      sp.texture = ch.opened ? chestSet.frames[1] ?? chestSet.frames[0] : chestSet.frames[0];
      sp.position.set(ch.x, ch.y - (ch.opened ? 0 : Math.sin(ch.bob) * 3));
      sp.zIndex = ch.y;
      if (!ch.opened) {
        this.groundFxLayer.circle(ch.x, ch.y + 4, 30).fill({ color: 0xf1cf7a, alpha: 0.16 });
        this.groundFxLayer.circle(ch.x, ch.y + 4, 30).stroke({ color: 0xf6dc8d, width: 1.5, alpha: 0.55 });
      }
    }

    const shrineSet = this.assets.get('shrine');
    for (const sh of sim.shrines) {
      let sp = this.shrineSprites.get(sh.roomId);
      if (!sp) {
        sp = new Sprite(shrineSet.frames[0]);
        sp.anchor.set(0.5, 0.7);
        sp.scale.set(shrineSet.baseScale);
        this.entityLayer.addChild(sp);
        this.shrineSprites.set(sh.roomId, sp);
      }
      sp.texture = sh.used ? shrineSet.frames[1] ?? shrineSet.frames[0] : shrineSet.frames[0];
      sp.position.set(sh.x, sh.y);
      sp.zIndex = sh.y;
      if (!sh.used) {
        this.groundFxLayer.circle(sh.x, sh.y + 4, 36).fill({ color: 0x66c7e8, alpha: 0.18 });
        this.groundFxLayer.circle(sh.x, sh.y + 4, 36).stroke({ color: 0x8ee4fa, width: 1.5, alpha: 0.55 });
      }
    }

    // Dungeon Shrine prompt
    const interactLbl = sim.getNearbyDungeonInteractLabel();
    if (interactLbl && this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] ${interactLbl}`;
      this.npcInteractPrompt.position.set(sim.player.x, sim.player.y - 60);
    } else if (this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = false;
    }

    // 4. Enemies, Boss Arcane Magic Circles & HP Bars
    const activeEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      activeEnemyIds.add(e.id);
      let sp = this.enemySprites.get(e.id);
      const set = this.assets.get(e.spriteKey);
      if (!sp) {
        sp = new Sprite(set.frames[0]);
        sp.anchor.set(0.5, 0.68);
        this.entityLayer.addChild(sp);
        this.enemySprites.set(e.id, sp);
      }
      const fi = Math.floor(e.animTimer) % set.frames.length;
      sp.texture = e.hitFlash > 0 ? set.flashFrames[fi] : set.frames[fi];
      sp.position.set(e.x, e.y);
      const norm = set.scaleNorm;
      const sx = e.scale * norm * (1 + e.squash * 0.22);
      const sy = e.scale * norm * (1 - e.squash * 0.16);
      sp.scale.set(e.facingLeft ? -sx : sx, sy);
      sp.zIndex = e.y;

      this.groundFxLayer
        .ellipse(e.x, e.y + e.radius * 0.72, e.radius * 0.9, e.radius * 0.36)
        .fill({ color: 0x160e09, alpha: 0.42 });

      // Rotating Boss Arcane Seal Beneath Every Live Boss!
      if (e.isBoss) {
        const sealCol = e.phase >= 2 ? 0xe63946 : 0xf1cf7a;
        const r = e.radius * 1.48;
        const rot = sim.simTime * (e.phase >= 2 ? 1.4 : 0.65);
        this.groundFxLayer.circle(e.x, e.y + 8, r).stroke({ color: sealCol, width: 2.2, alpha: 0.65 });
        this.groundFxLayer.circle(e.x, e.y + 8, r * 0.78).stroke({ color: 0xfff2c2, width: 1.2, alpha: 0.4 });
        // Inscribed rotating triangle seal
        for (let k = 0; k < 3; k++) {
          const a1 = rot + (k * Math.PI * 2) / 3;
          const a2 = rot + ((k + 1) * Math.PI * 2) / 3;
          this.groundFxLayer
            .moveTo(e.x + Math.cos(a1) * r, e.y + 8 + Math.sin(a1) * r)
            .lineTo(e.x + Math.cos(a2) * r, e.y + 8 + Math.sin(a2) * r)
            .stroke({ color: sealCol, width: 1.5, alpha: 0.48 });
        }
      } else if (e.elite) {
        this.groundFxLayer.circle(e.x, e.y + 6, e.radius + 7).stroke({ color: 0xf1cf7a, width: 2.2, alpha: 0.8 });
      }

      // Telegraph laser / charge sightline
      if (e.aiState === 'telegraph' || e.aiState === 'laser_windup' || e.aiState === 'clock_windup') {
        this.groundFxLayer
          .moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 440, e.y + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xe63946, width: 6, alpha: 0.25 });
        this.groundFxLayer
          .moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 440, e.y + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xf6dc8d, width: 2, alpha: 0.9 });
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.elite ? 48 : 36;
        const bx = e.x - bw / 2;
        const by = e.y - e.radius - 16;
        this.enemyHpGfx.rect(bx - 1.5, by - 1.5, bw + 3, 7).fill({ color: 0x160e09, alpha: 0.92 });
        this.enemyHpGfx
          .rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4)
          .fill({ color: e.elite ? 0xf1cf7a : 0xc93b3f });
      }
    }
    for (const [id, sp] of this.enemySprites.entries()) {
      if (!activeEnemyIds.has(id)) {
        sp.destroy();
        this.enemySprites.delete(id);
      }
    }

    // 5. Orbiting Crimson-Gold Soul Orbs
    for (const orb of sim.player.orbPositions) {
      this.vfxAddGfx.circle(orb.x, orb.y, 16).fill({ color: 0xd93b3f, alpha: 0.34 });
      this.vfxAddGfx.circle(orb.x, orb.y, 9).fill({ color: 0xf6dc8d, alpha: 0.72 });
      this.vfxAddGfx.circle(orb.x, orb.y, 5).fill({ color: 0xffffff, alpha: 0.95 });
    }

    // 6. Gorgeous Layered Player Projectiles (Tapered Ribbon Trails + Starlight Cores!)
    for (const pr of sim.playerProjs.activeList) {
      // Tapered multi-segment ribbon trail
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
        // Double gilded crescent ink-and-starlight sword wave
        this.vfxAddGfx
          .arc(pr.x, pr.y, pr.radius * 1.75, ang - 1.05, ang + 1.05)
          .stroke({ color: 0xf1cf7a, width: 7, alpha: 0.45 });
        this.vfxAddGfx
          .arc(pr.x, pr.y, pr.radius * 1.65, ang - 0.95, ang + 0.95)
          .stroke({ color: pr.color, width: 4.5, alpha: 0.95 });
        this.vfxAddGfx
          .arc(pr.x, pr.y, pr.radius * 1.55, ang - 0.75, ang + 0.75)
          .stroke({ color: 0xffffff, width: 2, alpha: 0.95 });
      } else {
        // Outer glow halo + diamond star core aligned to flight angle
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

    // 7. Pickups & Cathedral-Grade Multi-Layered Loot Pillars!
    for (const l of this.lootLabels) l.destroy();
    this.lootLabels.length = 0;

    for (const pk of sim.pickups) {
      const bob = Math.sin(sim.simTime * 5.5 + pk.id) * 3.5;
      if (pk.kind === 'xp') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 6).fill({ color: 0x66c7e8, alpha: 0.35 });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 4).fill({ color: 0x93e4ff, alpha: 0.95 });
      } else if (pk.kind === 'credits') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 7.5).fill({ color: 0xd9a441, alpha: 0.35 });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 5.2).fill({ color: 0xf1cf7a, alpha: 0.98 });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 2.2).fill({ color: 0xfff8dc });
      } else if (pk.kind === 'heart') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 8.5).fill({ color: 0x36a664, alpha: 0.32 });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 5.8).fill({ color: 0x6be094, alpha: 0.95 });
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

        // Pulsing double ground rune ring
        this.lootBeamGfx.ellipse(pk.x, pk.y + 4, 16 * pulse, 7 * pulse).stroke({ color: rMeta.hex, width: 2.2, alpha: 0.88 });
        if (rarity === 'epic' || rarity === 'legendary') {
          this.lootBeamGfx.ellipse(pk.x, pk.y + 4, 24 * pulse, 10 * pulse).stroke({ color: 0xfff2c2, width: 1.2, alpha: 0.45 });
        }
        // Wide outer translucent light beam + inner crisp core shaft
        this.lootBeamGfx
          .rect(pk.x - beamW * 0.8, pk.y - beamH * 0.85, beamW * 1.6, beamH * 0.85)
          .fill({ color: rMeta.hex, alpha: rarity === 'legendary' ? 0.2 : 0.13 });
        this.lootBeamGfx
          .rect(pk.x - beamW / 2, pk.y - beamH, beamW, beamH)
          .fill({ color: rMeta.hex, alpha: rarity === 'legendary' ? 0.42 : 0.28 });
        this.lootBeamGfx
          .rect(pk.x - 1.5, pk.y - beamH, 3, beamH)
          .fill({ color: 0xfff8dc, alpha: rarity === 'legendary' ? 0.9 : 0.65 });

        // Rising light motes ascending the loot pillar!
        if (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') {
          for (let m = 0; m < 3; m++) {
            const p = (sim.simTime * 0.9 + m * 0.33 + pk.id * 0.17) % 1;
            const my = pk.y - p * beamH;
            const mx = pk.x + Math.sin(sim.simTime * 5 + m * 2.1) * (beamW * 0.5);
            this.lootBeamGfx.circle(mx, my, 2.2 * (1 - p)).fill({ color: 0xfff8dc, alpha: (1 - p) * 0.9 });
          }
        }

        // Drop jewel orb
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 8).fill({ color: rMeta.hex });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 3.6).fill({ color: 0xfff8dc });

        if ((pk.kind === 'equip' || pk.kind === 'gem') && pk.label) {
          const lbl = new Text({
            text: pk.label,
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

    // 8. Enemy Bullets ALWAYS Rendered on Top with Crisp Dark-Sepia Rim & Glint!
    for (const ep of sim.enemyProjs.activeList) {
      // Short subtle direction tail
      const spd = Math.hypot(ep.vx, ep.vy);
      if (spd > 10) {
        const tx = ep.x - (ep.vx / spd) * (ep.radius * 2.1);
        const ty = ep.y - (ep.vy / spd) * (ep.radius * 2.1);
        this.enemyBulletGfx.moveTo(tx, ty).lineTo(ep.x, ep.y).stroke({ color: ep.color, width: ep.radius * 1.1, alpha: 0.35 });
      }
      this.enemyBulletGfx.circle(ep.x, ep.y, ep.radius + 2.6).fill({ color: 0x160e09, alpha: 0.94 });
      this.enemyBulletGfx.circle(ep.x, ep.y, ep.radius).fill({ color: ep.color });
      this.enemyBulletGfx.circle(ep.x - ep.radius * 0.2, ep.y - ep.radius * 0.2, ep.radius * 0.45).fill({ color: 0xfff8e6 });
    }
  }

  private stepAndRenderFx(dt: number): void {
    // 1. Gilded Triple-Layer Calligraphy Sword Slashes
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.slashes.splice(i, 1);
        continue;
      }
      const a = s.life / s.maxLife;
      const r = s.radius * (1.08 - a * 0.12);
      this.vfxAddGfx
        .arc(s.x, s.y, r + 4, s.angle - s.arc * 0.52, s.angle + s.arc * 0.52)
        .stroke({ color: 0xf1cf7a, width: 22 * a, alpha: 0.34 * a });
      this.vfxAddGfx
        .arc(s.x, s.y, r, s.angle - s.arc * 0.5, s.angle + s.arc * 0.5)
        .stroke({ color: s.color, width: 14 * a, alpha: 0.78 * a });
      this.vfxAddGfx
        .arc(s.x, s.y, r * 0.95, s.angle - s.arc * 0.44, s.angle + s.arc * 0.44)
        .stroke({ color: 0xfff8dc, width: 4.5 * a, alpha: 0.95 * a });
    }

    // 2. Glowing Sparks & 4-Point Cross Star Glints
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
      const sz = pt.size * a;
      if (pt.star) {
        const arm = sz * 2.4;
        this.vfxAddGfx
          .moveTo(pt.x - arm, pt.y)
          .lineTo(pt.x + arm, pt.y)
          .moveTo(pt.x, pt.y - arm)
          .lineTo(pt.x, pt.y + arm)
          .stroke({ color: pt.color, width: Math.max(1, sz * 0.55), alpha: 0.92 * a });
        this.vfxAddGfx.circle(pt.x, pt.y, sz * 0.6).fill({ color: 0xffffff, alpha: 0.95 * a });
      } else {
        this.vfxAddGfx.circle(pt.x, pt.y, sz * 1.5).fill({ color: pt.color, alpha: 0.35 * a });
        this.vfxAddGfx.circle(pt.x, pt.y, sz).fill({ color: pt.color, alpha: 0.95 * a });
      }
    }

    // 3. Triple-Layer Arcane Laser Beams + Muzzle Starburst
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

    // 4. Jagged Crackling Chain Lightning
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
          const mx = (p0.x + p1.x) * 0.5 + (Math.random() - 0.5) * 22;
          const my = (p0.y + p1.y) * 0.5 + (Math.random() - 0.5) * 22;
          jagged.push({ x: mx, y: my }, p1);
        }
        this.vfxAddGfx.moveTo(jagged[0].x, jagged[0].y);
        for (let k = 1; k < jagged.length; k++) this.vfxAddGfx.lineTo(jagged[k].x, jagged[k].y);
        this.vfxAddGfx.stroke({ color: l.color, width: 8 * a, alpha: 0.38 * a });

        this.vfxAddGfx.moveTo(jagged[0].x, jagged[0].y);
        for (let k = 1; k < jagged.length; k++) this.vfxAddGfx.lineTo(jagged[k].x, jagged[k].y);
        this.vfxAddGfx.stroke({ color: 0xfff7dc, width: 2.6 * a, alpha: 0.96 * a });
      }
    }

    // 5. Concentric Double-Ring Rune Shockwaves
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const curR = r.radius * (0.28 + prog * 0.76);
      this.vfxAddGfx
        .circle(r.x, r.y, curR)
        .stroke({ color: r.color, width: 6.5 * (1 - prog), alpha: 0.85 * (1 - prog) });
      this.vfxAddGfx
        .circle(r.x, r.y, curR * 0.78)
        .stroke({ color: 0xfff2c2, width: 2.5 * (1 - prog), alpha: 0.65 * (1 - prog) });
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

    // 6. Stylized Serif Floating Damage & Crit Numbers (with elastic Crit Scale Pop!)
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

    // 7. Golden Dash Afterimages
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
