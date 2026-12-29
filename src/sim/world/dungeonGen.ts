import { LAB_FLOORS } from '../../content/dungeon/ch2Floors';
import { createLabState, type LabState } from '../systems/labState';
import { CH1_FLOORS, Ch1FloorDef, getCh1FloorDef } from '../../content/dungeon/ch1Floors';
import { SeededRNG } from '../core/rng';
import { BiomeId, RoomState, RoomType } from '../core/types';
import { TILE_SIZE, TileGrid, TileType } from './tileGrid';

export interface TileCoord {
  tx: number;
  ty: number;
}

export interface DungeonRoom {
  id: number;
  gx: number;
  gy: number;
  type: RoomType;
  state: RoomState;
  discovered: boolean;
  tx0: number;
  ty0: number;
  tx1: number;
  ty1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  neighbors: number[];
  gateTiles: TileCoord[];
  wavesTotal: number;
  wavesSpawned: number;
  shrineUsed: boolean;
  rewardSpawned: boolean;
}

export interface TorchProp {
  x: number;
  y: number;
}

export interface CrateSpawn {
  roomId: number;
  x: number;
  y: number;
}

export interface FloorSegmentRuntime {
  id: number;
  triggerX: number;
  triggered: boolean;
  bannerText?: string;
  spawns: Array<{ defId: string; x: number; y: number }>;
}

export interface GeneratedFloor {
  floorIndex: number; // 1..8
  floorDef: Ch1FloorDef;
  biome: BiomeId;
  lab?: LabState;
  seed: number;
  grid: TileGrid;
  rooms: DungeonRoom[];
  startRoomId: number;
  bossRoomId: number;
  spawnX: number;
  spawnY: number;
  stairsX: number;
  stairsY: number;
  extractX: number | null;
  extractY: number | null;
  segments: FloorSegmentRuntime[];
  torches: TorchProp[];
  crateSpawns: CrateSpawn[];
  arenaCenterX: number;
  arenaCenterY: number;
}

/**
 * Generates a handcrafted linear Old Library floor (`floorIndex = 1..8`):
 * - Corridors + bookshelf alcoves + pillars
 * - Auto-walled perimeter
 * - Segmented encounter trigger zones West -> East
 * - End staircase (+ Extraction Altar on Floors 4 and 8)
 */
export function generateLibraryFloor(floorIndex: number, seed = 1337, chapter = 1): GeneratedFloor {
  const lab = chapter === 2 ? LAB_FLOORS[floorIndex - 1] : undefined;
  const def = lab ?? getCh1FloorDef(floorIndex);
  const grid = new TileGrid(def.cols, def.rows);

  // 1. Carve walkable floor rectangles
  for (const r of def.floorRects) {
    for (let ty = r.y0; ty <= r.y1; ty++) {
      for (let tx = r.x0; tx <= r.x1; tx++) {
        grid.set(tx, ty, TileType.FLOOR);
      }
    }
  }

  // 2. Place library bookshelves & carved pillars (guaranteeing spawn/stairs/extract stay open)
  const reserved = new Set<string>([
    `${def.spawnTile.tx},${def.spawnTile.ty}`,
    `${def.stairsTile.tx},${def.stairsTile.ty}`,
  ]);
  if (def.extractTile) reserved.add(`${def.extractTile.tx},${def.extractTile.ty}`);

  for (const [bx, by] of def.bookshelves) {
    if (grid.get(bx, by) === TileType.FLOOR && !reserved.has(`${bx},${by}`)) {
      grid.set(bx, by, TileType.BOOKSHELF);
    }
  }
  for (const [px, py] of def.pillars) {
    if (grid.get(px, py) === TileType.FLOOR && !reserved.has(`${px},${py}`)) {
      grid.set(px, py, TileType.PILLAR);
    }
  }

  // 3. Auto-surround all non-VOID walkable tiles with perimeter stone walls
  for (let ty = 0; ty < def.rows; ty++) {
    for (let tx = 0; tx < def.cols; tx++) {
      if (grid.get(tx, ty) !== TileType.VOID) continue;
      let touchesWalkable = false;
      for (let oy = -1; oy <= 1 && !touchesWalkable; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nt = grid.get(tx + ox, ty + oy);
          if (nt === TileType.FLOOR || nt === TileType.BOOKSHELF || nt === TileType.PILLAR) {
            touchesWalkable = true;
            break;
          }
        }
      }
      if (touchesWalkable) grid.set(tx, ty, TileType.WALL);
    }
  }

  const spawnX = (def.spawnTile.tx + 0.5) * TILE_SIZE;
  const spawnY = (def.spawnTile.ty + 0.5) * TILE_SIZE;
  const stairsX = (def.stairsTile.tx + 0.5) * TILE_SIZE;
  const stairsY = (def.stairsTile.ty + 0.5) * TILE_SIZE;
  const extractX = def.extractTile ? (def.extractTile.tx + 0.5) * TILE_SIZE : null;
  const extractY = def.extractTile ? (def.extractTile.ty + 0.5) * TILE_SIZE : null;

  // Build single bounding room metadata for Boss AI clamp bounds & compatibility
  let minTx = def.cols;
  let maxTx = 0;
  let minTy = def.rows;
  let maxTy = 0;
  for (const r of def.floorRects) {
    if (r.x0 < minTx) minTx = r.x0;
    if (r.x1 > maxTx) maxTx = r.x1;
    if (r.y0 < minTy) minTy = r.y0;
    if (r.y1 > maxTy) maxTy = r.y1;
  }

  // For Boss floors (4 & 8), use the Boss chamber rect as the Boss room bounds so AoE drops stay inside the Boss hall!
  const bossRect = lab ? null : def.isBossFloor || def.isMiniBossFloor ? def.floorRects[1] ?? def.floorRects[0] : null;
  const bTx0 = bossRect ? bossRect.x0 : minTx;
  const bTy0 = bossRect ? bossRect.y0 : minTy;
  const bTx1 = bossRect ? bossRect.x1 : maxTx;
  const bTy1 = bossRect ? bossRect.y1 : maxTy;

  const mainRoom: DungeonRoom = {
    id: 0,
    gx: 0,
    gy: 0,
    type: def.isBossFloor || def.isMiniBossFloor ? 'boss' : 'combat',
    state: 'locked',
    discovered: true,
    tx0: bTx0,
    ty0: bTy0,
    tx1: bTx1,
    ty1: bTy1,
    x0: bTx0 * TILE_SIZE,
    y0: bTy0 * TILE_SIZE,
    x1: (bTx1 + 1) * TILE_SIZE,
    y1: (bTy1 + 1) * TILE_SIZE,
    cx: ((bTx0 + bTx1 + 1) * 0.5) * TILE_SIZE,
    cy: ((bTy0 + bTy1 + 1) * 0.5) * TILE_SIZE,
    neighbors: [],
    gateTiles: [],
    wavesTotal: def.segments.length,
    wavesSpawned: 0,
    shrineUsed: false,
    rewardSpawned: false,
  };

  // Place warm torches along north walls cleanly every ~7 tiles
  const torches: TorchProp[] = [];
  for (let tx = 4; tx < def.cols - 3; tx += 7) {
    for (let ty = 1; ty < def.rows - 1; ty++) {
      if (grid.get(tx, ty) === TileType.WALL && grid.get(tx, ty + 1) === TileType.FLOOR) {
        torches.push({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.72) * TILE_SIZE });
        break;
      }
    }
  }

  const segments: FloorSegmentRuntime[] = def.segments.map((seg) => ({
    id: seg.id,
    triggerX: seg.triggerTileX * TILE_SIZE,
    triggered: false,
    bannerText: seg.bannerText,
    spawns: seg.spawns.map((s) => ({
      defId: s.defId,
      x: (s.tx + 0.5) * TILE_SIZE,
      y: (s.ty + 0.5) * TILE_SIZE,
    })),
  }));

  return {
    floorIndex: def.floor,
    floorDef: def,
    biome: lab ? 'alchemy_lab' : 'library_cellar',
    lab: lab ? createLabState(lab) : undefined,
    seed,
    grid,
    rooms: [mainRoom],
    startRoomId: 0,
    bossRoomId: 0,
    spawnX,
    spawnY,
    stairsX,
    stairsY,
    extractX,
    extractY,
    segments,
    torches,
    crateSpawns: [],
    arenaCenterX: mainRoom.cx,
    arenaCenterY: mainRoom.cy,
  };
}

/**
 * Samples a guaranteed walkable floor tile near a center point (used by Boss minion summons).
 */
export function sampleWalkableNear(
  floor: GeneratedFloor,
  rng: SeededRNG,
  centerX: number,
  centerY: number,
  minDist = 90,
  maxDist = 260
): { x: number; y: number } {
  const room = floor.rooms[0];
  for (let attempt = 0; attempt < 40; attempt++) {
    const ang = rng.range(0, Math.PI * 2);
    const r = rng.range(minDist, maxDist);
    const wx = centerX + Math.cos(ang) * r;
    const wy = centerY + Math.sin(ang) * r;
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);
    if (floor.grid.get(tx, ty) !== TileType.FLOOR) continue;
    if (tx < room.tx0 || tx > room.tx1 || ty < room.ty0 || ty > room.ty1) continue;
    return { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
  }
  return { x: floor.arenaCenterX, y: floor.arenaCenterY };
}

/**
 * BFS reachability check helper (used by level-design automated verification tests!).
 */
export function isTileReachable(
  grid: TileGrid,
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number
): boolean {
  if (grid.isSolidTile(fromTx, fromTy) || grid.isSolidTile(toTx, toTy)) return false;
  const visited = new Uint8Array(grid.cols * grid.rows);
  const queue: number[] = [fromTy * grid.cols + fromTx];
  visited[fromTy * grid.cols + fromTx] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const cx = idx % grid.cols;
    const cy = Math.floor(idx / grid.cols);
    if (cx === toTx && cy === toTy) return true;
    for (const [ox, oy] of dirs) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (!grid.inBounds(nx, ny) || grid.isSolidTile(nx, ny)) continue;
      const nIdx = ny * grid.cols + nx;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  return false;
}

export { CH1_FLOORS };
