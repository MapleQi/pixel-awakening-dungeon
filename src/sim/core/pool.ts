/**
 * Zero-GC fixed-style Object Pool with O(1) swap-remove active list for projectiles & effects.
 */
export interface Poolable {
  active: boolean;
}

export class ObjectPool<T extends Poolable> {
  readonly activeList: T[] = [];
  private readonly freeList: T[] = [];
  private readonly factory: () => T;
  private readonly maxCapacity: number;

  constructor(factory: () => T, prewarm = 64, maxCapacity = 2048) {
    this.factory = factory;
    this.maxCapacity = maxCapacity;
    for (let i = 0; i < prewarm; i++) {
      const item = factory();
      item.active = false;
      this.freeList.push(item);
    }
  }

  acquire(): T {
    let item = this.freeList.pop();
    if (!item) {
      if (this.activeList.length >= this.maxCapacity) {
        // Recycle oldest active projectile if hard cap reached
        item = this.activeList.shift()!;
      } else {
        item = this.factory();
      }
    }
    item.active = true;
    this.activeList.push(item);
    return item;
  }

  releaseAt(index: number): void {
    const lastIdx = this.activeList.length - 1;
    if (index < 0 || index > lastIdx) return;
    const item = this.activeList[index];
    item.active = false;
    if (index !== lastIdx) {
      this.activeList[index] = this.activeList[lastIdx];
    }
    this.activeList.pop();
    this.freeList.push(item);
  }

  release(item: T): void {
    if (!item.active) return;
    const idx = this.activeList.indexOf(item);
    if (idx >= 0) this.releaseAt(idx);
  }

  releaseAll(): void {
    while (this.activeList.length > 0) {
      const it = this.activeList.pop()!;
      it.active = false;
      this.freeList.push(it);
    }
  }

  clear(): void {
    this.releaseAll();
  }

  forEachActive(fn: (item: T) => void): void {
    for (let i = 0; i < this.activeList.length; i++) {
      fn(this.activeList[i]);
    }
  }

  get activeCount(): number {
    return this.activeList.length;
  }
}
