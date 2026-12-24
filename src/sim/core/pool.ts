/**
 * Zero-GC fixed-style Object Pool for projectiles, particles, pickups, and floating texts.
 */
export interface Poolable {
  active: boolean;
}

export class ObjectPool<T extends Poolable> {
  private readonly items: T[] = [];
  private readonly factory: () => T;
  private readonly maxCapacity: number;
  private activeCountCache = 0;

  constructor(factory: () => T, prewarm = 64, maxCapacity = 2048) {
    this.factory = factory;
    this.maxCapacity = maxCapacity;
    for (let i = 0; i < prewarm; i++) {
      const item = factory();
      item.active = false;
      this.items.push(item);
    }
  }

  acquire(): T | null {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) {
        this.items[i].active = true;
        this.activeCountCache++;
        return this.items[i];
      }
    }
    if (this.items.length >= this.maxCapacity) return null;
    const created = this.factory();
    created.active = true;
    this.items.push(created);
    this.activeCountCache++;
    return created;
  }

  release(item: T): void {
    if (!item.active) return;
    item.active = false;
    this.activeCountCache = Math.max(0, this.activeCountCache - 1);
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.activeCountCache = 0;
  }

  forEachActive(fn: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.active) fn(it);
    }
  }

  getRawArray(): readonly T[] {
    return this.items;
  }

  get activeCount(): number {
    return this.activeCountCache;
  }
}
