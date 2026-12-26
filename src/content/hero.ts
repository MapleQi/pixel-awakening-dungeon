import { StatKey } from '../sim/stats/statPipeline';

export interface BaseHeroDef {
  id: string;
  name: string;
  spriteKey: string;
  baseStats: Record<StatKey, number>;
  baseAttackInterval: number;
}

export const BASE_HERO: BaseHeroDef = {
  id: 'student',
  name: '星辉见习生',
  spriteKey: 'student',
  baseAttackInterval: 0.29,
  baseStats: {
    maxHp: 145,
    moveSpeed: 280,
    damage: 14,
    attackSpeed: 1.0,
    critChance: 0.08,
    critMult: 1.55,
    armor: 14,
    lifesteal: 0,
    dashCd: 2.1,
    projectileSpeed: 840,
    scale: 1.65,
  },
};
