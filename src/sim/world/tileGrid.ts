export const TILE_SIZE = 40;

export const enum TileType {
  VOID = 0,
  FLOOR = 1,
  WALL = 2,
  PILLAR = 3,
  GATE = 4,
  BOOKSHELF = 5,
}

export interface CircleBody {
  x: number;
  y: number;
  radius: number;
}

/**
 * Compact Uint8Array tilemap for O(1) wall, pillar, bookshelf, and gate collision.
 */
export class TileGrid {
  readonly cols: number;
  readonly rows: number;
  readonly data: Uint8Array;

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.data = new Uint8Array(cols * rows);
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.cols && ty < this.rows;
  }

  get(tx: number, ty: number): TileType {
    if (!this.inBounds(tx, ty)) return TileType.WALL;
    return this.data[ty * this.cols + tx] as TileType;
  }

  set(tx: number, ty: number, val: TileType): void {
    if (!this.inBounds(tx, ty)) return;
    this.data[ty * this.cols + tx] = val;
  }

  isSolidTile(tx: number, ty: number): boolean {
    const t = this.get(tx, ty);
    return (
      t === TileType.VOID ||
      t === TileType.WALL ||
      t === TileType.PILLAR ||
      t === TileType.GATE ||
      t === TileType.BOOKSHELF
    );
  }

  isSolidWorld(wx: number, wy: number): boolean {
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);
    return this.isSolidTile(tx, ty);
  }

  isSolidAtWorld(wx: number, wy: number): boolean {
    return this.isSolidWorld(wx, wy);
  }

  resolveCircleMove(x: number, y: number, dx: number, dy: number, radius: number): { x: number; y: number } {
    const body = { x: x + dx, y: y + dy, radius };
    this.resolveCircle(body);
    return { x: body.x, y: body.y };
  }

  /**
   * Smooth circle-vs-tilemap sliding resolution (zero tunneling, handles corners cleanly).
   */
  resolveCircle(body: CircleBody): boolean {
    let hit = false;
    const r = body.radius;
    const minTx = Math.floor((body.x - r) / TILE_SIZE) - 1;
    const maxTx = Math.floor((body.x + r) / TILE_SIZE) + 1;
    const minTy = Math.floor((body.y - r) / TILE_SIZE) - 1;
    const maxTy = Math.floor((body.y + r) / TILE_SIZE) + 1;

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.isSolidTile(tx, ty)) continue;
        const rx = tx * TILE_SIZE;
        const ry = ty * TILE_SIZE;
        const cx = Math.max(rx, Math.min(body.x, rx + TILE_SIZE));
        const cy = Math.max(ry, Math.min(body.y, ry + TILE_SIZE));
        const dx = body.x - cx;
        const dy = body.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          hit = true;
          const d = Math.sqrt(d2);
          if (d > 0.0001) {
            const push = r - d;
            body.x += (dx / d) * push;
            body.y += (dy / d) * push;
          } else {
            const left = body.x - rx;
            const right = rx + TILE_SIZE - body.x;
            const top = body.y - ry;
            const bottom = ry + TILE_SIZE - body.y;
            const m = Math.min(left, right, top, bottom);
            if (m === left) body.x = rx - r;
            else if (m === right) body.x = rx + TILE_SIZE + r;
            else if (m === top) body.y = ry - r;
            else body.y = ry + TILE_SIZE + r;
          }
        }
      }
    }
    return hit;
  }

  get worldWidth(): number {
    return this.cols * TILE_SIZE;
  }

  get worldHeight(): number {
    return this.rows * TILE_SIZE;
  }
}
