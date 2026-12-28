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

const DEFAULT_CAPS: Partial<Record<StatKey, { min: number; max: number; uncapMax?: number }>> = {
  maxHp: { min: 40, max: 12000 },
  moveSpeed: { min: 110, max: 390 }, // Base 260 -> +50% hard cap = 390
  damage: { min: 1, max: 12000 },
  attackSpeed: { min: 0.25, max: 1.5, uncapMax: 3.0 }, // +50% hard cap = 1.50
  critChance: { min: 0, max: 0.8 }, // 80% hard cap
  critMult: { min: 1.1, max: 4.0 },
  armor: { min: 0, max: 900 },
  lifesteal: { min: 0, max: 0.18 },
  dashCd: { min: 1.5, max: 8 },
  projectileSpeed: { min: 220, max: 1600 },
  scale: { min: 1.4, max: 3.5 },
};

/**
 * Hyperbolic diminishing-returns Armor mitigation (hard cap 65%).
 * Replaces flat percentage stacking so heavy VIT builds feel tanky without invulnerability.
 */
export function computeArmorMitigation(armorRating: number, enemyTier = 1): number {
  const safeArmor = Math.max(0, armorRating);
  const denom = safeArmor + 120 + Math.max(1, enemyTier) * 45;
  return Math.min(0.65, safeArmor / denom);
}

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
        // Explicit sanity ceiling when uncapped (e.g. Overclock lifts attackSpeed 2.2 -> 3.2)
        clamped = Math.min(cap.uncapMax ?? cap.max * 1.6, clamped);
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
