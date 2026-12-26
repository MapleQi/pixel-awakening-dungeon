import { Container, Sprite, Texture } from 'pixi.js';
import { BiomeId } from '../sim/core/types';
import { BiomeThemeDef, TownSceneDef } from '../sim/rpg/types';
import { TILE_SIZE, TileGrid, TileType } from '../sim/world/tileGrid';

/** Native 1x pixel-art tile size (`20px` upscaled strictly by 2x -> exact `40px` TILE_SIZE! Zero mixels!) */
const PX_TILE = TILE_SIZE / 2; // 20 native pixels

type FloorTilePainter = (
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  px: number,
  py: number,
  h1: number,
  h2: number
) => void;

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

/** Crisp Bresenham-style pixel circle / ring drawer on the native 1x tile canvas (ZERO anti-aliased edges!) */
function fillPixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  const r2 = r * r;
  const ri = Math.ceil(r);
  for (let dy = -ri; dy <= ri; dy++) {
    for (let dx = -ri; dx <= ri; dx++) {
      if (dx * dx + dy * dy <= r2) {
        ctx.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
  }
}

function strokePixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  thickness: number,
  color: string
): void {
  ctx.fillStyle = color;
  const rOut2 = (r + thickness * 0.5) * (r + thickness * 0.5);
  const rIn2 = Math.max(0, r - thickness * 0.5) * Math.max(0, r - thickness * 0.5);
  const ri = Math.ceil(r + thickness);
  for (let dy = -ri; dy <= ri; dy++) {
    for (let dx = -ri; dx <= ri; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= rOut2 && d2 >= rIn2) {
        ctx.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string
): void {
  ctx.fillStyle = color;
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  while (true) {
    ctx.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

const BIOME_FLOOR_PAINTERS: Record<BiomeId, FloorTilePainter> = {
  library_cellar: (ctx, _tx, _ty, px, py, h1, h2) => {
    // Bevelled stone flagstone top highlight + espresso mortar seam
    ctx.fillStyle = 'rgba(255, 232, 185, 0.08)';
    ctx.fillRect(px + 1, py + 1, PX_TILE - 2, 1);
    ctx.fillRect(px + 1, py + 1, 1, PX_TILE - 2);
    ctx.fillStyle = 'rgba(20, 12, 22, 0.38)';
    ctx.fillRect(px, py + PX_TILE - 1, PX_TILE, 1);
    ctx.fillRect(px + PX_TILE - 1, py, 1, PX_TILE);
    // Mid flagstone mortar split + pixel chip speck
    ctx.fillStyle = 'rgba(20, 12, 22, 0.2)';
    ctx.fillRect(px + 1, py + 10, PX_TILE - 2, 1);
    if (h2 < 0.35) ctx.fillRect(px + 6 + Math.floor(h1 * 8), py + 2, 1, 8);
    // Occasional scattered pixel parchment scroll page on cellar floor!
    if (h1 < 0.065) {
      const ox = px + 4 + Math.floor(h2 * 7);
      const oy = py + 4 + Math.floor(h1 * 60);
      ctx.fillStyle = '#191224';
      ctx.fillRect(ox + 1, oy + 1, 5, 6);
      ctx.fillStyle = '#e8d4a6';
      ctx.fillRect(ox, oy, 5, 6);
      ctx.fillStyle = '#8c6942';
      ctx.fillRect(ox + 1, oy + 2, 3, 1);
      ctx.fillRect(ox + 1, oy + 4, 2, 1);
    }
  },
  alchemy_lab: (ctx, _tx, _ty, px, py, h1, h2) => {
    ctx.fillStyle = 'rgba(180, 240, 210, 0.07)';
    ctx.fillRect(px + 1, py + 1, PX_TILE - 2, 1);
    ctx.fillStyle = 'rgba(10, 18, 18, 0.4)';
    ctx.fillRect(px, py + PX_TILE - 1, PX_TILE, 1);
    ctx.fillRect(px + PX_TILE - 1, py, 1, PX_TILE);
    if (h1 < 0.08) {
      // Glowing pixel alchemy floor drain grate!
      ctx.fillStyle = '#14382a';
      ctx.fillRect(px + 4, py + 4, 12, 12);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(px + 6, py + 6, 8, 8);
      ctx.fillStyle = '#805a28';
      for (let g = 4; g <= 14; g += 3) {
        ctx.fillRect(px + g, py + 4, 1, 12);
        ctx.fillRect(px + 4, py + g, 12, 1);
      }
    } else if (h2 < 0.09) {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
      ctx.fillRect(px + 2, py + PX_TILE - 1, PX_TILE - 4, 1);
    }
  },
  arcane_gym: (ctx, tx, ty, px, py, h1, h2) => {
    ctx.fillStyle = 'rgba(255, 224, 165, 0.08)';
    for (let pyOff = 2; pyOff < PX_TILE; pyOff += 5) {
      ctx.fillRect(px + 1, py + pyOff, PX_TILE - 2, 1);
    }
    ctx.fillStyle = 'rgba(25, 14, 14, 0.3)';
    for (let pyOff = 4; pyOff < PX_TILE; pyOff += 5) {
      ctx.fillRect(px, py + pyOff, PX_TILE, 1);
    }
    const jointX = Math.floor(h1 * 12) + 3;
    ctx.fillRect(px + jointX, py, 1, 10);
    ctx.fillRect(px + ((jointX + 9) % 16) + 1, py + 10, 1, 10);
    if ((tx + ty) % 7 === 0 && h2 < 0.22) {
      ctx.fillStyle = 'rgba(241, 207, 122, 0.28)';
      ctx.fillRect(px + 2, py + 9, PX_TILE - 4, 2);
    }
  },
  star_clocktower: (ctx, _tx, _ty, px, py, h1) => {
    ctx.fillStyle = 'rgba(241, 207, 122, 0.08)';
    ctx.fillRect(px + 1, py + 1, PX_TILE - 2, 1);
    ctx.fillStyle = 'rgba(12, 8, 26, 0.42)';
    ctx.fillRect(px, py + PX_TILE - 1, PX_TILE, 1);
    ctx.fillRect(px + PX_TILE - 1, py, 1, PX_TILE);
    if (h1 < 0.12) {
      strokePixelCircle(ctx, px + 10, py + 10, 5, 1, 'rgba(241, 207, 122, 0.3)');
      ctx.fillStyle = 'rgba(241, 207, 122, 0.48)';
      ctx.fillRect(px + 9, py + 9, 2, 2);
    }
  },
};

function paintFloorTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  px: number,
  py: number,
  h1: number,
  h2: number,
  theme: BiomeThemeDef,
  isTown: boolean
): void {
  const checker = (tx + ty) % 2 === 0;
  ctx.fillStyle = rgbCss(checker ? theme.floorBase : theme.floorAlt, 0.94 + h1 * 0.12);
  ctx.fillRect(px, py, PX_TILE, PX_TILE);

  if (isTown) {
    // Hand-crafted Academy bevelled stone block with crisp pixel highlight & mortar seam
    ctx.fillStyle = 'rgba(255, 240, 200, 0.1)';
    ctx.fillRect(px + 1, py + 1, PX_TILE - 2, 1);
    ctx.fillRect(px + 1, py + 1, 1, PX_TILE - 2);
    ctx.fillStyle = 'rgba(25, 16, 22, 0.36)';
    ctx.fillRect(px, py + PX_TILE - 1, PX_TILE, 1);
    ctx.fillRect(px + PX_TILE - 1, py, 1, PX_TILE);
    if (h2 < 0.42) {
      ctx.fillStyle = 'rgba(25, 16, 22, 0.2)';
      ctx.fillRect(px + 9, py + 2, 1, PX_TILE - 4);
    }
    if (h1 < 0.16) {
      // Subtle inlaid brass floor mosaic dot
      ctx.fillStyle = 'rgba(241, 207, 122, 0.18)';
      ctx.fillRect(px + 4 + Math.floor(h2 * 10), py + 5, 2, 2);
    }
    return;
  }

  const painter = BIOME_FLOOR_PAINTERS[theme.id] ?? BIOME_FLOOR_PAINTERS.library_cellar;
  painter(ctx, tx, ty, px, py, h1, h2);
}

function paintWallTile(
  ctx: CanvasRenderingContext2D,
  grid: TileGrid,
  tx: number,
  ty: number,
  px: number,
  py: number,
  h1: number,
  theme: BiomeThemeDef,
  windowCols: Set<number> | null
): void {
  ctx.fillStyle = rgbCss(theme.wallTop);
  ctx.fillRect(px, py, PX_TILE, PX_TILE);

  const below = grid.get(tx, ty + 1);
  if (below === TileType.FLOOR || below === TileType.GATE) {
    ctx.fillStyle = rgbCss(theme.wallFront);
    ctx.fillRect(px, py + 5, PX_TILE, PX_TILE - 5);

    ctx.fillStyle = rgbCss(theme.wallHighlight);
    ctx.fillRect(px, py + 3, PX_TILE, 3);
    ctx.fillStyle = 'rgba(246, 220, 141, 0.3)';
    ctx.fillRect(px, py + 3, PX_TILE, 1);

    // Pixel brickwork mortar courses
    ctx.fillStyle = 'rgba(20, 12, 22, 0.38)';
    ctx.fillRect(px, py + 11, PX_TILE, 1);
    ctx.fillRect(px + (tx % 2 === 0 ? 9 : 5), py + 6, 1, 5);
    ctx.fillRect(px + (tx % 2 === 0 ? 4 : 13), py + 12, 1, 6);

    ctx.fillStyle = rgbCss(theme.wallTop, 1.35);
    ctx.fillRect(px, py + PX_TILE - 3, PX_TILE, 3);
    ctx.fillStyle = 'rgba(200, 150, 62, 0.42)';
    ctx.fillRect(px, py + PX_TILE - 3, PX_TILE, 1);

    if (windowCols && ty === 1 && windowCols.has(tx)) {
      // Crisp pixel stained-glass gothic window!
      ctx.fillStyle = '#191224';
      ctx.fillRect(px + 5, py + 6, 10, 12);
      ctx.fillStyle = '#c89131';
      ctx.fillRect(px + 6, py + 7, 8, 10);
      ctx.fillStyle = '#f6dc8d';
      ctx.fillRect(px + 7, py + 8, 6, 8);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(px + 8, py + 9, 4, 4);
      ctx.fillStyle = '#472c1c';
      ctx.fillRect(px + 9, py + 7, 1, 10);
      ctx.fillRect(px + 6, py + 11, 8, 1);
    } else if (!windowCols && h1 < 0.2) {
      ctx.fillStyle = 'rgba(18, 12, 22, 0.48)';
      ctx.fillRect(px + 6, py + 7, 8, 9);
      ctx.fillStyle = rgbCss(theme.accentGlow, 1, 0.52);
      ctx.fillRect(px + 8, py + 9, 4, 4);
    }
  } else {
    ctx.fillStyle = rgbCss(theme.wallHighlight, 0.42);
    ctx.fillRect(px + 1, py + 1, PX_TILE - 2, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(px + 1, py + PX_TILE - 2, PX_TILE - 2, 1);
  }
}

function paintPillarTile(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  theme: BiomeThemeDef,
  isTown: boolean
): void {
  ctx.fillStyle = rgbCss(theme.floorBase);
  ctx.fillRect(px, py, PX_TILE, PX_TILE);
  ctx.fillStyle = 'rgba(20, 12, 22, 0.46)';
  ctx.fillRect(px + 1, py + PX_TILE - 3, PX_TILE - 2, 3);
  ctx.fillStyle = rgbCss(theme.pillarColor);
  ctx.fillRect(px + 3, py + 2, PX_TILE - 6, PX_TILE - 4);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.16)';
  ctx.fillRect(px + 4, py + 3, 2, PX_TILE - 6);
  ctx.fillStyle = 'rgba(20, 12, 22, 0.34)';
  ctx.fillRect(px + PX_TILE - 5, py + 3, 2, PX_TILE - 6);
  ctx.fillStyle = rgbCss(theme.wallHighlight);
  ctx.fillRect(px + 2, py, PX_TILE - 4, 4);
  ctx.fillStyle = isTown ? '#c89131' : rgbCss(theme.accentGlow, 0.85);
  ctx.fillRect(px + 3, py + 4, PX_TILE - 6, 2);
  ctx.fillStyle = isTown ? '#f6dc8d' : rgbCss(theme.accentGlow, 1, 0.9);
  ctx.fillRect(px + 8, py + 8, 4, 4);
  ctx.fillStyle = '#fff8dc';
  ctx.fillRect(px + 9, py + 9, 2, 2);
}

function paintPixelStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, rLong: number, rShort: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2 - Math.PI / 2;
    const r0 = i % 2 === 0 ? rLong : rShort;
    const r1 = (i + 1) % 2 === 0 ? rLong : rShort;
    for (let s = 0; s <= rLong; s++) {
      const f = s / Math.max(1, rLong);
      drawPixelLine(
        ctx,
        cx + Math.cos(a0) * r0 * f,
        cy + Math.sin(a0) * r0 * f,
        cx + Math.cos(a1) * r1 * f,
        cy + Math.sin(a1) * r1 * f,
        color
      );
    }
  }
}

function paintTownDecorFromDef(ctx: CanvasRenderingContext2D, townDef: TownSceneDef): void {
  for (const cp of townDef.carpets) {
    const x = Math.round(cp.tileX * PX_TILE + (cp.pxOffsetX ?? 0) * 0.5);
    const y = Math.round(cp.tileY * PX_TILE + (cp.pxOffsetY ?? 0) * 0.5);
    const w = Math.round(cp.tileW * PX_TILE + (cp.pxTrimW ?? 0) * 0.5);
    const h = Math.round(cp.tileH * PX_TILE + (cp.pxTrimH ?? 0) * 0.5);
    ctx.fillStyle = '#191224';
    ctx.fillRect(x + 1, y + 1, w, h);
    ctx.fillStyle = cp.mainColor;
    ctx.fillRect(x, y, w, h);
    // Crisp 1px gold woven border + subtle inner pixel trim
    ctx.fillStyle = cp.trimColor;
    ctx.fillRect(x + 2, y + 2, w - 4, 1);
    ctx.fillRect(x + 2, y + h - 3, w - 4, 1);
    ctx.fillRect(x + 2, y + 2, 1, h - 4);
    ctx.fillRect(x + w - 3, y + 2, 1, h - 4);
    ctx.fillStyle = 'rgba(255, 244, 200, 0.32)';
    ctx.fillRect(x + 4, y + 4, w - 8, 1);
    ctx.fillRect(x + 4, y + h - 5, w - 8, 1);
  }

  if (townDef.centerAstrolabeTile) {
    const cx = Math.round(townDef.centerAstrolabeTile.x * PX_TILE);
    const cy = Math.round(townDef.centerAstrolabeTile.y * PX_TILE);

    // 100% Pixel-Art Academy Astrolabe Plaza Medallion (zero anti-aliased blur!)
    fillPixelCircle(ctx, cx, cy, 54, '#241a1d');
    fillPixelCircle(ctx, cx, cy, 49, '#202b47');
    strokePixelCircle(ctx, cx, cy, 49, 2, '#c89131');
    strokePixelCircle(ctx, cx, cy, 43, 1, '#f1cf7a');
    strokePixelCircle(ctx, cx, cy, 28, 1.5, '#c89131');

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = i % 2 === 0 ? '#d9a441' : 'rgba(200, 145, 49, 0.55)';
      drawPixelLine(ctx, cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, cx + Math.cos(a) * 47, cy + Math.sin(a) * 47, col);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sx = Math.round(cx + Math.cos(a) * 46);
      const sy = Math.round(cy + Math.sin(a) * 46);
      ctx.fillStyle = '#f6dc8d';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    }

    paintPixelStar(ctx, cx, cy, 15, 5, '#d9a441');
    fillPixelCircle(ctx, cx, cy, 3.5, '#fff2c2');
  }

  const portal = townDef.npcs.find((n) => n.id === 'portal_dungeon');
  if (portal) {
    strokePixelCircle(
      ctx,
      Math.round((portal.tileX + 0.5) * PX_TILE),
      Math.round((portal.tileY + 0.5) * PX_TILE),
      22,
      1.5,
      'rgba(121, 220, 242, 0.45)'
    );
  }
}

function paintSpireArenaDecor(
  ctx: CanvasRenderingContext2D,
  cxWorld: number,
  cyWorld: number,
  theme: BiomeThemeDef
): void {
  const cx = Math.round(cxWorld * 0.5);
  const cy = Math.round(cyWorld * 0.5);

  fillPixelCircle(ctx, cx, cy, 79, 'rgba(18, 11, 16, 0.48)');
  fillPixelCircle(ctx, cx, cy, 73, rgbCss(theme.floorAccent, 0.94));
  strokePixelCircle(ctx, cx, cy, 73, 2, '#c89131');
  strokePixelCircle(ctx, cx, cy, 66, 1, 'rgba(241, 207, 122, 0.62)');
  strokePixelCircle(ctx, cx, cy, 44, 1.5, rgbCss(theme.accentGlow, 0.85, 0.55));

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = i % 2 === 0 ? 'rgba(241, 207, 122, 0.62)' : 'rgba(200, 145, 49, 0.35)';
    drawPixelLine(ctx, cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, cx + Math.cos(a) * 72, cy + Math.sin(a) * 72, col);
  }

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#f6dc8d';
    ctx.fillRect(Math.round(cx + Math.cos(a) * 69) - 1, Math.round(cy + Math.sin(a) * 69) - 1, 2, 2);
  }

  paintPixelStar(ctx, cx, cy, 18, 7, '#c89131');
  fillPixelCircle(ctx, cx, cy, 4.5, rgbCss(theme.accentGlow, 1.0, 0.88));
}

/**
 * Strict 2x Integer HD-Pixel Tilemap Baker:
 * Bakes all Town Halls and 4 Biome Trial Spire Arenas at native 1x pixel-art resolution (20px/tile),
 * then scales strictly by 2.0 with `scaleMode = 'nearest'` so EVERY floor brick, carpet border,
 * stained-glass pane, and Astrolabe ring shares the EXACT same 2x pixel density as our sprites!
 */
export function bakeSceneTilemap(
  floorLayer: Container,
  grid: TileGrid,
  theme: BiomeThemeDef,
  townDef: TownSceneDef | null,
  spireCenter: { x: number; y: number } | null = null
): Texture[] {
  const textures: Texture[] = [];
  const isTown = townDef !== null;
  const windowCols = townDef ? new Set(townDef.stainedGlassWindowCols) : null;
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
      c.width = (tx1 - tx0) * PX_TILE;
      c.height = (ty1 - ty0) * PX_TILE;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;

      for (let ty = ty0; ty < ty1; ty++) {
        for (let tx = tx0; tx < tx1; tx++) {
          const tile = grid.get(tx, ty);
          if (tile === TileType.VOID) continue;
          const px = (tx - tx0) * PX_TILE;
          const py = (ty - ty0) * PX_TILE;
          const h1 = tileHash(tx, ty, 1);
          const h2 = tileHash(tx, ty, 2);

          if (tile === TileType.FLOOR || tile === TileType.GATE) {
            paintFloorTile(ctx, tx, ty, px, py, h1, h2, theme, isTown);
            const above = grid.get(tx, ty - 1);
            if (above === TileType.WALL || above === TileType.PILLAR) {
              // Stepped pixel ambient occlusion cast downward from north walls!
              ctx.fillStyle = 'rgba(18, 10, 18, 0.5)';
              ctx.fillRect(px, py, PX_TILE, 3);
              ctx.fillStyle = 'rgba(18, 10, 18, 0.28)';
              ctx.fillRect(px, py + 3, PX_TILE, 3);
              ctx.fillStyle = 'rgba(18, 10, 18, 0.12)';
              ctx.fillRect(px, py + 6, PX_TILE, 2);
            }
            if (grid.get(tx - 1, ty) === TileType.WALL || grid.get(tx - 1, ty) === TileType.PILLAR) {
              ctx.fillStyle = 'rgba(18, 10, 18, 0.34)';
              ctx.fillRect(px, py, 2, PX_TILE);
              ctx.fillStyle = 'rgba(18, 10, 18, 0.14)';
              ctx.fillRect(px + 2, py, 2, PX_TILE);
            }
          } else if (tile === TileType.WALL) {
            paintWallTile(ctx, grid, tx, ty, px, py, h1, theme, windowCols);
          } else if (tile === TileType.PILLAR) {
            paintPillarTile(ctx, px, py, theme, isTown);
          }
        }
      }

      if (townDef && tx0 === 0 && ty0 === 0) {
        paintTownDecorFromDef(ctx, townDef);
      } else if (spireCenter && tx0 === 0 && ty0 === 0) {
        paintSpireArenaDecor(ctx, spireCenter.x, spireCenter.y, theme);
      }

      const tex = Texture.from(c);
      tex.source.scaleMode = 'nearest';
      textures.push(tex);
      const sp = new Sprite(tex);
      sp.scale.set(2);
      sp.position.set(tx0 * TILE_SIZE, ty0 * TILE_SIZE);
      floorLayer.addChild(sp);
    }
  }

  return textures;
}
