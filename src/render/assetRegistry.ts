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
  /** Multiplier applied to simulation enemy `scale` values so 48px/96px HD sprites keep exact world proportions. */
  scaleNorm: number;
  /** Named animation state clips (idle / walk / attack) with graceful fallback to frames. */
  clips?: Partial<Record<'idle' | 'walk' | 'attack', Texture[]>>;
}

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ATLAS_FRAMES = (atlasMeta as { width: number; height: number; frames: Record<string, AtlasFrameRect> }).frames;

const SPRITE_GROUPS: Record<string, { files: string[]; baseScale: number; scaleNorm?: number }> = {
  // 48x48 Hero & Town NPCs
  student: { files: ['student_0', 'student_1'], baseScale: 1.18 },
  npc_mentor: { files: ['npc_mentor_0', 'npc_mentor_1'], baseScale: 1.24 },
  npc_blacksmith: { files: ['npc_blacksmith_0', 'npc_blacksmith_1'], baseScale: 1.24 },
  npc_merchant: { files: ['npc_merchant_0', 'npc_merchant_1'], baseScale: 1.24 },
  // 32x32 Pets
  pet_cat: { files: ['pet_cat_0', 'pet_cat_1'], baseScale: 1.1 },
  pet_owl: { files: ['pet_owl_0', 'pet_owl_1'], baseScale: 1.1 },
  pet_plane: { files: ['pet_plane_0', 'pet_plane_1'], baseScale: 1.1 },
  // 48x48 Monsters (scaleNorm 0.68 keeps exact gameplay hitbox proportions with 2.25x finer pixels!)
  origami: { files: ['origami_0', 'origami_1'], baseScale: 1.08, scaleNorm: 0.68 },
  ink_slime: { files: ['ink_slime_0', 'ink_slime_1'], baseScale: 1.08, scaleNorm: 0.68 },
  type_golem: { files: ['type_golem_0', 'type_golem_1'], baseScale: 1.14, scaleNorm: 0.68 },
  flask_imp: { files: ['flask_imp_0', 'flask_imp_1'], baseScale: 1.08, scaleNorm: 0.68 },
  coil_sentinel: { files: ['coil_sentinel_0', 'coil_sentinel_1'], baseScale: 1.14, scaleNorm: 0.68 },
  condenser: { files: ['condenser_0', 'condenser_1'], baseScale: 1.16, scaleNorm: 0.68 },
  ball_turret: { files: ['ball_turret_0', 'ball_turret_1'], baseScale: 1.14, scaleNorm: 0.68 },
  dumbbell_golem: { files: ['dumbbell_golem_0', 'dumbbell_golem_1'], baseScale: 1.22, scaleNorm: 0.68 },
  hourglass_wraith: { files: ['hourglass_wraith_0', 'hourglass_wraith_1'], baseScale: 1.18, scaleNorm: 0.68 },
  // 96x96 Sculpted Bosses
  boss_grimoire: { files: ['boss_grimoire_0', 'boss_grimoire_1'], baseScale: 1.28, scaleNorm: 0.68 },
  boss_reactor: { files: ['boss_reactor_0', 'boss_reactor_1'], baseScale: 1.32, scaleNorm: 0.68 },
  boss_coach: { files: ['boss_coach_0', 'boss_coach_1'], baseScale: 1.35, scaleNorm: 0.68 },
  boss_clock: { files: ['boss_clock_0', 'boss_clock_1'], baseScale: 1.42, scaleNorm: 0.68 },
  // 44x24 Ornate Weapons
  wpn_pen_blade: { files: ['wpn_pen_blade_0'], baseScale: 1.08 },
  wpn_cube_gun: { files: ['wpn_cube_gun_0', 'wpn_cube_gun_1'], baseScale: 1.08 },
  wpn_alch_cannon: { files: ['wpn_alch_cannon_0'], baseScale: 1.12 },
  wpn_star_staff: { files: ['wpn_star_staff_0'], baseScale: 1.12 },
  // 48x48 Interactive Props & Portals
  crate: { files: ['crate_0'], baseScale: 1.05 },
  chest: { files: ['chest_0', 'chest_1'], baseScale: 1.15 },
  shrine: { files: ['shrine_0', 'shrine_1'], baseScale: 1.22 },
  lamp: { files: ['lamp_0', 'lamp_1', 'lamp_2'], baseScale: 1.08 },
  portal_dungeon: { files: ['portal_dungeon_0', 'portal_dungeon_1'], baseScale: 1.52 },
  portal_tower: { files: ['portal_tower_0'], baseScale: 1.52 },
  // 48x48 / 24x40 Town Hall Architectural Set-Dressing Props
  prop_bookshelf: { files: ['prop_bookshelf_0'], baseScale: 1.18 },
  prop_forge_hearth: { files: ['prop_forge_hearth_0', 'prop_forge_hearth_1'], baseScale: 1.25 },
  prop_stall: { files: ['prop_stall_0'], baseScale: 1.25 },
  prop_banner: { files: ['prop_banner_0', 'prop_banner_1'], baseScale: 1.15 },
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

/**
 * Versioned Single-Atlas Asset Registry:
 * Loads ONE Vite content-hashed HD Sprite Atlas (zero cache staleness on GitHub Pages!)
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
        scaleNorm: entry.scaleNorm ?? 1,
      });
    }

    // Pre-cache UI icon data URLs (24x24 icons, 32x32 crest/pets, 48x48/96x96 portraits)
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
