import { StatKey } from '../sim/stats/statPipeline';

export interface BaseHeroDef {
  id: string;
  name: string;
  spriteKey: string;
  baseStats: Record<StatKey, number>;
  maxMana: number;
  manaRegenPerSec: number;
}

/**
 * Base hero stats tuned so a Lv.1 recruit wearing the full T1 +0 starter set
 * (head +15, body +30, legs +20, feet +15, accessory +10 = +90 HP)
 * has EXACTLY 200 Max HP, and exact weapon damage (Sword 30 / Gun 12 / Staff 55).
 */
export const BASE_HERO: BaseHeroDef = {
  id: 'student',
  name: '星辉见习生',
  spriteKey: 'student',
  maxMana: 100,
  manaRegenPerSec: 10,
  baseStats: {
    maxHp: 110,
    moveSpeed: 265,
    damage: 0,
    attackSpeed: 1.0,
    critChance: 0.05,
    critMult: 1.5,
    armor: 0,
    lifesteal: 0,
    dashCd: 2.0,
    projectileSpeed: 760,
    scale: 1.65,
  },
};
