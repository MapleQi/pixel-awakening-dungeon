import { Texture, TextureSource } from 'pixi.js';
import atlasUrl from '../assets/academy_atlas.png';
import atlasMeta from '../assets/academy_atlas.json';

export interface CompiledSpriteTextures {
  frames: Texture[];
  flashFrames: Texture[];
  canvases: HTMLCanvasElement[];
  width: number;
  height: number;
  baseScale: number;
}

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ATLAS_FRAMES = (atlasMeta as { width: number; height: number; frames: Record<string, AtlasFrameRect> }).frames;

const SPRITE_GROUPS: Record<string, { files: string[]; baseScale: number }> = {
  student: { files: ['student_0', 'student_1'], baseScale: 1.65 },
  npc_mentor: { files: ['npc_mentor_0', 'npc_mentor_1'], baseScale: 1.72 },
  npc_blacksmith: { files: ['npc_blacksmith_0', 'npc_blacksmith_1'], baseScale: 1.72 },
  npc_merchant: { files: ['npc_merchant_0', 'npc_merchant_1'], baseScale: 1.72 },
  pet_cat: { files: ['pet_cat_0', 'pet_cat_1'], baseScale: 1.38 },
  pet_owl: { files: ['pet_owl_0', 'pet_owl_1'], baseScale: 1.38 },
  pet_plane: { files: ['pet_plane_0', 'pet_plane_1'], baseScale: 1.38 },
  origami: { files: ['origami_0', 'origami_1'], baseScale: 1.55 },
  ink_slime: { files: ['ink_slime_0', 'ink_slime_1'], baseScale: 1.55 },
  type_golem: { files: ['type_golem_0', 'type_golem_1'], baseScale: 1.65 },
  flask_imp: { files: ['flask_imp_0', 'flask_imp_1'], baseScale: 1.55 },
  coil_sentinel: { files: ['coil_sentinel_0', 'coil_sentinel_1'], baseScale: 1.65 },
  condenser: { files: ['condenser_0', 'condenser_1'], baseScale: 1.68 },
  ball_turret: { files: ['ball_turret_0', 'ball_turret_1'], baseScale: 1.65 },
  dumbbell_golem: { files: ['dumbbell_golem_0', 'dumbbell_golem_1'], baseScale: 1.78 },
  hourglass_wraith: { files: ['hourglass_wraith_0', 'hourglass_wraith_1'], baseScale: 1.72 },
  boss_grimoire: { files: ['boss_grimoire_0', 'boss_grimoire_1'], baseScale: 1.85 },
  boss_reactor: { files: ['boss_reactor_0', 'boss_reactor_1'], baseScale: 1.92 },
  boss_coach: { files: ['boss_coach_0', 'boss_coach_1'], baseScale: 1.96 },
  boss_clock: { files: ['boss_clock_0', 'boss_clock_1'], baseScale: 2.08 },
  wpn_pen_blade: { files: ['wpn_pen_blade_0'], baseScale: 1.45 },
  wpn_cube_gun: { files: ['wpn_cube_gun_0', 'wpn_cube_gun_1'], baseScale: 1.45 },
  wpn_alch_cannon: { files: ['wpn_alch_cannon_0'], baseScale: 1.5 },
  wpn_star_staff: { files: ['wpn_star_staff_0'], baseScale: 1.5 },
  crate: { files: ['crate_0'], baseScale: 1.55 },
  chest: { files: ['chest_0', 'chest_1'], baseScale: 1.65 },
  shrine: { files: ['shrine_0', 'shrine_1'], baseScale: 1.75 },
  lamp: { files: ['lamp_0', 'lamp_1', 'lamp_2'], baseScale: 1.55 },
  portal_dungeon: { files: ['portal_dungeon_0', 'portal_dungeon_1'], baseScale: 2.15 },
  portal_tower: { files: ['portal_tower_0'], baseScale: 2.15 },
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
    ctx.fillStyle = '#ffffff';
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
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'linear';
  return tex;
}

/**
 * Versioned Single-Atlas Asset Registry:
 * Loads ONE Vite content-hashed Sprite Atlas (zero cache staleness on GitHub Pages!)
 * and provides crisp PixiJS textures + cached UI icon data URLs.
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  private readonly iconDataUrls = new Map<string, string>();
  readonly glowTexture: Texture;
  private atlasImg: HTMLImageElement | null = null;

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.glowTexture = createSoftGlowTexture(128);
  }

  async loadAll(): Promise<void> {
    this.atlasImg = await loadImage(atlasUrl);

    for (const [key, entry] of Object.entries(SPRITE_GROUPS)) {
      const canvases: HTMLCanvasElement[] = [];
      const flashCanvases: HTMLCanvasElement[] = [];
      for (const frameName of entry.files) {
        const rect = ATLAS_FRAMES[frameName];
        if (!rect) continue;
        canvases.push(sliceCanvas(this.atlasImg, rect, false));
        flashCanvases.push(sliceCanvas(this.atlasImg, rect, true));
      }
      if (canvases.length === 0) continue;
      this.sprites.set(key, {
        frames: canvases.map((c) => {
          const t = Texture.from(c);
          t.source.scaleMode = 'nearest';
          return t;
        }),
        flashFrames: flashCanvases.map((c) => {
          const t = Texture.from(c);
          t.source.scaleMode = 'nearest';
          return t;
        }),
        canvases,
        width: canvases[0].width,
        height: canvases[0].height,
        baseScale: entry.baseScale,
      });
    }

    // Pre-cache UI icon data URLs (both 24x24 icons and 32x32 portraits)
    for (const [frameName, rect] of Object.entries(ATLAS_FRAMES)) {
      if (frameName.startsWith('icon_') || frameName.endsWith('_0')) {
        const key = frameName.endsWith('_0') ? frameName.slice(0, -2) : frameName;
        const c = sliceCanvas(this.atlasImg, rect, false);
        this.iconDataUrls.set(key, c.toDataURL());
      }
    }
  }

  get(key: string): CompiledSpriteTextures {
    return this.sprites.get(key) ?? this.sprites.get('student')!;
  }

  getIconUrl(key: string): string {
    return this.iconDataUrls.get(key) ?? this.iconDataUrls.get('student') ?? '';
  }
}
