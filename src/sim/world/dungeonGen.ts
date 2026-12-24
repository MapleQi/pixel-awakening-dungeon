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
  // Interior tile rectangle [tx0, tx1] inclusive
  tx0: number;
  ty0: number;
  tx1: number;
  ty1: number;
  // World-space interior bounds & center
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
}

const GRID_SLOTS = 5;
const SLOT_W = 26;
const SLOT_H = 20;
const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function biomeForFloor(floorIndex: number): BiomeId {
  const mod = ((floorIndex - 1) % 3) + 1;
  if (mod === 1) return 'crypt_stone';
  if (mod === 2) return 'void_tomb';
  return 'inferno_lair';
}

/**
 * Generates a seamless Soul-Knight style connected multi-room floor.
 * Guarantees 100% reachability from Start to Boss + Treasure + Shrine rooms.
 */
export function generateDungeonFloor(floorIndex: number, seed: number): GeneratedFloor {
  const rng = new SeededRNG(seed ^ Math.imul(floorIndex, 0x27d4eb2d));
  const biome = biomeForFloor(floorIndex);
  const targetRooms = Math.min(9, 6 + Math.min(3, floorIndex));

  // 1. Grow connected room graph on 5x5 slot grid starting from center (2,2)
  const occupied = new Map<string, { gx: number; gy: number; id: number; neighbors: Set<number> }>();
  const keyOf = (gx: number, gy: number) => `${gx},${gy}`;
  const nodes: Array<{ gx: number; gy: number; id: number; neighbors: Set<number> }> = [];

  const addNode = (gx: number, gy: number) => {
    const node = { gx, gy, id: nodes.length, neighbors: new Set<number>() };
    nodes.push(node);
    occupied.set(keyOf(gx, gy), node);
    return node;
  };

  addNode(2, 2);

  let guard = 0;
  while (nodes.length < targetRooms && guard < 400) {
    guard++;
    const base = rng.pick(nodes);
    const dir = rng.pick(DIRS);
    const nx = base.gx + dir.dx;
    const ny = base.gy + dir.dy;
    if (nx < 0 || ny < 0 || nx >= GRID_SLOTS || ny >= GRID_SLOTS) continue;
    if (occupied.has(keyOf(nx, ny))) continue;

    // Count existing neighbors to keep layout airy & branching (avoid dense 2x2 blobs)
    let adjCount = 0;
    for (const d of DIRS) {
      if (occupied.has(keyOf(nx + d.dx, ny + d.dy))) adjCount++;
    }
    if (adjCount > 1 && rng.chance(0.72)) continue;

    const created = addNode(nx, ny);
    base.neighbors.add(created.id);
    created.neighbors.add(base.id);
  }

  // Connect a small number of extra adjacent edges for pleasant loops (optional, keep mostly tree)
  for (const n of nodes) {
    for (const d of DIRS) {
      const nb = occupied.get(keyOf(n.gx + d.dx, n.gy + d.dy));
      if (nb && !n.neighbors.has(nb.id) && n.id !== 0 && nb.id !== 0 && rng.chance(0.12)) {
        n.neighbors.add(nb.id);
        nb.neighbors.add(n.id);
      }
    }
  }

  // 2. BFS distances from Start (node 0)
  const dists = new Array<number>(nodes.length).fill(-1);
  const queue: number[] = [0];
  dists[0] = 0;
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    for (const nb of nodes[cur].neighbors) {
      if (dists[nb] === -1) {
        dists[nb] = dists[cur] + 1;
        queue.push(nb);
      }
    }
  }

  // Farthest room becomes Boss Room!
  let bossId = nodes.length - 1;
  let maxDist = -1;
  for (let i = 1; i < nodes.length; i++) {
    if (dists[i] > maxDist) {
      maxDist = dists[i];
      bossId = i;
    }
  }

  // Assign Treasure & Shrine rooms (prefer dead-ends / side rooms)
  const candidates = nodes
    .filter((n) => n.id !== 0 && n.id !== bossId)
    .sort((a, b) => a.neighbors.size - b.neighbors.size || dists[b.id] - dists[a.id]);

  const treasureId = candidates.length > 0 ? candidates[0].id : -1;
  const shrineId = candidates.length > 1 ? candidates[1].id : -1;

  // 3. Allocate TileGrid & carve rooms
  const totalCols = GRID_SLOTS * SLOT_W + 4;
  const totalRows = GRID_SLOTS * SLOT_H + 4;
  const grid = new TileGrid(totalCols, totalRows);

  const rooms: DungeonRoom[] = [];
  const torches: TorchProp[] = [];
  const crateSpawns: CrateSpawn[] = [];

  for (const n of nodes) {
    let type: RoomType = 'combat';
    if (n.id === 0) type = 'start';
    else if (n.id === bossId) type = 'boss';
    else if (n.id === treasureId) type = 'treasure';
    else if (n.id === shrineId) type = 'shrine';

    // Room interior dimensions (even numbers for clean symmetry)
    let rw = 16;
    let rh = 12;
    if (type === 'boss') {
      rw = 20;
      rh = 14;
    } else if (type === 'start' || type === 'treasure' || type === 'shrine') {
      rw = 12;
      rh = 10;
    }

    const slotCenterX = 2 + n.gx * SLOT_W + Math.floor(SLOT_W / 2);
    const slotCenterY = 2 + n.gy * SLOT_H + Math.floor(SLOT_H / 2);
    const tx0 = slotCenterX - Math.floor(rw / 2);
    const ty0 = slotCenterY - Math.floor(rh / 2);
    const tx1 = tx0 + rw - 1;
    const ty1 = ty0 + rh - 1;

    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        grid.set(tx, ty, TileType.FLOOR);
      }
    }

    const isSafe = type === 'start' || type === 'treasure' || type === 'shrine';
    const room: DungeonRoom = {
      id: n.id,
      gx: n.gx,
      gy: n.gy,
      type,
      state: isSafe ? 'cleared' : 'unvisited',
      discovered: n.id === 0,
      tx0,
      ty0,
      tx1,
      ty1,
      x0: tx0 * TILE_SIZE,
      y0: ty0 * TILE_SIZE,
      x1: (tx1 + 1) * TILE_SIZE,
      y1: (ty1 + 1) * TILE_SIZE,
      cx: ((tx0 + tx1 + 1) / 2) * TILE_SIZE,
      cy: ((ty0 + ty1 + 1) / 2) * TILE_SIZE,
      neighbors: Array.from(n.neighbors),
      gateTiles: [],
      wavesTotal: type === 'combat' ? (floorIndex >= 2 ? 2 : 1) : type === 'boss' ? 1 : 0,
      wavesSpawned: 0,
      shrineUsed: false,
      rewardSpawned: false,
    };
    rooms.push(room);

    // Carve clean tactical pillars + corner wooden crates inside Combat & Boss rooms
    if (type === 'combat') {
      const pattern = rng.int(0, 2);
      if (pattern === 0) {
        // 4 corner pillars
        const coords = [
          [tx0 + 3, ty0 + 3],
          [tx1 - 3, ty0 + 3],
          [tx0 + 3, ty1 - 3],
          [tx1 - 3, ty1 - 3],
        ];
        for (const [px, py] of coords) grid.set(px, py, TileType.PILLAR);
      } else if (pattern === 1) {
        // Twin central columns
        const midY = Math.floor((ty0 + ty1) / 2);
        grid.set(tx0 + 4, midY, TileType.PILLAR);
        grid.set(tx1 - 4, midY, TileType.PILLAR);
      }
      // 2 wooden supply crates near corners
      crateSpawns.push({ roomId: room.id, x: (tx0 + 1.5) * TILE_SIZE, y: (ty0 + 1.5) * TILE_SIZE });
      crateSpawns.push({ roomId: room.id, x: (tx1 - 0.5) * TILE_SIZE, y: (ty1 - 0.5) * TILE_SIZE });
    } else if (type === 'boss') {
      // 4 spacious arena pillars well away from doorway & center
      const coords = [
        [tx0 + 4, ty0 + 3],
        [tx1 - 4, ty0 + 3],
        [tx0 + 4, ty1 - 3],
        [tx1 - 4, ty1 - 3],
      ];
      for (const [px, py] of coords) grid.set(px, py, TileType.PILLAR);
      crateSpawns.push({ roomId: room.id, x: (tx0 + 1.5) * TILE_SIZE, y: (ty0 + 1.5) * TILE_SIZE });
      crateSpawns.push({ roomId: room.id, x: (tx1 - 0.5) * TILE_SIZE, y: (ty0 + 1.5) * TILE_SIZE });
      crateSpawns.push({ roomId: room.id, x: (tx0 + 1.5) * TILE_SIZE, y: (ty1 - 0.5) * TILE_SIZE });
      crateSpawns.push({ roomId: room.id, x: (tx1 - 0.5) * TILE_SIZE, y: (ty1 - 0.5) * TILE_SIZE });
    }

    // Wall torches on top wall of each room
    torches.push({ x: (tx0 + 2.5) * TILE_SIZE, y: (ty0 - 0.45) * TILE_SIZE });
    torches.push({ x: (tx1 - 1.5) * TILE_SIZE, y: (ty0 - 0.45) * TILE_SIZE });
  }

  // 4. Carve 4-tile wide seamless stone corridors between connected rooms & record room gate tiles!
  const carvedPairs = new Set<string>();
  for (const room of rooms) {
    for (const nbId of room.neighbors) {
      const a = Math.min(room.id, nbId);
      const b = Math.max(room.id, nbId);
      const pairKey = `${a}-${b}`;
      if (carvedPairs.has(pairKey)) continue;
      carvedPairs.add(pairKey);

      const rA = rooms[a];
      const rB = rooms[b];

      if (rA.gy === rB.gy) {
        // Horizontal corridor
        const leftR = rA.gx < rB.gx ? rA : rB;
        const rightR = rA.gx < rB.gx ? rB : rA;
        const midY = Math.floor((leftR.ty0 + leftR.ty1) / 2);
        for (let tx = leftR.tx1 + 1; tx <= rightR.tx0 - 1; tx++) {
          for (let dy = -1; dy <= 2; dy++) {
            grid.set(tx, midY + dy, TileType.FLOOR);
          }
        }
        // Record door gate tiles just outside each room interior
        for (let dy = -1; dy <= 2; dy++) {
          leftR.gateTiles.push({ tx: leftR.tx1 + 1, ty: midY + dy });
          rightR.gateTiles.push({ tx: rightR.tx0 - 1, ty: midY + dy });
        }
      } else {
        // Vertical corridor
        const topR = rA.gy < rB.gy ? rA : rB;
        const botR = rA.gy < rB.gy ? rB : rA;
        const midX = Math.floor((topR.tx0 + topR.tx1) / 2);
        for (let ty = topR.ty1 + 1; ty <= botR.ty0 - 1; ty++) {
          for (let dx = -1; dx <= 2; dx++) {
            grid.set(midX + dx, ty, TileType.FLOOR);
          }
        }
        for (let dx = -1; dx <= 2; dx++) {
          topR.gateTiles.push({ tx: midX + dx, ty: topR.ty1 + 1 });
          botR.gateTiles.push({ tx: midX + dx, ty: botR.ty0 - 1 });
        }
      }
    }
  }

  // 5. Surround every FLOOR tile with crisp STONE WALL tiles (1-tile border + 2-tile top masonry depth)
  for (let ty = 1; ty < totalRows - 1; ty++) {
    for (let tx = 1; tx < totalCols - 1; tx++) {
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

  return {
    floorIndex,
    biome,
    seed,
    grid,
    rooms,
    startRoomId: 0,
    bossRoomId: bossId,
    torches,
    crateSpawns,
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
