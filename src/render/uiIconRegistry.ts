import uiAtlasUrl from '../assets/ui_atlas.png';
import uiAtlasMeta from '../assets/ui_atlas.json';

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface AtlasJson {
  frames: Record<string, AtlasFrameRect>;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function sliceCanvas(img: HTMLImageElement, rect: AtlasFrameRect): string {
  const c = document.createElement('canvas');
  c.width = rect.w;
  c.height = rect.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  return c.toDataURL();
}

function sliceSapphireBlueGem(img: HTMLImageElement, rect: AtlasFrameRect): string {
  const c = document.createElement('canvas');
  c.width = rect.w;
  c.height = rect.h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  const imgData = ctx.getImageData(0, 0, rect.w, rect.h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 16) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    // Preserve crisp dark pixel outlines & specular white highlights; shift warm crimson hues to sapphire blue!
    if (r > b + 18) {
      d[i] = Math.round(b * 0.72 + g * 0.25);
      d[i + 1] = Math.round(Math.min(255, g * 1.12 + r * 0.24));
      d[i + 2] = Math.round(Math.min(255, r * 1.04 + 12));
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL();
}

/**
 * Pure Canvas2D + 3D Snapshot Icon Registry (Zero PixiJS!).
 * - Slices all 50 crisp pixel UI icons from `src/assets/ui_atlas.png` for parchment/brass modals.
 * - Stores 128x128 transparent 3D Voxel isometric portraits rendered directly from our live Three.js models
 *   for `student`, `pet_*`, `npc_*`, `boss_*`, `portal_tower` (and dynamically updates `student` when MC skin changes!).
 */
export class UiIconRegistry {
  private readonly iconDataUrls = new Map<string, string>();
  private loaded = false;

  async loadUiIcons(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    const img = await loadImage(uiAtlasUrl);
    const meta = uiAtlasMeta as AtlasJson;
    for (const [frameName, rect] of Object.entries(meta.frames)) {
      this.iconDataUrls.set(frameName, sliceCanvas(img, rect));
    }
    if (meta.frames.icon_gem_red && !this.iconDataUrls.has('icon_gem_blue')) {
      this.iconDataUrls.set('icon_gem_blue', sliceSapphireBlueGem(img, meta.frames.icon_gem_red));
    }
  }

  setPortraitUrl(key: string, dataUrl: string): void {
    this.iconDataUrls.set(key, dataUrl);
  }

  has(key: string): boolean {
    return this.iconDataUrls.has(key);
  }

  getIconUrl(key: string): string {
    return (
      this.iconDataUrls.get(key) ??
      this.iconDataUrls.get('student') ??
      this.iconDataUrls.get('icon_ui_crest') ??
      ''
    );
  }
}
