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
    const astroRect = tileFrames.tile_plaza_astrolabe_hi ?? tileFrames.tile_plaza_astrolabe;

    // Ornate circular inlaid midnight-navy & gilded brass plaza centerpiece (crisp 160px hi-res medallion!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.fillStyle = '#1d1424';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#c89131';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.clip();
    if (tilesetImg && astroRect) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tilesetImg, astroRect.x, astroRect.y, astroRect.w, astroRect.h, cx - 86, cy - 86, 172, 172);
    } else {
      ctx.fillStyle = '#202b47';
      ctx.fillRect(cx - 86, cy - 86, 172, 172);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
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
  const rect =
    theme.id === 'star_clocktower'
      ? (tileFrames.tile_ch4_compass_hi ?? tileFrames.tile_ch4_compass)
      : (tileFrames.tile_plaza_astrolabe_hi ?? tileFrames.tile_plaza_astrolabe);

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

function isWalkableTile(grid: TileGrid, tx: number, ty: number): boolean {
  const t = grid.get(tx, ty);
  return t === TileType.FLOOR || t === TileType.GATE;
}

function isFrontWallFace(grid: TileGrid, tx: number, ty: number): boolean {
  return grid.get(tx, ty) === TileType.WALL && isWalkableTile(grid, tx, ty + 1);
}

/**
 * Handcrafted 32-bit HD-Pixel 3/4 Top-Down Freestanding Architectural Column:
 * Painted cleanly over the underlying floor tile so Town columns are warm sandstone-marble
 * & burnished brass (harmonizing with the plaza!), and Dungeon columns match their biome palette.
 */
function paintFreestandingPillar(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  isTown: boolean,
  theme: BiomeThemeDef
): void {
  const ink = '#1a131f';
  const capTop = isTown ? '#eadcc2' : rgbCss(theme.wallHighlight, 1.05);
  const capMid = isTown ? '#cbb58f' : rgbCss(theme.pillarColor, 1.0);
  const capShade = isTown ? '#8e7556' : rgbCss(theme.pillarColor, 0.68);
  const shaftHi = isTown ? '#efe3cb' : rgbCss(theme.wallHighlight, 0.92);
  const shaftMid = isTown ? '#cfb994' : rgbCss(theme.pillarColor, 0.92);
  const shaftSh = isTown ? '#9b8362' : rgbCss(theme.pillarColor, 0.62);
  const shaftDark = isTown ? '#6e5a42' : rgbCss(theme.wallTop, 1.25);
  const brassHi = isTown ? '#f6dc8d' : rgbCss(theme.accentGlow, 1.0);
  const brassMid = isTown ? '#c89131' : rgbCss(theme.accentGlow, 0.72);
  const brassLow = isTown ? '#784e18' : rgbCss(theme.wallFront, 0.75);
  const gemColor = isTown ? '#57d4ff' : rgbCss(theme.accentGlow, 1.0);

  // Subtle ambient contact shadow under the plinth corners
  ctx.fillStyle = 'rgba(18, 12, 8, 0.36)';
  ctx.fillRect(px + 2, py + 31, 36, 9);
  ctx.fillStyle = 'rgba(18, 12, 8, 0.22)';
  ctx.fillRect(px + 34, py + 12, 5, 26);

  // 1. Stepped square plinth base (py+28 .. py+38)
  ctx.fillStyle = ink;
  ctx.fillRect(px + 3, py + 28, 34, 10);
  ctx.fillStyle = capMid;
  ctx.fillRect(px + 4, py + 29, 32, 8);
  ctx.fillStyle = capTop;
  ctx.fillRect(px + 5, py + 29, 30, 2);
  ctx.fillStyle = capShade;
  ctx.fillRect(px + 4, py + 34, 32, 3);
  ctx.fillStyle = brassLow;
  ctx.fillRect(px + 6, py + 32, 28, 1);

  // 2. Fluted octagonal column shaft (py+15 .. py+30)
  ctx.fillStyle = ink;
  ctx.fillRect(px + 7, py + 15, 26, 16);
  ctx.fillStyle = shaftMid;
  ctx.fillRect(px + 8, py + 16, 24, 14);
  // 3D cylindrical fluted vertical light/shadow bands
  ctx.fillStyle = shaftHi;
  ctx.fillRect(px + 9, py + 16, 5, 14);
  ctx.fillRect(px + 16, py + 16, 4, 14);
  ctx.fillStyle = shaftSh;
  ctx.fillRect(px + 14, py + 16, 2, 14);
  ctx.fillRect(px + 20, py + 16, 2, 14);
  ctx.fillRect(px + 25, py + 16, 4, 14);
  ctx.fillStyle = shaftDark;
  ctx.fillRect(px + 29, py + 16, 3, 14);
  // Subtle cast shadow directly under capital collar
  ctx.fillStyle = 'rgba(20, 14, 18, 0.34)';
  ctx.fillRect(px + 8, py + 16, 24, 2);

  // 3. Burnished antique-brass collar & inlaid starlight diamond (py+11 .. py+16)
  ctx.fillStyle = ink;
  ctx.fillRect(px + 5, py + 11, 30, 6);
  ctx.fillStyle = brassMid;
  ctx.fillRect(px + 6, py + 12, 28, 4);
  ctx.fillStyle = brassHi;
  ctx.fillRect(px + 7, py + 12, 18, 2);
  ctx.fillStyle = brassLow;
  ctx.fillRect(px + 6, py + 15, 28, 1);
  // Center starlight jewel accent
  ctx.fillStyle = ink;
  ctx.fillRect(px + 18, py + 12, 4, 4);
  ctx.fillStyle = gemColor;
  ctx.fillRect(px + 19, py + 13, 2, 2);

  // 4. 3/4 Top-down carved marble square capstone (py+1 .. py+12)
  ctx.fillStyle = ink;
  ctx.fillRect(px + 3, py + 1, 34, 11);
  ctx.fillStyle = capTop;
  ctx.fillRect(px + 4, py + 2, 32, 8);
  ctx.fillStyle = '#fff6e3';
  ctx.fillRect(px + 5, py + 2, 26, 2);
  ctx.fillStyle = capMid;
  ctx.fillRect(px + 4, py + 8, 32, 2);
  ctx.fillStyle = capShade;
  ctx.fillRect(px + 4, py + 10, 32, 1);
  // Engraved brass inner inset frame on top face
  ctx.fillStyle = brassMid;
  ctx.fillRect(px + 8, py + 4, 24, 1);
  ctx.fillRect(px + 8, py + 8, 24, 1);
  ctx.fillRect(px + 8, py + 4, 1, 5);
  ctx.fillRect(px + 31, py + 4, 1, 5);
  ctx.fillStyle = brassHi;
  ctx.fillRect(px + 18, py + 5, 4, 2);
}

/**
 * Neighbor-Aware 3/4 Top-Down Architectural Parapet Wall Cap Renderer:
 * Replaces flat purple wall rectangles with carved dark ashlar masonry, continuous beveled
 * stone coping & antique-brass inner cornice along every courtyard/dungeon perimeter edge,
 * mitered corner quoins with brass studs, and smooth dark shadow blending into the outer void!
 */
function paintWallCapTile(
  ctx: CanvasRenderingContext2D,
  grid: TileGrid,
  tx: number,
  ty: number,
  px: number,
  py: number,
  isTown: boolean,
  theme: BiomeThemeDef
): void {
  const h1 = tileHash(tx, ty, 11);
  const h2 = tileHash(tx, ty, 23);

  // Harmonized warm slate-walnut masonry in Town, biome stonework in Dungeons
  const baseCol = isTown ? '#261f1c' : rgbCss(theme.wallTop, 1.12);
  const blockLight = isTown ? '#302723' : rgbCss(theme.wallTop, 1.38);
  const blockDark = isTown ? '#1e1815' : rgbCss(theme.wallTop, 0.82);
  const mortarCol = isTown ? '#16110e' : '#100c14';
  const copingStone = isTown ? '#6e6055' : rgbCss(theme.wallFront, 1.05);
  const copingHi = isTown ? '#9b8979' : rgbCss(theme.wallHighlight, 0.96);
  const copingLow = isTown ? '#453b34' : rgbCss(theme.wallFront, 0.62);
  const brassTrim = isTown ? '#c4923e' : rgbCss(theme.accentGlow, 0.56);
  const brassHi = isTown ? '#f1cf7a' : rgbCss(theme.accentGlow, 0.88);
  const voidCol = isTown ? '#17100a' : rgbCss(theme.fogTint, 1.0);

  // 1. Staggered carved dark ashlar stone masonry cap
  ctx.fillStyle = baseCol;
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  // 2x2 subtle ashlar stone blocks with mortar lines (zero repetitive harsh bars!)
  const splitY = 20;
  const splitX1 = (tx + ty) % 2 === 0 ? 18 : 24;
  const splitX2 = (tx + ty) % 2 === 0 ? 26 : 14;
  ctx.fillStyle = h1 > 0.5 ? blockLight : blockDark;
  ctx.fillRect(px + 1, py + 1, splitX1 - 2, splitY - 2);
  ctx.fillStyle = h2 > 0.5 ? blockDark : blockLight;
  ctx.fillRect(px + splitX1 + 1, py + 1, TILE_SIZE - splitX1 - 2, splitY - 2);
  ctx.fillStyle = h2 <= 0.45 ? blockLight : baseCol;
  ctx.fillRect(px + 1, py + splitY + 1, splitX2 - 2, TILE_SIZE - splitY - 2);
  ctx.fillStyle = h1 <= 0.45 ? blockDark : blockLight;
  ctx.fillRect(px + splitX2 + 1, py + splitY + 1, TILE_SIZE - splitX2 - 2, TILE_SIZE - splitY - 2);

  ctx.fillStyle = mortarCol;
  ctx.fillRect(px, py + splitY - 1, TILE_SIZE, 2);
  ctx.fillRect(px + splitX1 - 1, py, 2, splitY);
  ctx.fillRect(px + splitX2 - 1, py + splitY, 2, TILE_SIZE - splitY);

  // 2. Neighbor detection for continuous interior parapet coping & exterior void fade
  const faceRight = isWalkableTile(grid, tx + 1, ty) || isFrontWallFace(grid, tx + 1, ty);
  const faceLeft = isWalkableTile(grid, tx - 1, ty) || isFrontWallFace(grid, tx - 1, ty);
  const faceTop = isWalkableTile(grid, tx, ty - 1);
  const faceBottom = isFrontWallFace(grid, tx, ty + 1);

  const voidLeft = tx === 0 || grid.get(tx - 1, ty) === TileType.VOID;
  const voidRight = tx === grid.cols - 1 || grid.get(tx + 1, ty) === TileType.VOID;
  const voidTop = ty === 0 || grid.get(tx, ty - 1) === TileType.VOID;
  const voidBottom = ty === grid.rows - 1 || grid.get(tx, ty + 1) === TileType.VOID;

  // Exterior outer-edge shadow fade & cleanly mitered outer bezel (zero overhanging corner hairlines!)
  const besideFrontWall = isFrontWallFace(grid, tx + 1, ty) || isFrontWallFace(grid, tx - 1, ty);
  const effectiveVoidTop = voidTop && !besideFrontWall;
  const ox0 = voidLeft ? 15 : 0;
  const ox1 = voidRight ? TILE_SIZE - 15 : TILE_SIZE;
  const oy0 = effectiveVoidTop ? 15 : 0;
  const oy1 = voidBottom ? TILE_SIZE - 15 : TILE_SIZE;

  if (voidLeft) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px, py, 11, TILE_SIZE);
    ctx.fillStyle = 'rgba(23, 16, 10, 0.58)';
    ctx.fillRect(px + 11, py + oy0, 4, Math.max(0, oy1 - oy0));
    ctx.fillStyle = copingLow;
    ctx.fillRect(px + 15, py + oy0, 2, Math.max(0, oy1 - oy0));
  }
  if (voidRight) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px + TILE_SIZE - 11, py, 11, TILE_SIZE);
    ctx.fillStyle = 'rgba(23, 16, 10, 0.58)';
    ctx.fillRect(px + TILE_SIZE - 15, py + oy0, 4, Math.max(0, oy1 - oy0));
    ctx.fillStyle = copingLow;
    ctx.fillRect(px + TILE_SIZE - 17, py + oy0, 2, Math.max(0, oy1 - oy0));
  }
  if (effectiveVoidTop) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px, py, TILE_SIZE, 11);
    ctx.fillStyle = 'rgba(23, 16, 10, 0.58)';
    ctx.fillRect(px + ox0, py + 11, Math.max(0, ox1 - ox0), 4);
    ctx.fillStyle = copingLow;
    ctx.fillRect(px + ox0, py + 15, Math.max(0, ox1 - ox0), 2);
  } else if (voidTop && besideFrontWall) {
    // Keep NW/NE corner tops perfectly flush with the North brick wall crown!
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px + ox0, py, Math.max(0, ox1 - ox0), 2);
    ctx.fillStyle = copingHi;
    ctx.fillRect(px + ox0, py + 2, Math.max(0, ox1 - ox0), 2);
  }
  if (voidBottom) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px, py + TILE_SIZE - 11, TILE_SIZE, 11);
    ctx.fillStyle = 'rgba(23, 16, 10, 0.58)';
    ctx.fillRect(px + ox0, py + TILE_SIZE - 15, Math.max(0, ox1 - ox0), 4);
    ctx.fillStyle = copingLow;
    ctx.fillRect(px + ox0, py + TILE_SIZE - 17, Math.max(0, ox1 - ox0), 2);
  }
  // Ensure outer 15x15 corner squares outside the miter stay pure voidCol
  if (voidLeft && effectiveVoidTop) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px, py, 15, 15);
  }
  if (voidRight && effectiveVoidTop) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px + TILE_SIZE - 15, py, 15, 15);
  }
  if (voidLeft && voidBottom) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px, py + TILE_SIZE - 15, 15, 15);
  }
  if (voidRight && voidBottom) {
    ctx.fillStyle = voidCol;
    ctx.fillRect(px + TILE_SIZE - 15, py + TILE_SIZE - 15, 15, 15);
  }

  // 3. Carved Interior Parapet Coping + Brass Accent Trim facing Floor / North Wall
  if (faceRight) {
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px + TILE_SIZE - 11, py, 1, TILE_SIZE);
    ctx.fillStyle = brassTrim;
    ctx.fillRect(px + TILE_SIZE - 10, py, 2, TILE_SIZE);
    ctx.fillStyle = copingStone;
    ctx.fillRect(px + TILE_SIZE - 8, py, 6, TILE_SIZE);
    ctx.fillStyle = copingHi;
    ctx.fillRect(px + TILE_SIZE - 7, py, 2, TILE_SIZE);
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
    ctx.fillRect(px + TILE_SIZE - 8, py + 19, 6, 2);
  }
  if (faceLeft) {
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px + 10, py, 1, TILE_SIZE);
    ctx.fillStyle = brassTrim;
    ctx.fillRect(px + 8, py, 2, TILE_SIZE);
    ctx.fillStyle = copingStone;
    ctx.fillRect(px + 2, py, 6, TILE_SIZE);
    ctx.fillStyle = copingHi;
    ctx.fillRect(px + 5, py, 2, TILE_SIZE);
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px, py, 2, TILE_SIZE);
    ctx.fillRect(px + 2, py + 19, 6, 2);
  }
  if (faceTop) {
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px, py + 10, TILE_SIZE, 1);
    ctx.fillStyle = brassTrim;
    ctx.fillRect(px, py + 8, TILE_SIZE, 2);
    ctx.fillStyle = copingStone;
    ctx.fillRect(px, py + 2, TILE_SIZE, 6);
    ctx.fillStyle = copingHi;
    ctx.fillRect(px, py + 2, TILE_SIZE, 2);
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px, py, TILE_SIZE, 2);
    ctx.fillRect(px + 19, py + 2, 2, 6);
  }
  if (faceBottom) {
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px, py + TILE_SIZE - 11, TILE_SIZE, 1);
    ctx.fillStyle = brassTrim;
    ctx.fillRect(px, py + TILE_SIZE - 10, TILE_SIZE, 2);
    ctx.fillStyle = copingStone;
    ctx.fillRect(px, py + TILE_SIZE - 8, TILE_SIZE, 6);
    ctx.fillStyle = copingHi;
    ctx.fillRect(px, py + TILE_SIZE - 8, TILE_SIZE, 2);
    ctx.fillStyle = mortarCol;
    ctx.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(px + 19, py + TILE_SIZE - 8, 2, 6);
  }

  // 4. Clean Mitered Corner Quoin Capstones with Brass Studs at inner/outer wall junctions
  const drawCornerQuoin = (cx: number, cy: number) => {
    ctx.fillStyle = mortarCol;
    ctx.fillRect(cx, cy, 12, 12);
    ctx.fillStyle = copingStone;
    ctx.fillRect(cx + 1, cy + 1, 10, 10);
    ctx.fillStyle = copingHi;
    ctx.fillRect(cx + 2, cy + 2, 8, 2);
    ctx.fillRect(cx + 2, cy + 2, 2, 8);
    ctx.fillStyle = mortarCol;
    ctx.fillRect(cx + 4, cy + 4, 4, 4);
    ctx.fillStyle = brassHi;
    ctx.fillRect(cx + 5, cy + 5, 2, 2);
  };

  if (faceBottom && isFrontWallFace(grid, tx + 1, ty + 1) && !faceRight) {
    // Top-left corner joining West parapet to North cornice
    drawCornerQuoin(px + TILE_SIZE - 12, py + TILE_SIZE - 12);
  }
  if (faceBottom && isFrontWallFace(grid, tx - 1, ty + 1) && !faceLeft) {
    // Top-right corner joining East parapet to North cornice
    drawCornerQuoin(px, py + TILE_SIZE - 12);
  }
  if (
    (!faceBottom && !faceRight && isFrontWallFace(grid, tx + 1, ty + 1)) ||
    (faceRight && faceBottom)
  ) {
    drawCornerQuoin(px + TILE_SIZE - 12, py + TILE_SIZE - 12);
  }
  if (
    (!faceBottom && !faceLeft && isFrontWallFace(grid, tx - 1, ty + 1)) ||
    (faceLeft && faceBottom)
  ) {
    drawCornerQuoin(px, py + TILE_SIZE - 12);
  }
  if ((faceRight && faceTop) || (!faceRight && !faceTop && isWalkableTile(grid, tx + 1, ty - 1))) {
    drawCornerQuoin(px + TILE_SIZE - 12, py);
  }
  if ((faceLeft && faceTop) || (!faceLeft && !faceTop && isWalkableTile(grid, tx - 1, ty - 1))) {
    drawCornerQuoin(px, py);
  }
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

            // Crisp stepped ambient occlusion cast downward/right from north/west walls & pillars
            const above = grid.get(tx, ty - 1);
            if (above === TileType.WALL) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.44)';
              ctx.fillRect(px, py, TILE_SIZE, 6);
              ctx.fillStyle = 'rgba(14, 10, 24, 0.20)';
              ctx.fillRect(px, py + 6, TILE_SIZE, 5);
            } else if (above === TileType.PILLAR) {
              ctx.fillStyle = 'rgba(16, 11, 8, 0.34)';
              ctx.fillRect(px + 4, py, TILE_SIZE - 8, 5);
              ctx.fillStyle = 'rgba(16, 11, 8, 0.16)';
              ctx.fillRect(px + 7, py + 5, TILE_SIZE - 14, 4);
            }
            const left = grid.get(tx - 1, ty);
            if (left === TileType.WALL) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.28)';
              ctx.fillRect(px, py, 5, TILE_SIZE);
            } else if (left === TileType.PILLAR) {
              ctx.fillStyle = 'rgba(16, 11, 8, 0.20)';
              ctx.fillRect(px, py + 8, 4, TILE_SIZE - 10);
            }
            const right = grid.get(tx + 1, ty);
            if (right === TileType.WALL) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.16)';
              ctx.fillRect(px + TILE_SIZE - 3, py, 3, TILE_SIZE);
            }
            const belowFloorWall = grid.get(tx, ty + 1);
            if (belowFloorWall === TileType.WALL) {
              ctx.fillStyle = 'rgba(14, 10, 24, 0.22)';
              ctx.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 4);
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
              // Subtle vertical corner shading where North wall meets West/East parapet
              if (grid.get(tx - 1, ty) === TileType.WALL && !isFrontWallFace(grid, tx - 1, ty)) {
                ctx.fillStyle = 'rgba(14, 10, 14, 0.34)';
                ctx.fillRect(px, py, 5, TILE_SIZE);
              }
              if (grid.get(tx + 1, ty) === TileType.WALL && !isFrontWallFace(grid, tx + 1, ty)) {
                ctx.fillStyle = 'rgba(14, 10, 14, 0.34)';
                ctx.fillRect(px + TILE_SIZE - 5, py, 5, TILE_SIZE);
              }
            } else {
              paintWallCapTile(ctx, grid, tx, ty, px, py, isTown, theme);
            }
          } else if (tile === TileType.PILLAR) {
            // Stamp underlying floor FIRST so the sculpted 3D freestanding column sits organically on the plaza!
            stampTile(
              ctx,
              tilesetImg,
              tileFrames,
              isTown ? 'tile_plaza_sandstone' : biomeSet.floorA,
              px,
              py,
              rgbCss(theme.floorBase)
            );
            paintFreestandingPillar(ctx, px, py, isTown, theme);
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
