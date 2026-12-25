/**
 * Layered RPG/Roguelike Stat Pipeline:
 * Final = (Base + FlatSum) * (1 + PctSum) * MoreProduct + PostConvert
 * Supports explicit cap/uncap rules (e.g. Gatling uncapping attackSpeed).
 */
export type StatKey =
  | 'maxHp'
  | 'moveSpeed'
  | 'damage'
  | 'attackSpeed'
  | 'critChance'
  | 'critMult'
  | 'armor'
  | 'lifesteal'
  | 'dashCd'
  | 'projectileSpeed'
  | 'scale';

export interface StatModifier {
  id: string;
  sourceId: string;
  stat: StatKey;
  kind: 'flat' | 'pct' | 'more';
  value: number;
}

export interface StatConvertRule {
  id: string;
  sourceId: string;
  from: StatKey;
  to: StatKey;
  ratio: number;
}

const DEFAULT_CAPS: Partial<Record<StatKey, { min: number; max: number }>> = {
  maxHp: { min: 20, max: 99999 },
  moveSpeed: { min: 80, max: 620 },
  damage: { min: 1, max: 99999 },
  attackSpeed: { min: 0.2, max: 2.6 },
  critChance: { min: 0, max: 0.95 },
  critMult: { min: 1.0, max: 8.0 },
  armor: { min: 0, max: 0.78 },
  lifesteal: { min: 0, max: 1.5 },
  dashCd: { min: 0.45, max: 10 },
  projectileSpeed: { min: 220, max: 1800 },
  scale: { min: 1.8, max: 5.5 },
};

export class StatPipeline {
  private readonly bases = new Map<StatKey, number>();
  private readonly modifiers: StatModifier[] = [];
  private readonly converts: StatConvertRule[] = [];
  private readonly uncapped = new Set<StatKey>();
  private readonly cache = new Map<StatKey, number>();
  private dirty = true;

  constructor(baseStats: Record<StatKey, number>) {
    for (const k of Object.keys(baseStats) as StatKey[]) {
      this.bases.set(k, baseStats[k]);
    }
  }

  setBase(stat: StatKey, val: number): void {
    this.bases.set(stat, val);
    this.dirty = true;
  }

  addModifier(mod: StatModifier): void {
    const idx = this.modifiers.findIndex((m) => m.id === mod.id);
    if (idx >= 0) this.modifiers[idx] = mod;
    else this.modifiers.push(mod);
    this.dirty = true;
  }

  addConvert(rule: StatConvertRule): void {
    const idx = this.converts.findIndex((c) => c.id === rule.id);
    if (idx >= 0) this.converts[idx] = rule;
    else this.converts.push(rule);
    this.dirty = true;
  }

  setUncapped(stat: StatKey, flag: boolean): void {
    if (flag) this.uncapped.add(stat);
    else this.uncapped.delete(stat);
    this.dirty = true;
  }

  removeBySource(sourceId: string): void {
    for (let i = this.modifiers.length - 1; i >= 0; i--) {
      if (this.modifiers[i].sourceId === sourceId) this.modifiers.splice(i, 1);
    }
    for (let i = this.converts.length - 1; i >= 0; i--) {
      if (this.converts[i].sourceId === sourceId) this.converts.splice(i, 1);
    }
    this.dirty = true;
  }

  private recompute(): void {
    this.cache.clear();
    // Pass 1: primary stats
    for (const [stat, base] of this.bases.entries()) {
      let flat = 0;
      let pct = 0;
      let more = 1;
      for (let i = 0; i < this.modifiers.length; i++) {
        const m = this.modifiers[i];
        if (m.stat !== stat) continue;
        if (m.kind === 'flat') flat += m.value;
        else if (m.kind === 'pct') pct += m.value;
        else if (m.kind === 'more') more *= m.value;
      }
      let val = (base + flat) * Math.max(0.1, 1 + pct) * more;
      this.cache.set(stat, val);
    }

    // Pass 2: cross-stat conversions (e.g. maxHp -> damage)
    for (let i = 0; i < this.converts.length; i++) {
      const c = this.converts[i];
      const srcVal = this.cache.get(c.from) ?? 0;
      const cur = this.cache.get(c.to) ?? 0;
      this.cache.set(c.to, cur + srcVal * c.ratio);
    }

    // Pass 3: caps (unless explicitly uncapped!)
    for (const [stat, val] of this.cache.entries()) {
      const cap = DEFAULT_CAPS[stat];
      if (!cap) continue;
      let clamped = Math.max(cap.min, val);
      if (!this.uncapped.has(stat)) {
        clamped = Math.min(cap.max, clamped);
      } else {
        // Hard sanity ceiling even when uncapped
        clamped = Math.min(cap.max * 4, clamped);
      }
      this.cache.set(stat, clamped);
    }
    this.dirty = false;
  }

  get(stat: StatKey): number {
    if (this.dirty) this.recompute();
    return this.cache.get(stat) ?? 0;
  }

  snapshot(): Record<StatKey, number> {
    if (this.dirty) this.recompute();
    const out = {} as Record<StatKey, number>;
    for (const [k, v] of this.cache.entries()) {
      out[k] = v;
    }
    return out;
  }
}
