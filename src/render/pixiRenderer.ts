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
}

interface AfterimageFx {
  sprite: Sprite;
  life: number;
  maxLife: number;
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
 * Dual-Scene PixiJS v8 WebGL2 Renderer for 《星辉异象录》:
 * Renders both the walkable Starlight Academy Plaza (Town) and the 4 Academy Biomes (Dungeons),
 * with GPU-safe chunked tilemaps, tall vertical equipment loot beams, weapon slash arcs,
 * overhead player titles, pet companions, and crystal-clear enemy bullets on top.
 */
export class PixiRenderer {
  app!: Application;
  readonly assets = new AssetRegistry();

  private world = new Container();
  private floorLayer = new Container();
  private groundFxLayer = new Graphics();
  private lightLayer = new Container();
  private gateGfx = new Graphics();
  private entityLayer = new Container();
  private vfxAddGfx = new Graphics();
  private lootBeamGfx = new Graphics();
  private enemyBulletGfx = new Graphics();
  private labelLayer = new Container();
  private textLayer = new Container();
  private vignetteSprite: Sprite | null = null;
  private titleBackdrop: TitleBackdrop | null = null;
  private ambientMotes: Array<{ ox: number; oy: number; phase: number; spd: number; size: number }> = [];
  pointerNormX = 0;
  pointerNormY = 0;

  private bakedKey = '';
  private bakedChunkTextures: Texture[] = [];
  private lightSprites: Sprite[] = [];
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
  private enemyHpGfx = new Graphics();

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
      backgroundColor: 0x0d0f18,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    await this.assets.loadAll();

    this.entityLayer.sortableChildren = true;
    this.vfxAddGfx.blendMode = 'add';

    this.world.addChild(this.floorLayer);
    this.world.addChild(this.groundFxLayer);
    this.world.addChild(this.lightLayer);
    this.world.addChild(this.gateGfx);
    this.world.addChild(this.entityLayer);
    this.world.addChild(this.enemyHpGfx);
    this.world.addChild(this.vfxAddGfx);
    this.world.addChild(this.lootBeamGfx);
    this.world.addChild(this.enemyBulletGfx);
    this.world.addChild(this.labelLayer);
    this.world.addChild(this.textLayer);
    this.app.stage.addChild(this.world);

    this.titleBackdrop = new TitleBackdrop(this.assets.glowTexture);
    this.app.stage.addChild(this.titleBackdrop.container);

    this.vignetteSprite = this.createVignetteSprite();
    this.app.stage.addChild(this.vignetteSprite);

    for (let i = 0; i < 36; i++) {
      this.ambientMotes.push({
        ox: (Math.random() - 0.5) * 1150,
        oy: (Math.random() - 0.5) * 720,
        phase: Math.random() * Math.PI * 2,
        spd: 14 + Math.random() * 26,
        size: 1.6 + Math.random() * 2.2,
      });
    }

    this.playerSprite = new Sprite(this.assets.get('student').frames[0]);
    this.playerSprite.anchor.set(0.5, 0.64);
    this.entityLayer.addChild(this.playerSprite);

    this.weaponSprite = new Sprite(this.assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.24, 0.52);
    this.entityLayer.addChild(this.weaponSprite);

    this.petSprite = new Sprite(this.assets.get('pet_cat').frames[0]);
    this.petSprite.anchor.set(0.5, 0.65);
    this.petSprite.visible = false;
    this.entityLayer.addChild(this.petSprite);

    this.playerTitleText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'system-ui, sans-serif',
        fontSize: 11,
        fontWeight: '800',
        fill: '#93c5fd',
        stroke: { color: '#090b12', width: 3 },
      }),
    });
    this.playerTitleText.anchor.set(0.5, 1);
    this.labelLayer.addChild(this.playerTitleText);

    this.npcInteractPrompt = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12,
        fontWeight: '800',
        fill: '#fde047',
        stroke: { color: '#090b12', width: 3.5 },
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
    const g = ctx.createRadialGradient(256, 256, 155, 256, 256, 355);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.75, 'rgba(6,8,16,0.12)');
    g.addColorStop(1, 'rgba(5,7,14,0.44)');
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
        for (let i = 0; i < ev.count; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = ev.speed * (0.35 + Math.random() * 0.75);
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            size: 2.5 + Math.random() * 3.5,
            color: ev.color,
            life: 0.22 + Math.random() * 0.25,
            maxLife: 0.45,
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
      } else if (ev.type === 'ring') {
        this.rings.push({ x: ev.x, y: ev.y, radius: ev.radius, color: ev.color, life: ev.life, maxLife: ev.life });
      } else if (ev.type === 'text') {
        const node = new Text({
          text: ev.text,
          style: new TextStyle({
            fontFamily: 'system-ui, sans-serif',
            fontSize: ev.size,
            fontWeight: '900',
            fill: ev.color,
            stroke: { color: '#090b12', width: 3.5 },
          }),
        });
        node.anchor.set(0.5);
        node.position.set(ev.x, ev.y);
        this.textLayer.addChild(node);
        this.floatTexts.push({
          node,
          vx: (Math.random() - 0.5) * 24,
          vy: -54,
          life: 0.65,
          maxLife: 0.65,
        });
      } else if (ev.type === 'afterimage') {
        const sp = new Sprite(this.assets.get('student').frames[0]);
        sp.anchor.set(0.5, 0.64);
        sp.position.set(ev.x, ev.y);
        sp.scale.set(ev.flipX ? -ev.scale : ev.scale, ev.scale);
        sp.tint = 0x38bdf8;
        sp.alpha = 0.55;
        this.entityLayer.addChild(sp);
        this.afterimages.push({ sprite: sp, life: 0.22, maxLife: 0.22 });
      }
    }
  }

  private clearSceneCaches(): void {
    this.floorLayer.removeChildren();
    for (const tex of this.bakedChunkTextures) tex.destroy(true);
    this.bakedChunkTextures.length = 0;

    for (const s of this.lampSprites) s.destroy();
    this.lampSprites.length = 0;
    for (const s of this.lightSprites) s.destroy();
    this.lightSprites.length = 0;
    this.lightLayer.removeChildren();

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

            if (tile === TileType.FLOOR || tile === TileType.GATE) {
              const checker = (tx + ty) % 2 === 0;
              ctx.fillStyle = rgbCss(checker ? theme.floorBase : theme.floorAlt, 0.94 + h1 * 0.12);
              ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

              // Crisp cobblestone tile bevel
              ctx.fillStyle = 'rgba(255,255,255,0.045)';
              ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
              ctx.fillStyle = 'rgba(0,0,0,0.22)';
              ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
              ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);

              // Subtle Academy stone carpet / inlay in Town center
              if (isTown && tx >= 11 && tx <= 16 && ty >= 6 && ty <= 11) {
                ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
                ctx.fillRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);
              }
              if (h1 < 0.08) {
                ctx.fillStyle = rgbCss(theme.accentGlow, 1, 0.16);
                ctx.fillRect(px + 12, py + 12, 5, 5);
              }

              // Soft wall ambient occlusion shadow on floor just below walls
              if (grid.get(tx, ty - 1) === TileType.WALL || grid.get(tx, ty - 1) === TileType.PILLAR) {
                const grad = ctx.createLinearGradient(px, py, px, py + 14);
                grad.addColorStop(0, 'rgba(0,0,0,0.44)');
                grad.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = grad;
                ctx.fillRect(px, py, TILE_SIZE, 14);
              }
            } else if (tile === TileType.WALL) {
              ctx.fillStyle = rgbCss(theme.wallTop);
              ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              const below = grid.get(tx, ty + 1);
              if (below === TileType.FLOOR || below === TileType.GATE) {
                ctx.fillStyle = rgbCss(theme.wallFront);
                ctx.fillRect(px, py + 12, TILE_SIZE, TILE_SIZE - 12);
                ctx.fillStyle = rgbCss(theme.wallHighlight);
                ctx.fillRect(px, py + 10, TILE_SIZE, 4);
                ctx.fillStyle = 'rgba(0,0,0,0.28)';
                ctx.fillRect(px, py + 24, TILE_SIZE, 2);
                ctx.fillRect(px + 19, py + 14, 2, 10);
              } else {
                ctx.fillStyle = rgbCss(theme.wallHighlight, 0.45);
                ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
              }
            } else if (tile === TileType.PILLAR) {
              ctx.fillStyle = rgbCss(theme.floorBase);
              ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              ctx.fillStyle = rgbCss(theme.pillarColor);
              ctx.fillRect(px + 5, py + 2, TILE_SIZE - 10, TILE_SIZE - 4);
              ctx.fillStyle = rgbCss(theme.wallHighlight);
              ctx.fillRect(px + 4, py, TILE_SIZE - 8, 8);
              ctx.fillStyle = rgbCss(theme.accentGlow, 1, 0.72);
              ctx.fillRect(px + 16, py + 14, 8, 8);
            }
          }
        }

        // Draw Starlight Academy Emblem in center of Town courtyard
        if (isTown && tx0 === 0 && ty0 === 0) {
          const cx = 14 * TILE_SIZE;
          const cy = 9 * TILE_SIZE;
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, 86, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 56, 0, Math.PI * 2);
          ctx.stroke();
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

  private ensureSceneBaked(sim: GameSimulation): void {
    const key =
      sim.sceneMode === 'town'
        ? 'town_academy'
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
        floorBase: 0x262e45,
        floorAlt: 0x2d3752,
        floorAccent: 0x1d2336,
        wallTop: 0x141829,
        wallFront: 0x3b456b,
        wallHighlight: 0x6273ad,
        pillarColor: 0x485685,
        accentGlow: 0x38bdf8,
        fogTint: 0x0d101c,
        torchColor: 0xfde047,
      };
      this.bakeGridChunks(sim.town.grid, townTheme, true);

      // Town Lamps + Warm Glows
      for (const lp of sim.town.lamps) {
        const sp = new Sprite(this.assets.get('lamp').frames[0]);
        sp.anchor.set(0.5, 0.8);
        sp.position.set(lp.x, lp.y);
        sp.scale.set(1.55);
        sp.zIndex = lp.y;
        this.entityLayer.addChild(sp);
        this.lampSprites.push(sp);

        const glow = new Sprite(this.assets.glowTexture);
        glow.anchor.set(0.5);
        glow.position.set(lp.x, lp.y - 14);
        glow.scale.set(2.4);
        glow.tint = 0xfde047;
        glow.alpha = 0.25;
        glow.blendMode = 'add';
        this.lightLayer.addChild(glow);
        this.lightSprites.push(glow);
      }

      // Town NPCs & Portals
      for (const npc of sim.town.npcs) {
        const wx = (npc.tileX + 0.5) * TILE_SIZE;
        const wy = (npc.tileY + 0.5) * TILE_SIZE;
        const set = this.assets.get(npc.spriteKey);
        const sp = new Sprite(set.frames[0]);
        sp.anchor.set(0.5, 0.72);
        sp.position.set(wx, wy);
        sp.scale.set(set.baseScale);
        sp.zIndex = wy;
        this.entityLayer.addChild(sp);
        this.npcSprites.set(npc.id, sp);

        const glow = new Sprite(this.assets.glowTexture);
        glow.anchor.set(0.5);
        glow.position.set(wx, wy - 6);
        glow.scale.set(1.9);
        glow.tint = npc.glowColor;
        glow.alpha = 0.24;
        glow.blendMode = 'add';
        this.lightLayer.addChild(glow);
        this.lightSprites.push(glow);

        const lbl = new Text({
          text: `${npc.name}\n[${npc.roleTag}]`,
          style: new TextStyle({
            fontFamily: 'system-ui, sans-serif',
            fontSize: 11,
            fontWeight: '800',
            fill: '#f8fafc',
            align: 'center',
            stroke: { color: '#090b12', width: 3.5 },
          }),
        });
        lbl.anchor.set(0.5, 1);
        lbl.position.set(wx, wy - 36);
        this.labelLayer.addChild(lbl);
        this.activeNpcLabels.set(npc.id, lbl);
      }
    } else if (sim.sceneMode === 'dungeon' && sim.floor) {
      this.bakeGridChunks(sim.floor.grid, sim.currentBiome, false);

      for (const lp of sim.floor.torches) {
        const sp = new Sprite(this.assets.get('lamp').frames[0]);
        sp.anchor.set(0.5, 0.8);
        sp.position.set(lp.x, lp.y);
        sp.scale.set(1.45);
        sp.zIndex = lp.y;
        this.entityLayer.addChild(sp);
        this.lampSprites.push(sp);

        const glow = new Sprite(this.assets.glowTexture);
        glow.anchor.set(0.5);
        glow.position.set(lp.x, lp.y - 10);
        glow.scale.set(2.15);
        glow.tint = sim.currentBiome.torchColor;
        glow.alpha = 0.24;
        glow.blendMode = 'add';
        this.lightLayer.addChild(glow);
        this.lightSprites.push(glow);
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

    // Smooth responsive zoom (slightly wider view on short mobile landscape screens so arena feels spacious!)
    const targetBaseZoom = this.app.screen.height < 460 ? 0.78 : this.app.screen.height < 640 ? 0.9 : 1.0;
    this.zoom += (targetBaseZoom - this.zoom) * Math.min(1, dt * 8);

    // Smooth camera tracking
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

    // Animate lamps
    const lampFrames = this.assets.get('lamp').frames;
    const lampIdx = Math.floor(sim.simTime * 7) % lampFrames.length;
    for (const ls of this.lampSprites) ls.texture = lampFrames[lampIdx];

    this.groundFxLayer.clear();
    this.gateGfx.clear();
    this.enemyHpGfx.clear();
    this.vfxAddGfx.clear();
    this.lootBeamGfx.clear();
    this.enemyBulletGfx.clear();

    // Update Player Sprite + Overhead Title + Weapon Sprite
    const heroSet = this.assets.get('student');
    const frameIdx = Math.floor(sim.player.animTimer) % heroSet.frames.length;
    this.playerSprite.texture = sim.player.hurtFlash > 0 ? heroSet.flashFrames[frameIdx] : heroSet.frames[frameIdx];
    this.playerSprite.position.set(sim.player.x, sim.player.y);
    const pScale = heroSet.baseScale;
    this.playerSprite.scale.set(sim.player.facingLeft ? -pScale : pScale, pScale);
    this.playerSprite.alpha = sim.player.invulnTimer > 0 && Math.floor(sim.simTime * 22) % 2 === 0 ? 0.55 : 1;
    this.playerSprite.zIndex = sim.player.y;

    // Ground shadow under player
    this.groundFxLayer.ellipse(sim.player.x, sim.player.y + 13, 14, 6).fill({ color: 0x000000, alpha: 0.35 });

    // Overhead Title Badge
    if (this.playerTitleText) {
      const title = sim.build.activeTitle;
      if (title) {
        this.playerTitleText.visible = true;
        this.playerTitleText.text = `【${title.name}】`;
        this.playerTitleText.style.fill = title.color;
        this.playerTitleText.position.set(sim.player.x, sim.player.y - 34);
      } else {
        this.playerTitleText.visible = false;
      }
    }

    // Held Weapon (shown during dungeon combat)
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
      this.petSprite.position.set(sim.pet.x, sim.pet.y - Math.abs(Math.sin(sim.pet.animTimer)) * 3);
      this.petSprite.scale.set(sim.pet.facingLeft ? -pSet.baseScale : pSet.baseScale, pSet.baseScale);
      this.petSprite.zIndex = sim.pet.y;
      this.groundFxLayer.ellipse(sim.pet.x, sim.pet.y + 9, 10, 4.5).fill({ color: 0x000000, alpha: 0.3 });
    } else {
      this.petSprite.visible = false;
    }

    if (sim.sceneMode === 'town') {
      this.renderTownDynamic(sim);
    } else if (sim.sceneMode === 'dungeon') {
      this.renderDungeonDynamic(sim);
    }

    // Subtle biome-colored ambient floating fireflies / stardust motes in Town & Dungeons
    const moteColor = sim.sceneMode === 'town' ? 0xfde047 : sim.currentBiome.accentGlow;
    for (const m of this.ambientMotes) {
      m.oy -= m.spd * dt;
      if (m.oy < -380) {
        m.oy = 380;
        m.ox = (Math.random() - 0.5) * 1150;
      }
      const wx = this.camX + m.ox + Math.sin(sim.simTime * 1.4 + m.phase) * 18;
      const wy = this.camY + m.oy;
      const tw = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(sim.simTime * 2.4 + m.phase));
      this.vfxAddGfx.circle(wx, wy, m.size * 1.9).fill({ color: moteColor, alpha: tw * 0.28 });
      this.vfxAddGfx.circle(wx, wy, m.size).fill({ color: 0xffffff, alpha: tw * 0.7 });
    }

    this.stepAndRenderFx(dt);
  }

  private renderTownDynamic(sim: GameSimulation): void {
    if (!sim.town) return;
    const questReady = isMainQuestReadyToClaim(sim.profile);

    for (const npc of sim.town.npcs) {
      const sp = this.npcSprites.get(npc.id);
      if (!sp) continue;
      const set = this.assets.get(npc.spriteKey);
      const idx = Math.floor(sim.simTime * 3.2) % set.frames.length;
      sp.texture = set.frames[idx];
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      this.groundFxLayer.ellipse(wx, wy + 12, 16, 6.5).fill({ color: 0x000000, alpha: 0.34 });

      const lbl = this.activeNpcLabels.get(npc.id);
      if (lbl) {
        if (npc.id === 'mentor' && questReady) {
          lbl.text = `❗ ${npc.name}\n[可交付主线!]`;
          lbl.style.fill = '#fde047';
        } else if (npc.id === 'portal_tower') {
          lbl.text = sim.profile.graduated ? `✨ ${npc.name}\n[已获毕业推荐函]` : `🔒 ${npc.name}\n[毕业后解锁第二幕]`;
          lbl.style.fill = sim.profile.graduated ? '#fde047' : '#94a3b8';
        } else {
          lbl.text = `${npc.name}\n[${npc.roleTag}]`;
          lbl.style.fill = '#f8fafc';
        }
      }
    }

    // Highlight nearest interactive NPC
    if (sim.nearbyTownNpc && this.npcInteractPrompt) {
      const wx = (sim.nearbyTownNpc.tileX + 0.5) * TILE_SIZE;
      const wy = (sim.nearbyTownNpc.tileY + 0.5) * TILE_SIZE;
      const pulse = 1 + Math.sin(sim.simTime * 6) * 0.08;
      this.groundFxLayer
        .circle(wx, wy + 6, 32 * pulse)
        .stroke({ color: 0xfde047, width: 2.5, alpha: 0.85 });
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] 交互 · ${sim.nearbyTownNpc.name}`;
      this.npcInteractPrompt.position.set(wx, wy - 66);
    } else if (this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = false;
    }

    // Clean any leftover loot labels
    for (const l of this.lootLabels) l.destroy();
    this.lootLabels.length = 0;
  }

  private renderDungeonDynamic(sim: GameSimulation): void {
    if (!sim.floor) return;

    // 1. Arcane Rune Gates (locked combat rooms)
    const grid = sim.floor.grid;
    for (const r of sim.floor.rooms) {
      if (r.state !== 'locked') continue;
      for (const g of r.gateTiles) {
        if (grid.get(g.tx, g.ty) !== TileType.GATE) continue;
        const x = g.tx * TILE_SIZE;
        const y = g.ty * TILE_SIZE;
        const pulse = 0.55 + Math.sin(sim.simTime * 9 + g.tx + g.ty) * 0.25;
        this.gateGfx.rect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6).fill({ color: 0x38bdf8, alpha: 0.18 * pulse });
        this.gateGfx.rect(x + 6, y + 16, TILE_SIZE - 12, 6).fill({ color: 0x818cf8, alpha: 0.85 });
        this.gateGfx.rect(x + 10, y + 18, TILE_SIZE - 20, 2).fill({ color: 0xe0f2fe, alpha: 0.95 });
      }
    }

    // 2. Spawn Portals & Enemy Bomb Telegraphs
    for (const sp of sim.spawnPortals) {
      const p = 1 - sp.timer / sp.maxTimer;
      const rad = (sp.isBoss ? 52 : 24) * (0.4 + p * 0.7);
      this.groundFxLayer.circle(sp.x, sp.y, rad).fill({ color: sp.color, alpha: 0.24 });
      this.groundFxLayer.circle(sp.x, sp.y, rad).stroke({ color: sp.color, width: 2.5, alpha: 0.85 });
    }
    for (const z of sim.zones) {
      const prog = 1 - z.life / z.maxLife;
      this.groundFxLayer.circle(z.x, z.y, z.radius).fill({ color: 0xf43f5e, alpha: 0.16 });
      this.groundFxLayer.circle(z.x, z.y, z.radius * prog).fill({ color: 0xf43f5e, alpha: 0.25 });
      this.groundFxLayer.circle(z.x, z.y, z.radius).stroke({ color: 0xfda4af, width: 2.5, alpha: 0.9 });
    }

    // 3. Crates, Chests, Starlight Fountains
    const activeCrates = new Set<number>();
    for (const c of sim.crates) {
      activeCrates.add(c.id);
      let sp = this.crateSprites.get(c.id);
      if (!sp) {
        sp = new Sprite(this.assets.get('crate').frames[0]);
        sp.anchor.set(0.5, 0.65);
        sp.scale.set(1.5);
        this.entityLayer.addChild(sp);
        this.crateSprites.set(c.id, sp);
      }
      const set = this.assets.get('crate');
      sp.texture = c.hitFlash > 0 ? set.flashFrames[0] : set.frames[0];
      sp.position.set(c.x, c.y);
      sp.zIndex = c.y;
    }
    for (const [id, sp] of this.crateSprites.entries()) {
      if (!activeCrates.has(id)) {
        sp.destroy();
        this.crateSprites.delete(id);
      }
    }

    for (const ch of sim.chests) {
      let sp = this.chestSprites.get(ch.id);
      if (!sp) {
        sp = new Sprite(this.assets.get('chest').frames[0]);
        sp.anchor.set(0.5, 0.65);
        sp.scale.set(1.65);
        this.entityLayer.addChild(sp);
        this.chestSprites.set(ch.id, sp);
      }
      const set = this.assets.get('chest');
      sp.texture = ch.opened ? set.frames[1] ?? set.frames[0] : set.frames[0];
      sp.position.set(ch.x, ch.y - (ch.opened ? 0 : Math.sin(ch.bob) * 3));
      sp.zIndex = ch.y;
      if (!ch.opened) {
        this.groundFxLayer.circle(ch.x, ch.y + 4, 28).fill({ color: 0xfacc15, alpha: 0.14 });
      }
    }

    for (const sh of sim.shrines) {
      let sp = this.shrineSprites.get(sh.roomId);
      if (!sp) {
        sp = new Sprite(this.assets.get('shrine').frames[0]);
        sp.anchor.set(0.5, 0.65);
        sp.scale.set(1.75);
        this.entityLayer.addChild(sp);
        this.shrineSprites.set(sh.roomId, sp);
      }
      const set = this.assets.get('shrine');
      sp.texture = sh.used ? set.frames[1] ?? set.frames[0] : set.frames[0];
      sp.position.set(sh.x, sh.y);
      sp.zIndex = sh.y;
      if (!sh.used) {
        this.groundFxLayer.circle(sh.x, sh.y + 4, 34).fill({ color: 0x38bdf8, alpha: 0.16 });
      }
    }

    // Dungeon Shrine prompt
    const interactLbl = sim.getNearbyDungeonInteractLabel();
    if (interactLbl && this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] ${interactLbl}`;
      this.npcInteractPrompt.position.set(sim.player.x, sim.player.y - 56);
    } else if (this.npcInteractPrompt) {
      this.npcInteractPrompt.visible = false;
    }

    // 4. Enemies & HP Bars
    const activeEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      activeEnemyIds.add(e.id);
      let sp = this.enemySprites.get(e.id);
      const set = this.assets.get(e.spriteKey);
      if (!sp) {
        sp = new Sprite(set.frames[0]);
        sp.anchor.set(0.5, 0.65);
        this.entityLayer.addChild(sp);
        this.enemySprites.set(e.id, sp);
      }
      const fi = Math.floor(e.animTimer) % set.frames.length;
      sp.texture = e.hitFlash > 0 ? set.flashFrames[fi] : set.frames[fi];
      sp.position.set(e.x, e.y);
      const sx = e.scale * (1 + e.squash * 0.22);
      const sy = e.scale * (1 - e.squash * 0.16);
      sp.scale.set(e.facingLeft ? -sx : sx, sy);
      sp.zIndex = e.y;

      this.groundFxLayer.ellipse(e.x, e.y + e.radius * 0.72, e.radius * 0.85, e.radius * 0.34).fill({ color: 0x000000, alpha: 0.36 });
      if (e.elite) {
        this.groundFxLayer.circle(e.x, e.y + 6, e.radius + 6).stroke({ color: 0xfacc15, width: 2, alpha: 0.75 });
      }
      // Telegraph line for chargers / boss lasers
      if (e.aiState === 'telegraph' || e.aiState === 'laser_windup' || e.aiState === 'clock_windup') {
        this.groundFxLayer
          .moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 420, e.y + Math.sin(e.aimAngle) * 420)
          .stroke({ color: 0xf43f5e, width: 3, alpha: 0.7 });
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.elite ? 46 : 34;
        const bx = e.x - bw / 2;
        const by = e.y - e.radius - 14;
        this.enemyHpGfx.rect(bx - 1, by - 1, bw + 2, 6).fill({ color: 0x090b12, alpha: 0.85 });
        this.enemyHpGfx
          .rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4)
          .fill({ color: e.elite ? 0xfacc15 : 0xf43f5e });
      }
    }
    for (const [id, sp] of this.enemySprites.entries()) {
      if (!activeEnemyIds.has(id)) {
        sp.destroy();
        this.enemySprites.delete(id);
      }
    }

    // 5. Orbiting Soul Orbs
    for (const orb of sim.player.orbPositions) {
      this.vfxAddGfx.circle(orb.x, orb.y, 13).fill({ color: 0xf43f5e, alpha: 0.4 });
      this.vfxAddGfx.circle(orb.x, orb.y, 7).fill({ color: 0xfda4af, alpha: 0.95 });
    }

    // 6. Player Projectiles
    for (const pr of sim.playerProjs.activeList) {
      if (pr.trail.length >= 2) {
        this.vfxAddGfx.moveTo(pr.trail[0].x, pr.trail[0].y);
        for (let i = 1; i < pr.trail.length; i++) this.vfxAddGfx.lineTo(pr.trail[i].x, pr.trail[i].y);
        this.vfxAddGfx.stroke({ color: pr.color, width: pr.radius * 1.1, alpha: 0.45 });
      }
      if (pr.shape === 'slash_wave') {
        const ang = Math.atan2(pr.vy, pr.vx);
        this.vfxAddGfx
          .arc(pr.x, pr.y, pr.radius * 1.6, ang - 0.95, ang + 0.95)
          .stroke({ color: pr.color, width: 4.5, alpha: 0.92 });
      } else {
        this.vfxAddGfx.circle(pr.x, pr.y, pr.radius * 1.5).fill({ color: pr.color, alpha: 0.35 });
        this.vfxAddGfx.circle(pr.x, pr.y, pr.radius).fill({ color: 0xffffff, alpha: 0.95 });
      }
    }

    // 7. Pickups & Tall Shimmering Loot Light Beams!
    for (const l of this.lootLabels) l.destroy();
    this.lootLabels.length = 0;

    for (const pk of sim.pickups) {
      const bob = Math.sin(sim.simTime * 6 + pk.id) * 3;
      if (pk.kind === 'xp') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 4.5).fill({ color: 0x38bdf8, alpha: 0.95 });
      } else if (pk.kind === 'credits') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 5.5).fill({ color: 0xfacc15, alpha: 0.98 });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 2.5).fill({ color: 0xfef9c3 });
      } else if (pk.kind === 'heart') {
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 6.5).fill({ color: 0x4ade80, alpha: 0.95 });
      } else {
        // Material / Equipment / Gem -> Vertical Shimmering Loot Pillar!
        const rarity = pk.rarity ?? 'common';
        const rMeta = RARITY_META[rarity];
        const beamH =
          rarity === 'legendary'
            ? 145
            : rarity === 'epic'
              ? 110
              : rarity === 'rare'
                ? 76
                : rarity === 'uncommon'
                  ? 48
                  : 24;
        const beamW = rarity === 'legendary' ? 14 : rarity === 'epic' ? 10 : 6;
        // Ground ring
        this.lootBeamGfx.ellipse(pk.x, pk.y + 4, 14, 6).stroke({ color: rMeta.hex, width: 2, alpha: 0.8 });
        // Vertical glowing light pillar
        this.lootBeamGfx
          .rect(pk.x - beamW / 2, pk.y - beamH, beamW, beamH)
          .fill({ color: rMeta.hex, alpha: rarity === 'legendary' ? 0.36 : 0.26 });
        this.lootBeamGfx
          .rect(pk.x - 1.5, pk.y - beamH, 3, beamH)
          .fill({ color: 0xffffff, alpha: rarity === 'legendary' ? 0.85 : 0.6 });
        // Drop orb core
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 7.5).fill({ color: rMeta.hex });
        this.lootBeamGfx.circle(pk.x, pk.y + bob, 3.5).fill({ color: 0xffffff });

        // Floating item tag for Rare/Epic/Legendary/Gem drops
        if ((pk.kind === 'equip' || pk.kind === 'gem') && pk.label) {
          const lbl = new Text({
            text: pk.label,
            style: new TextStyle({
              fontFamily: 'system-ui, sans-serif',
              fontSize: rarity === 'legendary' ? 12 : 11,
              fontWeight: '800',
              fill: rMeta.color,
              stroke: { color: '#090b12', width: 3 },
            }),
          });
          lbl.anchor.set(0.5, 1);
          lbl.position.set(pk.x, pk.y - 14 + bob);
          this.labelLayer.addChild(lbl);
          this.lootLabels.push(lbl);
        }
      }
    }

    // 8. Enemy Bullets ALWAYS Rendered on Top with Crisp Dark Rim!
    for (const ep of sim.enemyProjs.activeList) {
      this.enemyBulletGfx.circle(ep.x, ep.y, ep.radius + 2.5).fill({ color: 0x090b12, alpha: 0.92 });
      this.enemyBulletGfx.circle(ep.x, ep.y, ep.radius).fill({ color: ep.color });
      this.enemyBulletGfx.circle(ep.x, ep.y, ep.radius * 0.45).fill({ color: 0xffffff });
    }
  }

  private stepAndRenderFx(dt: number): void {
    // Slashes (Pen Blade sweeping arc!)
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.slashes.splice(i, 1);
        continue;
      }
      const a = s.life / s.maxLife;
      this.vfxAddGfx
        .arc(s.x, s.y, s.radius * (1.05 - a * 0.1), s.angle - s.arc * 0.5, s.angle + s.arc * 0.5)
        .stroke({ color: s.color, width: 16 * a, alpha: 0.65 * a });
      this.vfxAddGfx
        .arc(s.x, s.y, s.radius * 0.96, s.angle - s.arc * 0.48, s.angle + s.arc * 0.48)
        .stroke({ color: 0xffffff, width: 5 * a, alpha: 0.9 * a });
    }

    // Particles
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
      this.vfxAddGfx.circle(pt.x, pt.y, pt.size * (pt.life / pt.maxLife)).fill({ color: pt.color, alpha: 0.9 });
    }

    // Beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.beams.splice(i, 1);
        continue;
      }
      const a = b.life / b.maxLife;
      this.vfxAddGfx.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ color: b.color, width: b.width * a, alpha: 0.75 });
      this.vfxAddGfx.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ color: 0xffffff, width: b.width * 0.4 * a, alpha: 0.95 });
    }

    // Lightning
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.lightnings.splice(i, 1);
        continue;
      }
      const a = l.life / l.maxLife;
      if (l.points.length >= 2) {
        this.vfxAddGfx.moveTo(l.points[0].x, l.points[0].y);
        for (let k = 1; k < l.points.length; k++) {
          this.vfxAddGfx.lineTo(l.points[k].x, l.points[k].y);
        }
        this.vfxAddGfx.stroke({ color: l.color, width: 4 * a, alpha: 0.9 });
      }
    }

    // Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      this.vfxAddGfx
        .circle(r.x, r.y, r.radius * (0.35 + prog * 0.65))
        .stroke({ color: r.color, width: 5 * (1 - prog), alpha: 0.85 * (1 - prog) });
    }

    // Float texts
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
      ft.vy *= Math.pow(0.25, dt);
      ft.node.alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    }

    // Dash afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) {
        ai.sprite.destroy();
        this.afterimages.splice(i, 1);
        continue;
      }
      ai.sprite.alpha = (ai.life / ai.maxLife) * 0.5;
    }
  }
}
