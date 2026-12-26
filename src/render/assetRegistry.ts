import { Texture, TextureSource } from 'pixi.js';
import uiAtlasUrl from '../assets/ui_atlas.png';
import uiAtlasMeta from '../assets/ui_atlas.json';
import { ActId } from '../sim/rpg/types';

export type AnimClipName = 'idle' | 'walk' | 'attack';

export interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  ax?: number;
  ay?: number;
}

export interface CompiledSpriteTextures {
  frames: Texture[];
  flashFrames: Texture[];
  canvases: HTMLCanvasElement[];
  /** Per-frame normalized [0..1] PixiJS anchors (prevents horizontal jitter on wide smear frames!). */
  frameAnchors: Array<{ ax: number; ay: number }>;
  width: number;
  height: number;
  baseScale: number;
  scaleNorm: number;
  anchorX: number;
  anchorY: number;
  isPainted: boolean;
  clips?: Partial<Record<AnimClipName, Texture[]>>;
}

interface AtlasJson {
  atlas?: string;
  mode?: 'pixel' | 'painted';
  width: number;
  height: number;
  frames: Record<string, AtlasFrameRect>;
}

/**
 * V6 Production HD-Pixel Scale Calibration (TILE_SIZE = 40px):
 * - Protagonist native 110px pixel grid -> 0.74x scale = crisp 81px nimble Academy apprentice.
 * - All World Entities (NPCs 108-118px -> 82-90px, Monsters, Giant Bosses, Portals, Props, Weapons)
 *   are compiled at the EXACT same ~110px-class HD-pixel density (`WORLD_SCALE = 0.76`) so Hero,
 *   NPCs, Pets, and Props share IDENTICAL razor-sharp 32-bit pixel clarity AND natural proportions!
 */
const HERO_SCALE = 0.74;
const WORLD_SCALE = 0.76;
const PET_SCALE = 0.74;

const SPRITE_META: Record<string, { baseScale: number; scaleNorm?: number }> = {
  // V6 20-Frame Midnight-Navy Starlight Spellsword Protagonist
  student: { baseScale: HERO_SCALE },
  hero_idle: { baseScale: HERO_SCALE },
  hero_run: { baseScale: HERO_SCALE },
  hero_run_sword: { baseScale: HERO_SCALE },
  hero_guard: { baseScale: HERO_SCALE },
  hero_dash: { baseScale: HERO_SCALE },
  hero_dash_u: { baseScale: HERO_SCALE },
  hero_atk1: { baseScale: HERO_SCALE },
  hero_atk2: { baseScale: HERO_SCALE },
  hero_atk3: { baseScale: HERO_SCALE },
  hero_cast: { baseScale: HERO_SCALE },
  hero_hurt: { baseScale: HERO_SCALE },

  // Town NPCs (108-118px native -> 82-90px world, naturally matching/slightly taller than 81px Hero!)
  npc_mentor: { baseScale: WORLD_SCALE },
  npc_blacksmith: { baseScale: WORLD_SCALE },
  npc_merchant: { baseScale: WORLD_SCALE },
  npc_armorer: { baseScale: WORLD_SCALE },

  // Companion Pets (52-66px native -> 38-49px world AND razor-sharp 1:1 62px on TitleScreen!)
  pet_cat: { baseScale: PET_SCALE },
  pet_owl: { baseScale: PET_SCALE },
  pet_plane: { baseScale: PET_SCALE },

  // 9 Dungeon Monsters (66-96px native 1:1)
  origami: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  ink_slime: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  type_golem: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  flask_imp: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  coil_sentinel: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  condenser: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  ball_turret: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  dumbbell_golem: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  hourglass_wraith: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },

  // 4 Monumental Chapter Bosses (180-196px native 1:1 -> >2x Hero scale!)
  boss_grimoire: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  boss_reactor: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  boss_coach: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },
  boss_clock: { baseScale: WORLD_SCALE, scaleNorm: 1.0 },

  // 4 Iconic Arcane Weapons (58-76px native 1:1)
  wpn_pen_blade: { baseScale: WORLD_SCALE },
  wpn_cube_gun: { baseScale: WORLD_SCALE },
  wpn_alch_cannon: { baseScale: WORLD_SCALE },
  wpn_star_staff: { baseScale: WORLD_SCALE },

  // World Props & 3 Iconic Portals (native 1:1)
  crate: { baseScale: WORLD_SCALE },
  chest: { baseScale: WORLD_SCALE },
  shrine: { baseScale: WORLD_SCALE },
  lamp: { baseScale: WORLD_SCALE },
  portal_dungeon: { baseScale: WORLD_SCALE },
  portal_blackhole: { baseScale: WORLD_SCALE },
  portal_tower: { baseScale: WORLD_SCALE },
  prop_bookshelf: { baseScale: WORLD_SCALE },
  prop_forge_hearth: { baseScale: WORLD_SCALE },
  prop_stall: { baseScale: WORLD_SCALE },
  prop_weapon_rack: { baseScale: WORLD_SCALE },
  prop_banner: { baseScale: WORLD_SCALE },
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

function sliceCanvas(img: HTMLImageElement, rect: AtlasFrameRect, flashWhite: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = rect.w;
  c.height = rect.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  if (flashWhite) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

function createSteppedPixelGlowTexture(size = 64): Texture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;
  const bands = [
    { r: 0.16, a: 1.0 },
    { r: 0.32, a: 0.68 },
    { r: 0.5, a: 0.42 },
    { r: 0.68, a: 0.22 },
    { r: 0.85, a: 0.1 },
    { r: 0.96, a: 0.04 },
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distNorm = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half;
      let alpha = 0;
      for (const b of bands) {
        if (distNorm <= b.r) {
          alpha = b.a;
          if (distNorm > b.r - 0.06 && (x + y) % 2 === 0) alpha *= 0.62;
          break;
        }
      }
      const idx = (y * size + x) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'nearest';
  return tex;
}

function canvasToTexture(c: HTMLCanvasElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

/**
 * V6 Multi-Atlas HD-Pixel Asset Registry:
 * - `ui_atlas`: 50 crisp 48x48 pixel icons for parchment/brass React HUD & modals.
 * - `v6_hero_atlas`: 20-frame Midnight-Navy Starlight Spellsword (4 Idle + 8 Run + 8 Smear Combat/Dash/Cast).
 * - `v6_world_atlas`: 37 crisp 1:1 HD-pixel sprites (4 NPCs, 3 Pets, 9 Monsters, 4 Giant Bosses, 3 Portals, 8 Props, 4 Weapons).
 * - `v6_tileset_atlas`: 16 seamless 40x40 (exact TILE_SIZE) 4-Biome + Academy Plaza pixel tiles.
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  private readonly iconDataUrls = new Map<string, string>();
  private readonly loadedAtlases = new Set<string>();
  readonly glowTexture: Texture;
  tilesetImage: HTMLImageElement | null = null;
  tileFrames: Record<string, AtlasFrameRect> = {};

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.glowTexture = createSteppedPixelGlowTexture(64);
  }

  async loadAll(): Promise<void> {
    await this.ingestAtlas('ui', uiAtlasUrl, uiAtlasMeta as AtlasJson);
    await this.ensureActAtlas('academy');
  }

  async ensureActAtlas(actId: ActId): Promise<void> {
    const atlasKey = actId === 'academy' ? 'v6_act1' : 'v6_act1';
    if (this.loadedAtlases.has(atlasKey)) return;
    this.loadedAtlases.add(atlasKey);

    const [heroImg, heroMeta, worldImg, worldMeta, tilesImg, tilesMeta] = await Promise.all([
      import('../assets/v6_hero_atlas.png'),
      import('../assets/v6_hero_atlas.json'),
      import('../assets/v6_world_atlas.png'),
      import('../assets/v6_world_atlas.json'),
      import('../assets/v6_tileset_atlas.png'),
      import('../assets/v6_tileset_atlas.json'),
    ]);

    await Promise.all([
      this.ingestAtlas('v6_hero', heroImg.default, heroMeta.default as AtlasJson),
      this.ingestAtlas('v6_world', worldImg.default, worldMeta.default as AtlasJson),
      loadImage(tilesImg.default).then((img) => {
        this.tilesetImage = img;
        this.tileFrames = (tilesMeta.default as AtlasJson).frames;
      }),
    ]);

    // Clean semantic aliases so every legacy lookup resolves to crisp V6 art
    const alias = (target: string, source: string): void => {
      const s = this.sprites.get(source);
      if (s && !this.sprites.has(target)) this.sprites.set(target, s);
    };
    alias('prop_weapon_rack', 'prop_stall');
    alias('hero_guard', 'hero_idle');
    alias('hero_run_sword', 'hero_run');
    alias('hero_dash_u', 'hero_dash');
    alias('hero_hurt', 'hero_idle');
  }

  private async ingestAtlas(atlasName: string, url: string, meta: AtlasJson): Promise<void> {
    if (this.loadedAtlases.has(atlasName)) return;
    this.loadedAtlases.add(atlasName);
    const img = await loadImage(url);

    const baseGroups = new Map<string, Array<{ idx: number; rect: AtlasFrameRect }>>();

    for (const [frameName, rect] of Object.entries(meta.frames)) {
      if (frameName.startsWith('icon_')) {
        const c = sliceCanvas(img, rect, false);
        this.iconDataUrls.set(frameName, c.toDataURL());
        continue;
      }

      const numMatch = frameName.match(/^(.+)_(\d+)$/);
      if (numMatch) {
        const [, key, idxStr] = numMatch;
        const idx = Number(idxStr);
        if (!baseGroups.has(key)) baseGroups.set(key, []);
        baseGroups.get(key)!.push({ idx, rect });
        if (idx === 0) {
          const c = sliceCanvas(img, rect, false);
          this.iconDataUrls.set(key, c.toDataURL());
        }
      }
    }

    for (const [key, list] of baseGroups.entries()) {
      list.sort((a, b) => a.idx - b.idx);
      const canvases = list.map((item) => sliceCanvas(img, item.rect, false));
      const flashCanvases = list.map((item) => sliceCanvas(img, item.rect, true));
      const frames = canvases.map((c) => canvasToTexture(c));
      const flashFrames = flashCanvases.map((c) => canvasToTexture(c));
      const frameAnchors = list.map((item) => ({
        ax: item.rect.ax ?? 0.5,
        ay: item.rect.ay ?? 0.85,
      }));
      const spec = SPRITE_META[key] ?? { baseScale: WORLD_SCALE };

      this.sprites.set(key, {
        frames,
        flashFrames,
        canvases,
        frameAnchors,
        width: canvases[0].width,
        height: canvases[0].height,
        baseScale: spec.baseScale,
        scaleNorm: spec.scaleNorm ?? 1,
        anchorX: frameAnchors[0].ax,
        anchorY: frameAnchors[0].ay,
        isPainted: false,
        clips: { idle: frames },
      });
    }
  }

  has(key: string): boolean {
    return this.sprites.has(key);
  }

  get(key: string): CompiledSpriteTextures {
    return this.sprites.get(key) ?? this.sprites.get('student')!;
  }

  getIconUrl(key: string): string {
    return this.iconDataUrls.get(key) ?? this.iconDataUrls.get('student') ?? '';
  }
}
