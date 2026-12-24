import { ShrineOption } from '../sim/core/types';
import { StatKey } from '../sim/stats/statPipeline';

export interface BaseHeroDef {
  id: string;
  name: string;
  spriteKey: string;
  baseStats: Record<StatKey, number>;
  baseAttackInterval: number;
}

export const BASE_HERO: BaseHeroDef = {
  id: 'knight',
  name: '地牢小骑士',
  spriteKey: 'knight',
  baseAttackInterval: 0.23,
  baseStats: {
    maxHp: 165,
    moveSpeed: 290,
    damage: 25,
    attackSpeed: 1.0,
    critChance: 0.18,
    critMult: 1.85,
    armor: 0.05,
    lifesteal: 0,
    dashCd: 2.1,
    projectileSpeed: 840,
    scale: 3.0,
  },
};

export const SHRINE_OPTIONS: ShrineOption[] = [
  {
    id: 'shrine_heal',
    title: '圣泉祈祷',
    desc: '立刻回复 100% 生命值，并获得 30% 最大生命护盾。',
    icon: '💚',
    kind: 'heal',
  },
  {
    id: 'shrine_sacrifice',
    title: '鲜血契约（赌狗必选）',
    desc: '献祭当前 30% 生命值（不会致死），立刻抽取 1 张高阶黄金/棱彩神卡！',
    icon: '🩸',
    kind: 'sacrifice_prismatic',
  },
  {
    id: 'shrine_empower',
    title: '战魂赐福',
    desc: '本局永久提升 +18% 攻击力、+10% 暴击率与 +25 最大生命。',
    icon: '⚔️',
    kind: 'upgrade_stats',
  },
];
