import { StatKey } from '../sim/stats/statPipeline';

export interface BaseHeroDef {
  id: string;
  name: string;
  spriteKey: string;
  baseStats: Record<StatKey, number>;
}

/**
 * Base hero stats tuned so a Lv.1 recruit wearing the full T1 +0 starter set
 * (head +20, body +45, legs +25 = +90 HP) has EXACTLY 200 Max HP,
 * base moveSpeed 260 (cap +50% = 390), dashCd exact 3.0s, and attackSpeed cap +50% (1.50).
 */
export const BASE_HERO: BaseHeroDef = {
  id: 'student',
  name: '星辉见习生',
  spriteKey: 'student',
  baseStats: {
    maxHp: 110,
    moveSpeed: 260,
    damage: 0,
    attackSpeed: 1.0,
    critChance: 0.05,
    critMult: 1.5,
    armor: 0,
    lifesteal: 0,
    dashCd: 3.0,
    projectileSpeed: 760,
    scale: 1.65,
  },
};
