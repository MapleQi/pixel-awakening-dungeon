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
    hp: 62,
    speed: 146,
    damage: 14,
    radius: 17,
    xp: 16,
    credits: 8,
    scale: 1.5,
  },
  ink_slime: {
    id: 'ink_slime',
    name: '墨水史莱姆',
    spriteKey: 'ink_slime',
    brain: 'archer',
    hp: 76,
    speed: 102,
    damage: 15,
    radius: 18,
    xp: 20,
    credits: 10,
    scale: 1.55,
    bulletColor: 0x6366f1,
  },
  type_golem: {
    id: 'type_golem',
    name: '失控活字机',
    spriteKey: 'type_golem',
    brain: 'charger',
    hp: 118,
    speed: 98,
    damage: 21,
    radius: 21,
    xp: 28,
    credits: 14,
    scale: 1.65,
  },

  // Ch.2 Alchemy Lab
  flask_imp: {
    id: 'flask_imp',
    name: '沸腾烧瓶怪',
    spriteKey: 'flask_imp',
    brain: 'bomber',
    hp: 84,
    speed: 152,
    damage: 22,
    radius: 17,
    xp: 24,
    credits: 13,
    scale: 1.55,
  },
  coil_sentinel: {
    id: 'coil_sentinel',
    name: '漏电线圈魔偶',
    spriteKey: 'coil_sentinel',
    brain: 'mage',
    hp: 105,
    speed: 88,
    damage: 20,
    radius: 19,
    xp: 30,
    credits: 16,
    scale: 1.65,
    bulletColor: 0xc084fc,
  },
  condenser: {
    id: 'condenser',
    name: '酸雾冷凝器',
    spriteKey: 'condenser',
    brain: 'archer',
    hp: 135,
    speed: 82,
    damage: 21,
    radius: 21,
    xp: 32,
    credits: 18,
    scale: 1.68,
    bulletColor: 0x34d399,
  },

  // Ch.3 Arcane Gym
  ball_turret: {
    id: 'ball_turret',
    name: '狂暴发球机',
    spriteKey: 'ball_turret',
    brain: 'archer',
    hp: 120,
    speed: 96,
    damage: 23,
    radius: 19,
    xp: 36,
    credits: 20,
    scale: 1.65,
    bulletColor: 0xfacc15,
  },
  dumbbell_golem: {
    id: 'dumbbell_golem',
    name: '重力哑铃构装体',
    spriteKey: 'dumbbell_golem',
    brain: 'charger',
    hp: 185,
    speed: 108,
    damage: 28,
    radius: 24,
    xp: 45,
    credits: 24,
    scale: 1.78,
  },

  // Ch.4 Star Clocktower
  hourglass_wraith: {
    id: 'hourglass_wraith',
    name: '时间沙漏灵',
    spriteKey: 'hourglass_wraith',
    brain: 'mage',
    hp: 165,
    speed: 112,
    damage: 27,
    radius: 20,
    xp: 52,
    credits: 28,
    scale: 1.72,
    bulletColor: 0xfde047,
  },

  // ==================== 4 ACADEMY CHAPTER BOSSES ====================
  boss_grimoire: {
    id: 'boss_grimoire',
    name: '未完结古籍魔导书',
    spriteKey: 'boss_grimoire',
    brain: 'boss_grimoire',
    hp: 980,
    speed: 104,
    damage: 26,
    radius: 40,
    xp: 160,
    credits: 95,
    scale: 1.85,
    isBoss: true,
    bulletColor: 0x38bdf8,
  },
  boss_reactor: {
    id: 'boss_reactor',
    name: '过载反应釜巨像',
    spriteKey: 'boss_reactor',
    brain: 'boss_reactor',
    hp: 1450,
    speed: 92,
    damage: 32,
    radius: 44,
    xp: 260,
    credits: 160,
    scale: 1.92,
    isBoss: true,
    bulletColor: 0x34d399,
  },
  boss_coach: {
    id: 'boss_coach',
    name: '铁血体测构装体',
    spriteKey: 'boss_coach',
    brain: 'boss_coach',
    hp: 2050,
    speed: 118,
    damage: 36,
    radius: 45,
    xp: 380,
    credits: 240,
    scale: 1.96,
    isBoss: true,
    bulletColor: 0xf97316,
  },
  boss_clock: {
    id: 'boss_clock',
    name: '终审时之钟魔',
    spriteKey: 'boss_clock',
    brain: 'boss_clock',
    hp: 2900,
    speed: 112,
    damage: 42,
    radius: 48,
    xp: 580,
    credits: 390,
    scale: 2.08,
    isBoss: true,
    bulletColor: 0xfde047,
  },
};
