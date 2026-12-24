export type EnemyBrainId =
  | 'chaser'
  | 'archer'
  | 'mage'
  | 'charger'
  | 'bomber'
  | 'boss_cannon'
  | 'boss_necro'
  | 'boss_dragon';

export interface EnemyDef {
  id: string;
  name: string;
  spriteKey: string;
  isBoss?: boolean;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  scale: number;
  xp: number;
  brain: EnemyBrainId;
  fireRate?: number;
  projSpeed?: number;
  color: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  slime: {
    id: 'slime',
    name: '史莱姆',
    spriteKey: 'slime',
    hp: 38,
    speed: 105,
    damage: 8,
    radius: 17,
    scale: 2.7,
    xp: 14,
    brain: 'chaser',
    color: 0x42eb6f,
  },
  goblin: {
    id: 'goblin',
    name: '哥布林弩手',
    spriteKey: 'goblin',
    hp: 50,
    speed: 122,
    damage: 10,
    radius: 16,
    scale: 2.8,
    xp: 18,
    brain: 'archer',
    fireRate: 2.1,
    projSpeed: 365,
    color: 0x67cf48,
  },
  skeleton: {
    id: 'skeleton',
    name: '骷髅剑士',
    spriteKey: 'skeleton',
    hp: 72,
    speed: 116,
    damage: 11,
    radius: 18,
    scale: 2.9,
    xp: 20,
    brain: 'chaser',
    color: 0xeef3fc,
  },
  imp: {
    id: 'imp',
    name: '爆裂火灵',
    spriteKey: 'imp',
    hp: 46,
    speed: 168,
    damage: 18,
    radius: 16,
    scale: 2.7,
    xp: 22,
    brain: 'bomber',
    color: 0xff5722,
  },
  mage: {
    id: 'mage',
    name: '虚空法师',
    spriteKey: 'mage',
    hp: 74,
    speed: 96,
    damage: 12,
    radius: 17,
    scale: 2.9,
    xp: 25,
    brain: 'mage',
    fireRate: 2.4,
    projSpeed: 315,
    color: 0xb875ff,
  },
  minotaur: {
    id: 'minotaur',
    name: '狂暴牛头怪',
    spriteKey: 'minotaur',
    hp: 175,
    speed: 114,
    damage: 18,
    radius: 23,
    scale: 3.3,
    xp: 50,
    brain: 'charger',
    color: 0xc96f43,
  },
  boss_cannon: {
    id: 'boss_cannon',
    name: '哥布林重炮王',
    spriteKey: 'boss_cannon',
    isBoss: true,
    hp: 1450,
    speed: 112,
    damage: 16,
    radius: 40,
    scale: 4.0,
    xp: 180,
    brain: 'boss_cannon',
    color: 0xff9f2e,
  },
  boss_necro: {
    id: 'boss_necro',
    name: '骸骨死灵领主',
    spriteKey: 'boss_necro',
    isBoss: true,
    hp: 3100,
    speed: 105,
    damage: 19,
    radius: 40,
    scale: 4.1,
    xp: 260,
    brain: 'boss_necro',
    color: 0xa855f7,
  },
  boss_dragon: {
    id: 'boss_dragon',
    name: '炼狱红龙',
    spriteKey: 'boss_dragon',
    isBoss: true,
    hp: 6500,
    speed: 124,
    damage: 22,
    radius: 48,
    scale: 4.6,
    xp: 420,
    brain: 'boss_dragon',
    color: 0xff384b,
  },
};
