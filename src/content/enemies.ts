export type EnemyBrainType =
  | 'chaser'
  | 'archer'
  | 'mage'
  | 'charger'
  | 'bomber'
  | 'boss_grimoire'
  | 'boss_reactor'
  | 'boss_coach'
  | 'boss_clock';

export interface EnemyDef {
  id: string;
  name: string;
  spriteKey: string;
  brain: EnemyBrainType;
  hp: number;
  /** Boss Arcane Ward (stagger bar). Shattering with Active Skills/Ultimates staggers & exposes Boss (+45% dmg)! */
  wardMax?: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  credits: number;
  scale: number;
  isBoss?: boolean;
  bulletColor?: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  // Ch.1 Old Library Cellar
  origami: {
    id: 'origami',
    name: '暴走折纸怪',
    spriteKey: 'origami',
    brain: 'chaser',
    hp: 78,
    speed: 146,
    damage: 14,
    radius: 17,
    xp: 15,
    credits: 7,
    scale: 1.5,
  },
  ink_slime: {
    id: 'ink_slime',
    name: '墨水史莱姆',
    spriteKey: 'ink_slime',
    brain: 'archer',
    hp: 96,
    speed: 102,
    damage: 15,
    radius: 18,
    xp: 19,
    credits: 9,
    scale: 1.55,
    bulletColor: 0x6366f1,
  },
  type_golem: {
    id: 'type_golem',
    name: '失控活字机',
    spriteKey: 'type_golem',
    brain: 'charger',
    hp: 152,
    speed: 98,
    damage: 21,
    radius: 21,
    xp: 26,
    credits: 12,
    scale: 1.65,
  },

  // Ch.2 Alchemy Lab
  flask_imp: {
    id: 'flask_imp',
    name: '沸腾烧瓶怪',
    spriteKey: 'flask_imp',
    brain: 'bomber',
    hp: 112,
    speed: 152,
    damage: 22,
    radius: 17,
    xp: 23,
    credits: 11,
    scale: 1.55,
  },
  coil_sentinel: {
    id: 'coil_sentinel',
    name: '漏电线圈魔偶',
    spriteKey: 'coil_sentinel',
    brain: 'mage',
    hp: 142,
    speed: 88,
    damage: 20,
    radius: 19,
    xp: 28,
    credits: 14,
    scale: 1.65,
    bulletColor: 0xc084fc,
  },
  condenser: {
    id: 'condenser',
    name: '酸雾冷凝器',
    spriteKey: 'condenser',
    brain: 'archer',
    hp: 178,
    speed: 82,
    damage: 21,
    radius: 21,
    xp: 31,
    credits: 15,
    scale: 1.68,
    bulletColor: 0x34d399,
  },

  // Ch.3 Arcane Gym
  ball_turret: {
    id: 'ball_turret',
    name: '狂暴发球机',
    spriteKey: 'ball_turret',
    brain: 'archer',
    hp: 162,
    speed: 96,
    damage: 23,
    radius: 19,
    xp: 34,
    credits: 17,
    scale: 1.65,
    bulletColor: 0xfacc15,
  },
  dumbbell_golem: {
    id: 'dumbbell_golem',
    name: '重力哑铃构装体',
    spriteKey: 'dumbbell_golem',
    brain: 'charger',
    hp: 248,
    speed: 108,
    damage: 28,
    radius: 24,
    xp: 42,
    credits: 20,
    scale: 1.78,
  },

  // Ch.4 Star Clocktower
  hourglass_wraith: {
    id: 'hourglass_wraith',
    name: '时间沙漏灵',
    spriteKey: 'hourglass_wraith',
    brain: 'mage',
    hp: 228,
    speed: 112,
    damage: 27,
    radius: 20,
    xp: 48,
    credits: 23,
    scale: 1.72,
    bulletColor: 0xfde047,
  },

  // ==================== 4 ACADEMY CHAPTER BOSSES (V5 Tactical 45-90s Fights + Arcane Ward!) ====================
  boss_grimoire: {
    id: 'boss_grimoire',
    name: '未完结古籍魔导书',
    spriteKey: 'boss_grimoire',
    brain: 'boss_grimoire',
    hp: 3400,
    wardMax: 100,
    speed: 104,
    damage: 25,
    radius: 42,
    xp: 170,
    credits: 85,
    scale: 1.85,
    isBoss: true,
    bulletColor: 0x38bdf8,
  },
  boss_reactor: {
    id: 'boss_reactor',
    name: '过载反应釜巨像',
    spriteKey: 'boss_reactor',
    brain: 'boss_reactor',
    hp: 5800,
    wardMax: 135,
    speed: 92,
    damage: 30,
    radius: 46,
    xp: 270,
    credits: 135,
    scale: 1.92,
    isBoss: true,
    bulletColor: 0x34d399,
  },
  boss_coach: {
    id: 'boss_coach',
    name: '铁血体测构装体',
    spriteKey: 'boss_coach',
    brain: 'boss_coach',
    hp: 9400,
    wardMax: 170,
    speed: 118,
    damage: 35,
    radius: 47,
    xp: 390,
    credits: 200,
    scale: 1.96,
    isBoss: true,
    bulletColor: 0xf97316,
  },
  boss_clock: {
    id: 'boss_clock',
    name: '终审时之钟魔',
    spriteKey: 'boss_clock',
    brain: 'boss_clock',
    hp: 15000,
    wardMax: 210,
    speed: 112,
    damage: 42,
    radius: 50,
    xp: 560,
    credits: 310,
    scale: 2.08,
    isBoss: true,
    bulletColor: 0xfde047,
  },
};
