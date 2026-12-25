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

export interface GeneratedFloor {
  floorIndex: number;
  biome: BiomeId;
  seed: number;
  grid: TileGrid;
  rooms: DungeonRoom[];
  startRoomId: number;
  bossRoomId: number;
  torches: TorchProp[];
  crateSpawns: CrateSpawn[];
  /** Grand Seamless Octagonal Trial Spire Arena metadata (Option D) */
  isSpireArena: boolean;
  arenaCenterX: number;
  arenaCenterY: number;
  arenaRadiusX: number;
  arenaRadiusY: number;
}

export function biomeForChapter(chapterIndex: number): BiomeId {
  if (chapterIndex === 1) return 'library_cellar';
  if (chapterIndex === 2) return 'alchemy_lab';
  if (chapterIndex === 3) return 'arcane_gym';
  return 'star_clocktower';
}

/**
 * Generates a Grand Seamless Octagonal Astral Trial Spire Arena (Zero corridors, Zero locked boxes!).
 * Spacious 32x22 tile cathedral dome with beveled octagonal perimeter, 4 tactical carved pillars
 * for bullet cover & Boss dodging, perimeter torches, and breakable supply crates.
 */
export function generateDungeonFloor(chapterIndex: number, seed: number): GeneratedFloor {
  const rng = new SeededRNG(seed ^ Math.imul(chapterIndex, 0x27d4eb2d));
  const biome = biomeForChapter(chapterIndex);

  const cols = 32;
  const rows = 22;
  const grid = new TileGrid(cols, rows);

  // Inner octagonal floor bounds
  const tx0 = 3;
  const tx1 = cols - 4; // 28 -> 26 tiles wide (1040 px)
  const ty0 = 3;
  const ty1 = rows - 4; // 18 -> 16 tiles tall (640 px)
  const chamfer = 4; // Diagonal octagonal corner bevels

  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const dl = tx - tx0;
      const dr = tx1 - tx;
      const dt = ty - ty0;
      const db = ty1 - ty;
      if (dl + dt < chamfer || dr + dt < chamfer || dl + db < chamfer || dr + db < chamfer) {
        continue;
      }
      grid.set(tx, ty, TileType.FLOOR);
    }
  }

  // 4 symmetric tactical carved pillars (varies subtly by chapter / seed for replay freshness)
  const pillarVariant = (chapterIndex + rng.int(0, 1)) % 2;
  const pillarCoords =
    pillarVariant === 0
      ? [
          [10, 7],
          [21, 7],
          [10, 14],
          [21, 14],
        ]
      : [
          [9, 10],
          [22, 10],
          [15, 6],
          [16, 15],
        ];
  for (const [px, py] of pillarCoords) {
    grid.set(px, py, TileType.PILLAR);
  }

  // Auto-surround all floor tiles with thick carved walls
  for (let ty = 1; ty < rows - 1; ty++) {
    for (let tx = 1; tx < cols - 1; tx++) {
      if (grid.get(tx, ty) !== TileType.VOID) continue;
      let touchesFloor = false;
      for (let oy = -1; oy <= 1 && !touchesFloor; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (grid.get(tx + ox, ty + oy) === TileType.FLOOR) {
            touchesFloor = true;
            break;
          }
        }
      }
      if (touchesFloor) grid.set(tx, ty, TileType.WALL);
    }
  }

  const arenaCenterX = (cols / 2) * TILE_SIZE;
  const arenaCenterY = (rows / 2) * TILE_SIZE;
  const arenaRadiusX = ((tx1 - tx0) / 2) * TILE_SIZE;
  const arenaRadiusY = ((ty1 - ty0) / 2) * TILE_SIZE;

  const arenaRoom: DungeonRoom = {
    id: 0,
    gx: 2,
    gy: 2,
    type: 'combat',
    state: 'locked',
    discovered: true,
    tx0,
    ty0,
    tx1,
    ty1,
    x0: tx0 * TILE_SIZE,
    y0: ty0 * TILE_SIZE,
    x1: (tx1 + 1) * TILE_SIZE,
    y1: (ty1 + 1) * TILE_SIZE,
    cx: arenaCenterX,
    cy: arenaCenterY,
    neighbors: [],
    gateTiles: [],
    wavesTotal: 1,
    wavesSpawned: 0,
    shrineUsed: false,
    rewardSpawned: false,
  };

  // Perimeter cathedral torches illuminating the octagonal dome
  const torches: TorchProp[] = [
    { x: 9.5 * TILE_SIZE, y: 2.55 * TILE_SIZE },
    { x: 15.5 * TILE_SIZE, y: 2.55 * TILE_SIZE },
    { x: 22.5 * TILE_SIZE, y: 2.55 * TILE_SIZE },
    { x: 5.5 * TILE_SIZE, y: 7.5 * TILE_SIZE },
    { x: 26.5 * TILE_SIZE, y: 7.5 * TILE_SIZE },
    { x: 5.5 * TILE_SIZE, y: 14.5 * TILE_SIZE },
    { x: 26.5 * TILE_SIZE, y: 14.5 * TILE_SIZE },
    { x: 15.5 * TILE_SIZE, y: 18.6 * TILE_SIZE },
  ];

  // 4 outer destructible supply crates (replenished each Spire layer!)
  const crateSpawns: CrateSpawn[] = [
    { roomId: 0, x: 7.5 * TILE_SIZE, y: 7.5 * TILE_SIZE },
    { roomId: 0, x: 24.5 * TILE_SIZE, y: 7.5 * TILE_SIZE },
    { roomId: 0, x: 7.5 * TILE_SIZE, y: 14.5 * TILE_SIZE },
    { roomId: 0, x: 24.5 * TILE_SIZE, y: 14.5 * TILE_SIZE },
  ];

  return {
    floorIndex: chapterIndex,
    biome,
    seed,
    grid,
    rooms: [arenaRoom],
    startRoomId: 0,
    bossRoomId: 0,
    torches,
    crateSpawns,
    isSpireArena: true,
    arenaCenterX,
    arenaCenterY,
    arenaRadiusX,
    arenaRadiusY,
  };
}

export function setRoomGatesLocked(grid: TileGrid, room: DungeonRoom, locked: boolean): void {
  const val = locked ? TileType.GATE : TileType.FLOOR;
  for (let i = 0; i < room.gateTiles.length; i++) {
    const g = room.gateTiles[i];
    grid.set(g.tx, g.ty, val);
  }
}

export function findRoomContaining(rooms: readonly DungeonRoom[], wx: number, wy: number, inset = 0): DungeonRoom | null {
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (wx >= r.x0 + inset && wx <= r.x1 - inset && wy >= r.y0 + inset && wy <= r.y1 - inset) {
      return r;
    }
  }
  return null;
}

/**
 * Samples a guaranteed walkable floor position inside the octagonal Spire Arena,
 * safely away from walls, pillars, and the player's current position.
 */
export function sampleSpireSpawnPoint(
  floor: GeneratedFloor,
  rng: SeededRNG,
  avoidX: number,
  avoidY: number,
  minDistFromPlayer = 185
): { x: number; y: number } {
  const r = floor.rooms[0];
  for (let attempt = 0; attempt < 40; attempt++) {
    const tx = rng.int(r.tx0 + 1, r.tx1 - 1);
    const ty = rng.int(r.ty0 + 1, r.ty1 - 1);
    if (floor.grid.get(tx, ty) !== TileType.FLOOR) continue;
    // Also avoid spawning directly hugging a pillar
    let nearWall = false;
    for (let oy = -1; oy <= 1 && !nearWall; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const t = floor.grid.get(tx + ox, ty + oy);
        if (t === TileType.WALL || t === TileType.PILLAR) nearWall = true;
      }
    }
    if (nearWall && attempt < 25) continue;
    const wx = (tx + 0.5) * TILE_SIZE;
    const wy = (ty + 0.5) * TILE_SIZE;
    if (Math.hypot(wx - avoidX, wy - avoidY) < minDistFromPlayer && attempt < 30) continue;
    return { x: wx, y: wy };
  }
  return { x: floor.arenaCenterX, y: floor.arenaCenterY - 120 };
}
