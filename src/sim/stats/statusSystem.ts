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

  apply(kind: StatusKind, duration: number, power = 0, maxStacks = 5): void {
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
        tickTimer: 0.4,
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

  update(dt: number, onBurnTick?: (dmg: number) => void): void {
    for (const [kind, st] of this.statuses.entries()) {
      st.remaining -= dt;
      if (kind === 'burn' && onBurnTick) {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 0.45;
          onBurnTick(st.power * st.stacks);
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
