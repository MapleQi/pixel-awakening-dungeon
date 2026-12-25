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
  baseAttackInterval: 0.28,
  baseStats: {
    maxHp: 150,
    moveSpeed: 285,
    damage: 16,
    attackSpeed: 1.0,
    critChance: 0.12,
    critMult: 1.65,
    armor: 0.04,
    lifesteal: 0,
    dashCd: 2.0,
    projectileSpeed: 840,
    scale: 1.65,
  },
};
