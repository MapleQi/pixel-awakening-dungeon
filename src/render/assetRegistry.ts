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
  /** Multiplier applied to simulation enemy `scale` values so 48px/96px HD sprites keep exact world proportions. */
  scaleNorm: number;
  /** Named animation state clips (idle / walk / attack) with graceful fallback to `frames`. */
  clips?: Partial<Record<AnimClipName, Texture[]>>;
}

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface AtlasJson {
  atlas?: string;
  width: number;
  height: number;
  frames: Record<string, AtlasFrameRect>;
}

const SPRITE_META: Record<string, { baseScale: number; scaleNorm?: number }> = {
  student: { baseScale: 1.18 },
  npc_mentor: { baseScale: 1.24 },
  npc_blacksmith: { baseScale: 1.24 },
  npc_merchant: { baseScale: 1.24 },
  npc_armorer: { baseScale: 1.24 },
  pet_cat: { baseScale: 1.1 },
  pet_owl: { baseScale: 1.1 },
  pet_plane: { baseScale: 1.1 },
  origami: { baseScale: 1.08, scaleNorm: 0.68 },
  ink_slime: { baseScale: 1.08, scaleNorm: 0.68 },
  type_golem: { baseScale: 1.14, scaleNorm: 0.68 },
  flask_imp: { baseScale: 1.08, scaleNorm: 0.68 },
  coil_sentinel: { baseScale: 1.14, scaleNorm: 0.68 },
  condenser: { baseScale: 1.16, scaleNorm: 0.68 },
  ball_turret: { baseScale: 1.14, scaleNorm: 0.68 },
  dumbbell_golem: { baseScale: 1.22, scaleNorm: 0.68 },
  hourglass_wraith: { baseScale: 1.18, scaleNorm: 0.68 },
  boss_grimoire: { baseScale: 1.28, scaleNorm: 0.68 },
  boss_reactor: { baseScale: 1.32, scaleNorm: 0.68 },
  boss_coach: { baseScale: 1.35, scaleNorm: 0.68 },
  boss_clock: { baseScale: 1.42, scaleNorm: 0.68 },
  wpn_pen_blade: { baseScale: 1.08 },
  wpn_cube_gun: { baseScale: 1.08 },
  wpn_alch_cannon: { baseScale: 1.12 },
  wpn_star_staff: { baseScale: 1.12 },
  crate: { baseScale: 1.05 },
  chest: { baseScale: 1.15 },
  shrine: { baseScale: 1.22 },
  lamp: { baseScale: 1.08 },
  portal_dungeon: { baseScale: 1.52 },
  portal_blackhole: { baseScale: 1.48 },
  portal_tower: { baseScale: 1.52 },
  prop_bookshelf: { baseScale: 1.18 },
  prop_forge_hearth: { baseScale: 1.25 },
  prop_stall: { baseScale: 1.25 },
  prop_weapon_rack: { baseScale: 1.22 },
  prop_banner: { baseScale: 1.15 },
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

function createSoftGlowTexture(size = 128): Texture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.56)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'linear';
  return tex;
}

function canvasToNearestTexture(c: HTMLCanvasElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

/**
 * Multi-Atlas Versioned Asset Registry:
 * - Loads `ui_atlas` (shared UI/icon sprites) immediately and Act atlases (`act1_atlas`, future `act2_atlas`)
 *   via Vite dynamic imports so each Act is content-hashed and lazy-loadable on GitHub Pages.
 * - Automatically parses multi-frame sprites (`<key>_0..N`) and optional animation clips
 *   (`<key>_walk_0..N`, `<key>_attack_0..N`) including external drop-in PNG strips from `art_src/`.
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  private readonly iconDataUrls = new Map<string, string>();
  private readonly loadedAtlases = new Set<string>();
  readonly glowTexture: Texture;

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.glowTexture = createSoftGlowTexture(128);
  }

  async loadAll(): Promise<void> {
    await this.ingestAtlas('ui', uiAtlasUrl, uiAtlasMeta as AtlasJson);
    await this.ensureActAtlas('academy');
  }

  async ensureActAtlas(actId: ActId): Promise<void> {
    const atlasKey = actId === 'academy' ? 'act1' : 'act1';
    if (this.loadedAtlases.has(atlasKey)) return;
    const [imgMod, metaMod] = await Promise.all([
      import('../assets/act1_atlas.png'),
      import('../assets/act1_atlas.json'),
    ]);
    await this.ingestAtlas(atlasKey, imgMod.default, metaMod.default as AtlasJson);
  }

  private async ingestAtlas(atlasName: string, url: string, meta: AtlasJson): Promise<void> {
    if (this.loadedAtlases.has(atlasName)) return;
    this.loadedAtlases.add(atlasName);
    const img = await loadImage(url);

    // Group numbered frames: `<key>_<idx>` and named clips `<key>_(walk|attack)_<idx>`
    const baseGroups = new Map<string, Array<{ idx: number; rect: AtlasFrameRect }>>();
    const clipGroups = new Map<string, Map<AnimClipName, Array<{ idx: number; rect: AtlasFrameRect }>>>();

    for (const [frameName, rect] of Object.entries(meta.frames)) {
      if (frameName.startsWith('icon_')) {
        const c = sliceCanvas(img, rect, false);
        this.iconDataUrls.set(frameName, c.toDataURL());
        continue;
      }

      const clipMatch = frameName.match(/^(.+)_(idle|walk|attack)_(\d+)$/);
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
          const c = sliceCanvas(img, rect, false);
          this.iconDataUrls.set(key, c.toDataURL());
        }
      }
    }

    for (const [key, list] of baseGroups.entries()) {
      list.sort((a, b) => a.idx - b.idx);
      const canvases = list.map((item) => sliceCanvas(img, item.rect, false));
      const flashCanvases = list.map((item) => sliceCanvas(img, item.rect, true));
      const frames = canvases.map(canvasToNearestTexture);
      const flashFrames = flashCanvases.map(canvasToNearestTexture);
      const spec = SPRITE_META[key] ?? { baseScale: 1.15 };

      const clips: Partial<Record<AnimClipName, Texture[]>> = { idle: frames };
      const extraClips = clipGroups.get(key);
      if (extraClips) {
        for (const [clipName, cList] of extraClips.entries()) {
          cList.sort((a, b) => a.idx - b.idx);
          clips[clipName] = cList.map((item) => canvasToNearestTexture(sliceCanvas(img, item.rect, false)));
        }
      }

      this.sprites.set(key, {
        frames,
        flashFrames,
        canvases,
        width: canvases[0].width,
        height: canvases[0].height,
        baseScale: spec.baseScale,
        scaleNorm: spec.scaleNorm ?? 1,
        clips,
      });
    }
  }

  get(key: string): CompiledSpriteTextures {
    return this.sprites.get(key) ?? this.sprites.get('student')!;
  }

  getIconUrl(key: string): string {
    return this.iconDataUrls.get(key) ?? this.iconDataUrls.get('student') ?? '';
  }
}
