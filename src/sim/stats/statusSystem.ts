export type StatusKind = 'stun' | 'burn' | 'shock' | 'vulnerable';

export interface ActiveStatus {
  kind: StatusKind;
  remaining: number;
  stacks: number;
  power: number;
  tickTimer: number;
}

export class StatusContainer {
  private readonly statuses = new Map<StatusKind, ActiveStatus>();

  apply(kind: StatusKind, duration: number, power = 0, maxStacks = 1): void {
    const existing = this.statuses.get(kind);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, duration);
      existing.stacks = Math.min(maxStacks, existing.stacks + 1);
      existing.power = Math.max(existing.power, power);
    } else {
      this.statuses.set(kind, {
        kind,
        remaining: duration,
        stacks: 1,
        power,
        tickTimer: 1.0,
      });
    }
  }

  has(kind: StatusKind): boolean {
    const s = this.statuses.get(kind);
    return !!s && s.remaining > 0;
  }

  get(kind: StatusKind): ActiveStatus | undefined {
    return this.statuses.get(kind);
  }

  /**
   * Advances active statuses.
   * For 'burn' (Sword flame ignite: 5 dmg/sec for 3s), ticks precisely every 1.0s
   * so a full 3.0s ignite reliably delivers 3 ticks (5 × 3 = 15 burn damage).
   */
  update(dt: number, onBurnTick?: (dmg: number) => void): void {
    for (const [kind, st] of this.statuses.entries()) {
      st.remaining -= dt;
      if (kind === 'burn' && onBurnTick) {
        st.tickTimer -= dt;
        while (st.tickTimer <= 0.0001) {
          st.tickTimer += 1.0;
          onBurnTick(st.power * st.stacks);
          if (st.remaining <= 0) break;
        }
      }
      if (st.remaining <= 0) {
        this.statuses.delete(kind);
      }
    }
  }

  clear(): void {
    this.statuses.clear();
  }
}
