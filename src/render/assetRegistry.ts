import { Texture, TextureSource } from 'pixi.js';
import { PIXEL_SPRITES } from './pixelMatrices';

export interface CompiledSpriteTextures {
  frames: Texture[];
  flashFrames: Texture[];
  canvases: HTMLCanvasElement[];
  width: number;
  height: number;
  baseScale: number;
}

interface SpriteManifestEntry {
  files: string[];
  baseScale: number;
}

const PNG_MANIFEST: Record<string, SpriteManifestEntry> = {
  knight: { files: ['knight_0.png', 'knight_1.png'], baseScale: 1.65 },
  slime: { files: ['slime_0.png', 'slime_1.png'], baseScale: 1.55 },
  goblin: { files: ['goblin_0.png', 'goblin_1.png'], baseScale: 1.62 },
  skeleton: { files: ['skeleton_0.png', 'skeleton_1.png'], baseScale: 1.68 },
  imp: { files: ['imp_0.png', 'imp_1.png'], baseScale: 1.58 },
  mage: { files: ['mage_0.png', 'mage_1.png'], baseScale: 1.68 },
  minotaur: { files: ['minotaur_0.png', 'minotaur_1.png'], baseScale: 1.82 },
  boss_cannon: { files: ['boss_cannon_0.png', 'boss_cannon_1.png'], baseScale: 1.92 },
  boss_necro: { files: ['boss_necro_0.png', 'boss_necro_1.png'], baseScale: 1.98 },
  boss_dragon: { files: ['boss_dragon_0.png', 'boss_dragon_1.png'], baseScale: 2.15 },
  crate: { files: ['crate_0.png'], baseScale: 1.6 },
  chest: { files: ['chest_0.png', 'chest_1.png'], baseScale: 1.68 },
  shrine: { files: ['shrine_0.png', 'shrine_1.png'], baseScale: 1.88 },
  torch: { files: ['torch_0.png', 'torch_1.png', 'torch_2.png'], baseScale: 1.65 },
  weapon_pistol: { files: ['weapon_pistol_0.png'], baseScale: 1.45 },
  weapon_gatling: { files: ['weapon_gatling_0.png', 'weapon_gatling_1.png'], baseScale: 1.55 },
  weapon_staff: { files: ['weapon_staff_0.png'], baseScale: 1.55 },
  weapon_cannon: { files: ['weapon_cannon_0.png'], baseScale: 1.52 },
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

function imageToCanvas(img: HTMLImageElement, flashWhite: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  if (flashWhite) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

function renderMatrixToCanvas(rows: string[], palette: Record<string, string>, flashWhite: boolean): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = flashWhite ? '#ffffff' : col;
      ctx.fillRect(x, y, 1, 1);
    }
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
 * Semantic Asset Registry: loads crisp multi-shaded HD Pixel Art PNGs from /assets/sprites/
 * with automatic white-flash silhouettes, smooth GPU radial glow textures, and matrix fallback.
 */
export class AssetRegistry {
  private readonly sprites = new Map<string, CompiledSpriteTextures>();
  readonly glowTexture: Texture;

  constructor() {
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.glowTexture = createSoftGlowTexture(128);
    this.compileFallbackMatrices();
  }

  private compileFallbackMatrices(): void {
    for (const [key, spec] of Object.entries(PIXEL_SPRITES)) {
      const canvases = spec.frames.map((m) => renderMatrixToCanvas(m, spec.palette, false));
      const flashCanvases = spec.frames.map((m) => renderMatrixToCanvas(m, spec.palette, true));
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
        width: spec.frames[0][0].length,
        height: spec.frames[0].length,
        baseScale: 2.8,
      });
    }
  }

  async loadAll(): Promise<void> {
    const tasks = Object.entries(PNG_MANIFEST).map(async ([key, entry]) => {
      try {
        const imgs = await Promise.all(entry.files.map((f) => loadImage(`./assets/sprites/${f}`)));
        const canvases = imgs.map((im) => imageToCanvas(im, false));
        const flashCanvases = imgs.map((im) => imageToCanvas(im, true));
        const frames = canvases.map((c) => {
          const t = Texture.from(c);
          t.source.scaleMode = 'nearest';
          return t;
        });
        const flashFrames = flashCanvases.map((c) => {
          const t = Texture.from(c);
          t.source.scaleMode = 'nearest';
          return t;
        });
        this.sprites.set(key, {
          frames,
          flashFrames,
          canvases,
          width: canvases[0].width,
          height: canvases[0].height,
          baseScale: entry.baseScale,
        });
      } catch {
        // Silently keep built-in fallback matrix if an external PNG is missing
      }
    });
    await Promise.all(tasks);
  }

  get(key: string): CompiledSpriteTextures {
    return this.sprites.get(key) ?? this.sprites.get('slime')!;
  }

  drawIconToCanvas(canvas: HTMLCanvasElement, key: string): void {
    const set = this.get(key);
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min((canvas.width - 8) / set.width, (canvas.height - 8) / set.height);
    const dw = set.width * scale;
    const dh = set.height * scale;
    ctx.drawImage(set.canvases[0], (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  }
}
