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
const SPRITE_META: Record<string, { baseScale: number; scaleNorm?: number }> = {
  // Cohesive Full-Body Hand-Painted Protagonist & Surgical 11-Part 2D Skeletal Rig (2-Bone Arms + 2-Bone Legs!)
  student: { baseScale: 0.52 },
  rig_hero_head: { baseScale: 1.0 },
  rig_hero_torso: { baseScale: 1.0 },
  rig_hero_upperarm_f: { baseScale: 1.0 },
  rig_hero_forearm_f: { baseScale: 1.0 },
  rig_hero_upperarm_b: { baseScale: 1.0 },
  rig_hero_forearm_b: { baseScale: 1.0 },
  rig_hero_thigh_f: { baseScale: 1.0 },
  rig_hero_boot_f: { baseScale: 1.0 },
  rig_hero_thigh_b: { baseScale: 1.0 },
  rig_hero_boot_b: { baseScale: 1.0 },
  rig_hero_cape: { baseScale: 1.0 },

  // Town NPCs (tall charismatic hand-painted 148px -> ~74px world height)
  npc_mentor: { baseScale: 0.52 },
  npc_blacksmith: { baseScale: 0.54 },
  npc_merchant: { baseScale: 0.5 },
  npc_armorer: { baseScale: 0.52 },

  // Pets (96px -> ~42px world height)
  pet_cat: { baseScale: 0.44 },
  pet_owl: { baseScale: 0.44 },
  pet_plane: { baseScale: 0.42 },

  // Monsters (124-146px -> scaled by enemy.scale * scaleNorm ~ 0.34 -> ~62-84px crisp painted presence!)
  origami: { baseScale: 0.48, scaleNorm: 0.34 },
  ink_slime: { baseScale: 0.48, scaleNorm: 0.33 },
  type_golem: { baseScale: 0.52, scaleNorm: 0.35 },
  flask_imp: { baseScale: 0.48, scaleNorm: 0.34 },
  coil_sentinel: { baseScale: 0.52, scaleNorm: 0.35 },
  condenser: { baseScale: 0.52, scaleNorm: 0.35 },
  ball_turret: { baseScale: 0.52, scaleNorm: 0.35 },
  dumbbell_golem: { baseScale: 0.56, scaleNorm: 0.37 },
  hourglass_wraith: { baseScale: 0.54, scaleNorm: 0.35 },

  // Sculpted High-Res Chapter Bosses (240-264px -> scaled by boss.scale * 0.36 ~ 0.70 -> ~175px epic Boss!)
  boss_grimoire: { baseScale: 0.68, scaleNorm: 0.36 },
  boss_reactor: { baseScale: 0.72, scaleNorm: 0.37 },
  boss_coach: { baseScale: 0.74, scaleNorm: 0.37 },
  boss_clock: { baseScale: 0.78, scaleNorm: 0.38 },

  // Hand-painted Held Weapons (132px -> ~56px crisp weapon!)
  wpn_pen_blade: { baseScale: 0.44 },
  wpn_cube_gun: { baseScale: 0.4 },
  wpn_alch_cannon: { baseScale: 0.44 },
  wpn_star_staff: { baseScale: 0.46 },

  // Hand-painted World Props & Portals
  crate: { baseScale: 0.48 },
  chest: { baseScale: 0.52 },
  shrine: { baseScale: 0.56 },
  lamp: { baseScale: 0.56 },
  portal_dungeon: { baseScale: 0.66 },
  portal_blackhole: { baseScale: 0.66 },
  portal_tower: { baseScale: 0.64 },
  prop_bookshelf: { baseScale: 0.62 },
  prop_forge_hearth: { baseScale: 0.66 },
  prop_stall: { baseScale: 0.64 },
  prop_weapon_rack: { baseScale: 0.64 },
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

function canvasToTexture(c: HTMLCanvasElement, painted: boolean): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = painted ? 'linear' : 'nearest';
  return t;
}

/**
 * Multi-Atlas Versioned Asset Registry (V5 Route A Hand-Painted 2D + Pixel UI Icons):
 * - `ui_atlas`: crisp nearest-neighbor pixel icons for parchment/brass React HUD & modals.
 * - `act1_atlas`: fallback base props (e.g. banners).
 * - `painted_entities_atlas` + `painted_bosses_atlas`: high-res hand-painted 2D sprites
 *   with smooth linear sampling, overriding base world entities seamlessly!
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  private readonly iconDataUrls = new Map<string, string>();
  private readonly loadedAtlases = new Set<string>();
  readonly glowTexture: Texture;

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'linear';
    this.glowTexture = createSoftGlowTexture(128);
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
      import('../assets/painted_entities_atlas.png'),
      import('../assets/painted_entities_atlas.json'),
      import('../assets/painted_bosses_atlas.png'),
      import('../assets/painted_bosses_atlas.json'),
    ]);

    // Load base fallback atlas first, then override with high-res hand-painted atlases!
    await this.ingestAtlas(atlasKey, act1Img.default, act1Meta.default as AtlasJson, false);
    await this.ingestAtlas('painted_entities', entImg.default, entMeta.default as AtlasJson, true);
    await this.ingestAtlas('painted_bosses', bossImg.default, bossMeta.default as AtlasJson, true);

    // Alias prop_weapon_rack cleanly to the hand-painted merchant weapon/potion rack!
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
