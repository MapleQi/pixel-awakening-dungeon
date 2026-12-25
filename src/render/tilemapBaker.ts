import { Container, Sprite, Texture } from 'pixi.js';
import { BiomeId } from '../sim/core/types';
import { BiomeThemeDef, TownSceneDef } from '../sim/rpg/types';
import { TILE_SIZE, TileGrid, TileType } from '../sim/world/tileGrid';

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

const BIOME_FLOOR_PAINTERS: Record<BiomeId, FloorTilePainter> = {
  library_cellar: (ctx, _tx, _ty, px, py, h1, h2) => {
    ctx.fillStyle = 'rgba(255, 232, 185, 0.055)';
    ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, 2);
    ctx.fillStyle = 'rgba(18, 10, 5, 0.28)';
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
    ctx.fillStyle = 'rgba(18, 10, 5, 0.14)';
    ctx.fillRect(px + 2, py + 19, TILE_SIZE - 4, 2);
    if (h1 < 0.065) {
      const ox = px + 8 + Math.floor(h2 * 14);
      const oy = py + 9 + Math.floor(h1 * 120);
      ctx.fillStyle = 'rgba(20, 12, 6, 0.35)';
      ctx.fillRect(ox + 1, oy + 1, 9, 11);
      ctx.fillStyle = '#e8d4a6';
      ctx.fillRect(ox, oy, 9, 11);
      ctx.fillStyle = '#8c6942';
      ctx.fillRect(ox + 2, oy + 3, 5, 1);
      ctx.fillRect(ox + 2, oy + 6, 4, 1);
    }
  },
  alchemy_lab: (ctx, _tx, _ty, px, py, h1, h2) => {
    ctx.fillStyle = 'rgba(180, 240, 210, 0.045)';
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
    ctx.fillStyle = 'rgba(8, 16, 14, 0.32)';
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
    if (h1 < 0.08) {
      ctx.fillStyle = '#14382a';
      ctx.fillRect(px + 8, py + 8, 24, 24);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(px + 12, py + 12, 16, 16);
      ctx.fillStyle = '#805a28';
      for (let g = 8; g <= 28; g += 6) {
        ctx.fillRect(px + g, py + 8, 2, 24);
        ctx.fillRect(px + 8, py + g, 24, 2);
      }
    } else if (h2 < 0.08) {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
      ctx.fillRect(px + 2, py + TILE_SIZE - 2, TILE_SIZE - 4, 2);
    }
  },
  arcane_gym: (ctx, tx, ty, px, py, h1, h2) => {
    ctx.fillStyle = 'rgba(255, 224, 165, 0.06)';
    for (let pyOff = 4; pyOff < TILE_SIZE; pyOff += 10) {
      ctx.fillRect(px + 1, py + pyOff, TILE_SIZE - 2, 1);
    }
    ctx.fillStyle = 'rgba(30, 14, 8, 0.24)';
    for (let pyOff = 9; pyOff < TILE_SIZE; pyOff += 10) {
      ctx.fillRect(px, py + pyOff, TILE_SIZE, 1);
    }
    const jointX = Math.floor(h1 * 28) + 6;
    ctx.fillRect(px + jointX, py, 1, 20);
    ctx.fillRect(px + ((jointX + 18) % 34) + 2, py + 20, 1, 20);
    if ((tx + ty) % 7 === 0 && h2 < 0.22) {
      ctx.fillStyle = 'rgba(241, 207, 122, 0.2)';
      ctx.fillRect(px + 4, py + 18, TILE_SIZE - 8, 3);
    }
  },
  star_clocktower: (ctx, _tx, _ty, px, py, h1) => {
    ctx.fillStyle = 'rgba(241, 207, 122, 0.05)';
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
    ctx.fillStyle = 'rgba(10, 8, 22, 0.34)';
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
    if (h1 < 0.11) {
      ctx.strokeStyle = 'rgba(241, 207, 122, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px + 20, py + 20, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(241, 207, 122, 0.32)';
      ctx.fillRect(px + 19, py + 19, 3, 3);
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
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  if (isTown) {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.08)';
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
    ctx.fillRect(px + 2, py + 2, 2, TILE_SIZE - 4);
    ctx.fillStyle = 'rgba(20, 12, 6, 0.32)';
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
    if (h2 < 0.42) {
      ctx.fillStyle = 'rgba(20, 12, 6, 0.16)';
      ctx.fillRect(px + 18, py + 3, 2, TILE_SIZE - 6);
    }
    if (h1 < 0.14) {
      ctx.fillStyle = 'rgba(241, 207, 122, 0.12)';
      ctx.fillRect(px + 8 + Math.floor(h2 * 18), py + 10, 4, 4);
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
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  const below = grid.get(tx, ty + 1);
  if (below === TileType.FLOOR || below === TileType.GATE) {
    ctx.fillStyle = rgbCss(theme.wallFront);
    ctx.fillRect(px, py + 10, TILE_SIZE, TILE_SIZE - 10);

    ctx.fillStyle = rgbCss(theme.wallHighlight);
    ctx.fillRect(px, py + 7, TILE_SIZE, 5);
    ctx.fillStyle = 'rgba(246, 220, 141, 0.25)';
    ctx.fillRect(px, py + 7, TILE_SIZE, 2);

    ctx.fillStyle = 'rgba(18, 10, 5, 0.32)';
    ctx.fillRect(px, py + 23, TILE_SIZE, 2);
    ctx.fillRect(px + (tx % 2 === 0 ? 18 : 10), py + 12, 2, 11);
    ctx.fillRect(px + (tx % 2 === 0 ? 8 : 26), py + 25, 2, 12);

    ctx.fillStyle = rgbCss(theme.wallTop, 1.35);
    ctx.fillRect(px, py + TILE_SIZE - 5, TILE_SIZE, 5);
    ctx.fillStyle = 'rgba(200, 150, 62, 0.35)';
    ctx.fillRect(px, py + TILE_SIZE - 6, TILE_SIZE, 1);

    if (windowCols && ty === 1 && windowCols.has(tx)) {
      ctx.fillStyle = '#2b1a11';
      ctx.fillRect(px + 10, py + 12, 20, 23);
      ctx.fillStyle = '#c89131';
      ctx.fillRect(px + 11, py + 13, 18, 21);
      ctx.fillStyle = '#f6dc8d';
      ctx.fillRect(px + 13, py + 15, 14, 17);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(px + 15, py + 17, 10, 10);
      ctx.fillStyle = '#472c1c';
      ctx.fillRect(px + 19, py + 14, 2, 19);
      ctx.fillRect(px + 12, py + 22, 16, 2);
    } else if (!windowCols && h1 < 0.2) {
      ctx.fillStyle = 'rgba(16, 10, 6, 0.42)';
      ctx.fillRect(px + 13, py + 14, 14, 17);
      ctx.fillStyle = rgbCss(theme.accentGlow, 1, 0.42);
      ctx.fillRect(px + 17, py + 18, 6, 6);
    }
  } else {
    ctx.fillStyle = rgbCss(theme.wallHighlight, 0.38);
    ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(px + 2, py + TILE_SIZE - 3, TILE_SIZE - 4, 2);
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
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
  ctx.fillStyle = 'rgba(16, 10, 6, 0.42)';
  ctx.fillRect(px + 2, py + TILE_SIZE - 6, TILE_SIZE - 4, 6);
  ctx.fillStyle = rgbCss(theme.pillarColor);
  ctx.fillRect(px + 6, py + 4, TILE_SIZE - 12, TILE_SIZE - 7);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
  ctx.fillRect(px + 9, py + 6, 4, TILE_SIZE - 12);
  ctx.fillStyle = 'rgba(16, 10, 6, 0.28)';
  ctx.fillRect(px + TILE_SIZE - 10, py + 6, 4, TILE_SIZE - 12);
  ctx.fillStyle = rgbCss(theme.wallHighlight);
  ctx.fillRect(px + 3, py, TILE_SIZE - 6, 9);
  ctx.fillStyle = isTown ? '#c89131' : rgbCss(theme.accentGlow, 0.85);
  ctx.fillRect(px + 5, py + 9, TILE_SIZE - 10, 3);
  ctx.fillStyle = isTown ? '#f6dc8d' : rgbCss(theme.accentGlow, 1, 0.88);
  ctx.fillRect(px + 16, py + 17, 8, 8);
  ctx.fillStyle = '#fff8dc';
  ctx.fillRect(px + 18, py + 19, 4, 4);
}

function paintTownDecorFromDef(ctx: CanvasRenderingContext2D, townDef: TownSceneDef): void {
  for (const cp of townDef.carpets) {
    const x = cp.tileX * TILE_SIZE + (cp.pxOffsetX ?? 0);
    const y = cp.tileY * TILE_SIZE + (cp.pxOffsetY ?? 0);
    const w = cp.tileW * TILE_SIZE + (cp.pxTrimW ?? 0);
    const h = cp.tileH * TILE_SIZE + (cp.pxTrimH ?? 0);
    ctx.fillStyle = 'rgba(16, 10, 6, 0.35)';
    ctx.fillRect(x + 2, y + 2, w, h);
    ctx.fillStyle = cp.mainColor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = cp.trimColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  }

  if (townDef.centerAstrolabeTile) {
    const cx = townDef.centerAstrolabeTile.x * TILE_SIZE;
    const cy = townDef.centerAstrolabeTile.y * TILE_SIZE;

    ctx.fillStyle = '#33251a';
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#202b47';
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#c89131';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f1cf7a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#c89131';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(241, 207, 122, 0.55)' : 'rgba(200, 145, 49, 0.35)';
      ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * 95, cy + Math.sin(a) * 95);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = '#f6dc8d';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 30 : 11;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff2c2';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const portal = townDef.npcs.find((n) => n.id === 'portal_dungeon');
  if (portal) {
    ctx.strokeStyle = 'rgba(121, 220, 242, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc((portal.tileX + 0.5) * TILE_SIZE, (portal.tileY + 0.5) * TILE_SIZE, 44, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paintSpireArenaDecor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  theme: BiomeThemeDef
): void {
  // Subtle recessed dark stone ceremonial ring around central astrolabe
  ctx.fillStyle = 'rgba(18, 11, 7, 0.42)';
  ctx.beginPath();
  ctx.arc(cx, cy, 158, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgbCss(theme.floorAccent, 0.92);
  ctx.beginPath();
  ctx.arc(cx, cy, 146, 0, Math.PI * 2);
  ctx.fill();

  // Concentric burnished brass & arcane inlaid rings
  ctx.strokeStyle = '#c89131';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 146, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(241, 207, 122, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 132, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rgbCss(theme.accentGlow, 0.85, 0.45);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  // 8 radial compass spokes
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(241, 207, 122, 0.5)' : 'rgba(200, 145, 49, 0.28)';
    ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
    ctx.lineTo(cx + Math.cos(a) * 144, cy + Math.sin(a) * 144);
    ctx.stroke();
  }

  // 12 brass perimeter astrolabe studs
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#f6dc8d';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 139, cy + Math.sin(a) * 139, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central 8-point Academy Star Emblem
  ctx.fillStyle = '#c89131';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 36 : 14;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgbCss(theme.accentGlow, 1.0, 0.82);
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * GPU-safe chunked tilemap baker:
 * Renders Town Halls (from TownSceneDef) and 4 Biome Trial Spire Arenas (from BiomeThemeDef)
 * into nearest-neighbor cached chunk textures.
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
          const h2 = tileHash(tx, ty, 2);

          if (tile === TileType.FLOOR || tile === TileType.GATE) {
            paintFloorTile(ctx, tx, ty, px, py, h1, h2, theme, isTown);
            const above = grid.get(tx, ty - 1);
            if (above === TileType.WALL || above === TileType.PILLAR) {
              const grad = ctx.createLinearGradient(px, py, px, py + 18);
              grad.addColorStop(0, 'rgba(14, 8, 4, 0.54)');
              grad.addColorStop(1, 'rgba(14, 8, 4, 0)');
              ctx.fillStyle = grad;
              ctx.fillRect(px, py, TILE_SIZE, 18);
            }
            if (grid.get(tx - 1, ty) === TileType.WALL || grid.get(tx - 1, ty) === TileType.PILLAR) {
              const grad = ctx.createLinearGradient(px, py, px + 10, py);
              grad.addColorStop(0, 'rgba(14, 8, 4, 0.34)');
              grad.addColorStop(1, 'rgba(14, 8, 4, 0)');
              ctx.fillStyle = grad;
              ctx.fillRect(px, py, 10, TILE_SIZE);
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
      sp.position.set(tx0 * TILE_SIZE, ty0 * TILE_SIZE);
      floorLayer.addChild(sp);
    }
  }

  return textures;
}
