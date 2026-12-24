/**
 * O(1) Spatial Hash Grid with zero-allocation stamp deduplication.
 */
export interface SpatialEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  _queryStamp?: number;
}

export class SpatialHash<T extends SpatialEntity> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets = new Map<number, T[]>();
  private stamp = 1;

  constructor(cellSize = 96) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  private hashKey(cx: number, cy: number): number {
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  clear(): void {
    for (const arr of this.buckets.values()) {
      arr.length = 0;
    }
  }

  insert(entity: T): void {
    const minX = Math.floor((entity.x - entity.radius) * this.invCellSize);
    const maxX = Math.floor((entity.x + entity.radius) * this.invCellSize);
    const minY = Math.floor((entity.y - entity.radius) * this.invCellSize);
    const maxY = Math.floor((entity.y + entity.radius) * this.invCellSize);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.hashKey(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(entity);
      }
    }
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const curStamp = ++this.stamp;
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(this.hashKey(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (item._queryStamp === curStamp) continue;
          item._queryStamp = curStamp;
          const dx = item.x - x;
          const dy = item.y - y;
          const rr = radius + item.radius;
          if (dx * dx + dy * dy <= rr * rr) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}
