import { Texture, TextureSource } from 'pixi.js';
import uiAtlasUrl from '../assets/ui_atlas.png';
import uiAtlasMeta from '../assets/ui_atlas.json';
import { ActId } from '../sim/rpg/types';

export type AnimClipName = 'idle' | 'walk' | 'attack';

export interface CompiledSpriteTextures {
  frames: Texture[];
  flashFrames: Texture[];
  canvases: HTMLCanvasElement[];
  width: number;
  height: number;
  baseScale: number;
  /** Multiplier applied to simulation enemy `scale` values so high-res painted sprites match exact world hitboxes. */
  scaleNorm: number;
  /** Optional normalized joint pivot anchors from atlas metadata (used by 60fps skeletal puppet rigs). */
  anchorX: number;
  anchorY: number;
  isPainted: boolean;
  /** Named animation state clips (idle / walk / attack) with graceful fallback to `frames`. */
  clips?: Partial<Record<AnimClipName, Texture[]>>;
}

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  ax?: number;
  ay?: number;
}

interface AtlasJson {
  atlas?: string;
  mode?: 'pixel' | 'painted';
  width: number;
  height: number;
  frames: Record<string, AtlasFrameRect>;
}

/**
 * World-space scale calibration:
 * - Legacy pixel sprites (48px) use ~1.1x scale.
 * - V5 High-Res Hand-Painted 2D sprites (128px entities, 256px Bosses) render at ~0.46-0.56 scale
 *   so they display with ultra-crisp 2x Retina painterly brushwork at exact gameplay hitbox proportions!
 */
const PIXEL_SCALE = 2.0;

const SPRITE_META: Record<string, { baseScale: number; scaleNorm?: number }> = {
  // Hand-Crafted 41-Frame 3-Head-Tall JRPG HD-Pixel Protagonist (exact 2x integer pixel scale!)
  student: { baseScale: PIXEL_SCALE },
  hero_idle: { baseScale: PIXEL_SCALE },
  hero_run: { baseScale: PIXEL_SCALE },
  hero_run_sword: { baseScale: PIXEL_SCALE },
  hero_guard: { baseScale: PIXEL_SCALE },
  hero_dash: { baseScale: PIXEL_SCALE },
  hero_dash_u: { baseScale: PIXEL_SCALE },
  hero_atk1: { baseScale: PIXEL_SCALE },
  hero_atk2: { baseScale: PIXEL_SCALE },
  hero_atk3: { baseScale: PIXEL_SCALE },
  hero_cast: { baseScale: PIXEL_SCALE },
  hero_hurt: { baseScale: PIXEL_SCALE },

  // 4-Frame HD-Pixel Town NPCs (41-43px native -> 82-86px at exact 2x!)
  npc_mentor: { baseScale: PIXEL_SCALE },
  npc_blacksmith: { baseScale: PIXEL_SCALE },
  npc_merchant: { baseScale: PIXEL_SCALE },
  npc_armorer: { baseScale: PIXEL_SCALE },

  // 4-Frame HD-Pixel Companion Pets (22-26px native -> 44-52px at exact 2x!)
  pet_cat: { baseScale: PIXEL_SCALE },
  pet_owl: { baseScale: PIXEL_SCALE },
  pet_plane: { baseScale: PIXEL_SCALE },

  // 4-Frame HD-Pixel Dungeon Monsters (32-42px native -> 64-84px at exact 2x!)
  origami: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  ink_slime: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  type_golem: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  flask_imp: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  coil_sentinel: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  condenser: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  ball_turret: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  dumbbell_golem: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  hourglass_wraith: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },

  // 4-Frame Epic Octopath-Tier HD-Pixel Chapter Bosses (82-92px native -> 164-184px at exact 2x!)
  boss_grimoire: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  boss_reactor: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  boss_coach: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },
  boss_clock: { baseScale: PIXEL_SCALE, scaleNorm: 1.0 },

  // Crisp HD-Pixel Held Weapons (28-34px native -> 56-68px at exact 2x!)
  wpn_pen_blade: { baseScale: PIXEL_SCALE },
  wpn_cube_gun: { baseScale: PIXEL_SCALE },
  wpn_alch_cannon: { baseScale: PIXEL_SCALE },
  wpn_star_staff: { baseScale: PIXEL_SCALE },

  // HD-Pixel World Props & Animated Portals (exact 2x integer pixel scale!)
  crate: { baseScale: PIXEL_SCALE },
  chest: { baseScale: PIXEL_SCALE },
  shrine: { baseScale: PIXEL_SCALE },
  lamp: { baseScale: PIXEL_SCALE },
  portal_dungeon: { baseScale: PIXEL_SCALE },
  portal_blackhole: { baseScale: PIXEL_SCALE },
  portal_tower: { baseScale: PIXEL_SCALE },
  prop_bookshelf: { baseScale: PIXEL_SCALE },
  prop_forge_hearth: { baseScale: PIXEL_SCALE },
  prop_stall: { baseScale: PIXEL_SCALE },
  prop_weapon_rack: { baseScale: PIXEL_SCALE },
  prop_banner: { baseScale: 1.0 },
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

function sliceCanvas(img: HTMLImageElement, rect: AtlasFrameRect, flashWhite: boolean, painted: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = rect.w;
  c.height = rect.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = painted;
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  if (flashWhite) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

/**
 * Stepped pixel-art warm lantern halo texture (64x64 quantized bands with checkerboard dither edge!)
 * Upscaled strictly nearest-neighbor so lighting integrates organically into our 2x HD-Pixel world!
 */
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
          // Delicate Bayer checkerboard dither at the outer 2px rim of each light band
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

function canvasToTexture(c: HTMLCanvasElement, painted: boolean): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = painted ? 'linear' : 'nearest';
  return t;
}

/**
 * Multi-Atlas Versioned Asset Registry (Unified 2x Integer HD-Pixel World + Pixel UI Icons):
 * - `ui_atlas`: crisp nearest-neighbor pixel icons for parchment/brass React HUD & modals.
 * - `act1_atlas`: fallback architectural banners.
 * - `hd_pixel_entities_atlas` + `hd_pixel_bosses_atlas`: 152 crisp nearest-neighbor HD-Pixel
 *   animated sprites (41-frame 3-head JRPG Hero, 4-frame NPCs, Pets, Monsters, Bosses & Portals)!
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  private readonly iconDataUrls = new Map<string, string>();
  private readonly loadedAtlases = new Set<string>();
  readonly glowTexture: Texture;

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.glowTexture = createSteppedPixelGlowTexture(64);
  }

  async loadAll(): Promise<void> {
    await this.ingestAtlas('ui', uiAtlasUrl, uiAtlasMeta as AtlasJson, false);
    await this.ensureActAtlas('academy');
  }

  async ensureActAtlas(actId: ActId): Promise<void> {
    const atlasKey = actId === 'academy' ? 'act1' : 'act1';
    if (this.loadedAtlases.has(atlasKey)) return;

    const [act1Img, act1Meta, entImg, entMeta, bossImg, bossMeta] = await Promise.all([
      import('../assets/act1_atlas.png'),
      import('../assets/act1_atlas.json'),
      import('../assets/hd_pixel_entities_atlas.png'),
      import('../assets/hd_pixel_entities_atlas.json'),
      import('../assets/hd_pixel_bosses_atlas.png'),
      import('../assets/hd_pixel_bosses_atlas.json'),
    ]);

    // Load fallback base banners first, then override with unified 2x HD-Pixel atlases!
    await this.ingestAtlas(atlasKey, act1Img.default, act1Meta.default as AtlasJson, false);
    await this.ingestAtlas('hd_pixel_entities', entImg.default, entMeta.default as AtlasJson, false);
    await this.ingestAtlas('hd_pixel_bosses', bossImg.default, bossMeta.default as AtlasJson, false);

    // Alias prop_weapon_rack cleanly to our HD-Pixel weapon/potion stall!
    const stall = this.sprites.get('prop_stall');
    if (stall) {
      this.sprites.set('prop_weapon_rack', stall);
    }
  }

  private async ingestAtlas(atlasName: string, url: string, meta: AtlasJson, isPainted: boolean): Promise<void> {
    if (this.loadedAtlases.has(atlasName)) return;
    this.loadedAtlases.add(atlasName);
    const img = await loadImage(url);

    const baseGroups = new Map<string, Array<{ idx: number; rect: AtlasFrameRect }>>();
    const clipGroups = new Map<string, Map<AnimClipName, Array<{ idx: number; rect: AtlasFrameRect }>>>();

    for (const [frameName, rect] of Object.entries(meta.frames)) {
      if (frameName.startsWith('icon_')) {
        const c = sliceCanvas(img, rect, false, false);
        this.iconDataUrls.set(frameName, c.toDataURL());
        continue;
      }

      // Keep dedicated hero_* animation clips (`hero_idle_0..3`, `hero_run_0..7`, `hero_atk1_0..3`...) as first-class baseGroups!
      const clipMatch = frameName.startsWith('hero_')
        ? null
        : frameName.match(/^(.+)_(idle|walk|attack)_(\d+)$/);
      if (clipMatch) {
        const [, key, clip, idxStr] = clipMatch;
        const clipName = clip as AnimClipName;
        if (!clipGroups.has(key)) clipGroups.set(key, new Map());
        const byClip = clipGroups.get(key)!;
        if (!byClip.has(clipName)) byClip.set(clipName, []);
        byClip.get(clipName)!.push({ idx: Number(idxStr), rect });
        continue;
      }

      const numMatch = frameName.match(/^(.+)_(\d+)$/);
      if (numMatch) {
        const [, key, idxStr] = numMatch;
        const idx = Number(idxStr);
        if (!baseGroups.has(key)) baseGroups.set(key, []);
        baseGroups.get(key)!.push({ idx, rect });
        if (idx === 0) {
          const c = sliceCanvas(img, rect, false, isPainted);
          this.iconDataUrls.set(key, c.toDataURL());
        }
      }
    }

    for (const [key, list] of baseGroups.entries()) {
      list.sort((a, b) => a.idx - b.idx);
      const canvases = list.map((item) => sliceCanvas(img, item.rect, false, isPainted));
      const flashCanvases = list.map((item) => sliceCanvas(img, item.rect, true, isPainted));
      const frames = canvases.map((c) => canvasToTexture(c, isPainted));
      const flashFrames = flashCanvases.map((c) => canvasToTexture(c, isPainted));
      const spec = SPRITE_META[key] ?? { baseScale: isPainted ? 0.52 : 1.15 };

      const clips: Partial<Record<AnimClipName, Texture[]>> = { idle: frames };
      const extraClips = clipGroups.get(key);
      if (extraClips) {
        for (const [clipName, cList] of extraClips.entries()) {
          cList.sort((a, b) => a.idx - b.idx);
          clips[clipName] = cList.map((item) =>
            canvasToTexture(sliceCanvas(img, item.rect, false, isPainted), isPainted)
          );
        }
      }

      const firstRect = list[0].rect;
      this.sprites.set(key, {
        frames,
        flashFrames,
        canvases,
        width: canvases[0].width,
        height: canvases[0].height,
        baseScale: spec.baseScale,
        scaleNorm: spec.scaleNorm ?? 1,
        anchorX: firstRect.ax ?? 0.5,
        anchorY: firstRect.ay ?? 0.5,
        isPainted,
        clips,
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
