import { Container, Sprite, Texture } from 'pixi.js';
import { BiomeId } from '../sim/core/types';
import { BiomeThemeDef, TownSceneDef } from '../sim/rpg/types';
import { TILE_SIZE, TileGrid, TileType } from '../sim/world/tileGrid';
import { AtlasFrameRect } from './assetRegistry';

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

interface BiomeTileSetKeys {
  floorA: string;
  floorB: string;
  wall: string;
  window: string;
  pillar: string;
  center?: string;
}

const BIOME_TILES: Record<BiomeId, BiomeTileSetKeys> = {
  library_cellar: {
    floorA: 'tile_ch1_mossy',
    floorB: 'tile_ch1_pages',
    wall: 'tile_ch1_wall',
    window: 'tile_ch1_window',
    pillar: 'tile_ch3_pillar',
  },
  alchemy_lab: {
    floorA: 'tile_ch2_slate',
    floorB: 'tile_ch2_grate',
    wall: 'tile_ch1_wall',
    window: 'tile_ch3_pillar',
    pillar: 'tile_ch3_pillar',
  },
  arcane_gym: {
    floorA: 'tile_ch3_wood',
    floorB: 'tile_ch3_wood',
    wall: 'tile_ch3_pillar',
    window: 'tile_ch1_wall',
    pillar: 'tile_ch3_pillar',
  },
  star_clocktower: {
    floorA: 'tile_ch4_starstone',
    floorB: 'tile_ch4_gears',
    wall: 'tile_ch4_wall',
    window: 'tile_ch4_wall',
    pillar: 'tile_ch3_pillar',
    center: 'tile_ch4_compass',
  },
};

function stampTile(
  ctx: CanvasRenderingContext2D,
  tilesetImg: HTMLImageElement | null,
  tileFrames: Record<string, AtlasFrameRect>,
  key: string,
  px: number,
  py: number,
  fallbackColor: string
): void {
  const rect = tileFrames[key];
  if (tilesetImg && rect) {
    ctx.drawImage(tilesetImg, rect.x, rect.y, rect.w, rect.h, px, py, TILE_SIZE, TILE_SIZE);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
  }
}

function paintTownDecor(
  ctx: CanvasRenderingContext2D,
  townDef: TownSceneDef,
  tilesetImg: HTMLImageElement | null,
  tileFrames: Record<string, AtlasFrameRect>
): void {
  // Subtle warm nocturnal glaze over sandstone so glowing NPCs, lamps, and portals pop!
  ctx.fillStyle = 'rgba(20, 14, 30, 0.24)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  for (const cp of townDef.carpets) {
    const x = Math.round(cp.tileX * TILE_SIZE + (cp.pxOffsetX ?? 0));
    const y = Math.round(cp.tileY * TILE_SIZE + (cp.pxOffsetY ?? 0));
    const w = Math.round(cp.tileW * TILE_SIZE + (cp.pxTrimW ?? 0));
    const h = Math.round(cp.tileH * TILE_SIZE + (cp.pxTrimH ?? 0));

    // Drop shadow & rich woven carpet body
    ctx.fillStyle = 'rgba(16, 10, 22, 0.65)';
    ctx.fillRect(x + 2, y + 2, w, h);
    ctx.fillStyle = cp.mainColor;
    ctx.fillRect(x, y, w, h);

    // Subtle fabric texture dithering + double antique-gold embroidered borders
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let ry = y + 6; ry < y + h - 6; ry += 6) {
      ctx.fillRect(x + 6, ry, w - 12, 2);
    }
    ctx.strokeStyle = cp.trimColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.strokeStyle = 'rgba(255, 242, 194, 0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  }

  if (townDef.centerAstrolabeTile) {
    const cx = Math.round(townDef.centerAstrolabeTile.x * TILE_SIZE);
    const cy = Math.round(townDef.centerAstrolabeTile.y * TILE_SIZE);
    const astroRect = tileFrames.tile_plaza_astrolabe;

    // Ornate circular inlaid midnight-navy & gilded brass plaza centerpiece
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fillStyle = '#1d1424';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#c89131';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.clip();
    if (tilesetImg && astroRect) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tilesetImg, astroRect.x, astroRect.y, astroRect.w, astroRect.h, cx - 88, cy - 88, 176, 176);
    } else {
      ctx.fillStyle = '#202b47';
      ctx.fillRect(cx - 88, cy - 88, 176, 176);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f6dc8d';
    ctx.stroke();
  }
}

function paintSpireArenaDecor(
  ctx: CanvasRenderingContext2D,
  cxWorld: number,
  cyWorld: number,
  theme: BiomeThemeDef,
  tilesetImg: HTMLImageElement | null,
  tileFrames: Record<string, AtlasFrameRect>
): void {
  const cx = Math.round(cxWorld);
  const cy = Math.round(cyWorld);
  const centerKey = theme.id === 'star_clocktower' ? 'tile_ch4_compass' : 'tile_plaza_astrolabe';
  const rect = tileFrames[centerKey];

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 12, 26, 0.55)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#c89131';
  ctx.stroke();

  if (tilesetImg && rect) {
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.72;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tilesetImg, rect.x, rect.y, rect.w, rect.h, cx - 118, cy - 118, 236, 236);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgbCss(theme.accentGlow, 1.0, 0.72);
  ctx.stroke();
}

/**
 * V6 1:1 Native 40x40 HD-Pixel Tilemap Baker:
 * Stamps authentic 40x40 pixel masonry, sandstone plaza flagstones, crimson carpets,
 * glowing gothic stained-glass windows, emerald alchemy grates, herringbone gym wood,
 * and Ch.4 starry clockwork tiles directly from `v6_tileset_atlas.png` (ZERO 20px upscaling blur!).
 */
export function bakeSceneTilemap(
  floorLayer: Container,
  grid: TileGrid,
  theme: BiomeThemeDef,
  townDef: TownSceneDef | null,
  spireCenter: { x: number; y: number } | null = null,
  tilesetImg: HTMLImageElement | null = null,
  tileFrames: Record<string, AtlasFrameRect> = {}
): Texture[] {
  const textures: Texture[] = [];
  const isTown = townDef !== null;
  const windowCols = townDef ? new Set(townDef.stainedGlassWindowCols) : null;
  const biomeSet = BIOME_TILES[theme.id] ?? BIOME_TILES.library_cellar;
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
            if (isTown) {
              const isBorder =
                tx === 2 || tx === grid.cols - 3 || ty === 2 || ty === grid.rows - 3;
              stampTile(
                ctx,
                tilesetImg,
                tileFrames,
                isBorder ? 'tile_plaza_marble' : 'tile_plaza_sandstone',
                px,
                py,
                rgbCss(theme.floorBase)
              );
            } else {
              const useAlt =
                theme.id === 'star_clocktower'
                  ? (tx + ty) % 5 === 0
                  : h1 < 0.14;
              stampTile(
                ctx,
                tilesetImg,
                tileFrames,
                useAlt ? biomeSet.floorB : biomeSet.floorA,
                px,
                py,
                rgbCss(theme.floorBase)
              );
            }

            // Crisp stepped ambient occlusion cast downward/right from north/west walls
            const above = grid.get(tx, ty - 1);
            if (above === TileType.WALL || above === TileType.PILLAR) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.48)';
              ctx.fillRect(px, py, TILE_SIZE, 6);
              ctx.fillStyle = 'rgba(14, 10, 24, 0.24)';
              ctx.fillRect(px, py + 6, TILE_SIZE, 6);
            }
            const left = grid.get(tx - 1, ty);
            if (left === TileType.WALL || left === TileType.PILLAR) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.30)';
              ctx.fillRect(px, py, 5, TILE_SIZE);
            }
          } else if (tile === TileType.WALL) {
            const below = grid.get(tx, ty + 1);
            if (below === TileType.FLOOR || below === TileType.GATE) {
              const isWin =
                (windowCols && ty === 1 && windowCols.has(tx)) ||
                (!windowCols && tx % 4 === 2 && ty <= 2);
              stampTile(
                ctx,
                tilesetImg,
                tileFrames,
                isWin ? biomeSet.window : biomeSet.wall,
                px,
                py,
                rgbCss(theme.wallFront)
              );
            } else {
              // Upper solid stone wall cap
              ctx.fillStyle = '#181224';
              ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              ctx.fillStyle = 'rgba(217, 164, 65, 0.14)';
              ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
              ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
              ctx.fillRect(px + 2, py + TILE_SIZE - 4, TILE_SIZE - 4, 2);
            }
          } else if (tile === TileType.PILLAR) {
            stampTile(
              ctx,
              tilesetImg,
              tileFrames,
              biomeSet.pillar,
              px,
              py,
              rgbCss(theme.pillarColor)
            );
          }
        }
      }

      if (townDef && tx0 === 0 && ty0 === 0) {
        paintTownDecor(ctx, townDef, tilesetImg, tileFrames);
      } else if (spireCenter && tx0 === 0 && ty0 === 0) {
        paintSpireArenaDecor(ctx, spireCenter.x, spireCenter.y, theme, tilesetImg, tileFrames);
      }

      const tex = Texture.from(c);
      tex.source.scaleMode = 'nearest';
      textures.push(tex);
      const sp = new Sprite(tex);
      sp.position.set(tx0 * TILE_SIZE, ty0 * TILE_SIZE);
      floorLayer.addChild(sp);
    }
  }

  return textures;
}
