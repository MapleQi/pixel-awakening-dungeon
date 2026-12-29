export type EnemyBrainType =
  | 'paper_imp'
  | 'ink_spitter'
  | 'bookshelf_guard'
  | 'mini_boss_catalog'
  | 'boss_grimoire'
  | 'acid_slime' | 'lab_apprentice' | 'volatile_flask' | 'lab_buffer' | 'alchemy_golem' | 'lab_supervisor' | 'boss_reactor';

export interface EnemyDef {
  id: string;
  name: string;
  spriteKey: string;
  brain: EnemyBrainType;
  hp: number;
  /** Optional Arcane Ward stagger bar for Bosses */
  wardMax?: number;
  speed: number;
  damage: number;
  /** Secondary skill damage (e.g., Mini-Boss whirlwind = 12) */
  skillDamage?: number;
  fireRate?: number;
  radius: number;
  xp: number;
  /** Inclusive credit range, material chance, minimum and maximum quantity. */
  loot: readonly [number, number, number, number, number];
  scale: number;
  isElite?: boolean;
  isMiniBoss?: boolean;
  isBoss?: boolean;
  bulletColor?: number;
}

/**
 * Chapter 1 Old Library Benchmark Monster Roster & Exact Baseline Stats:
 * - 纸页小鬼: HP 60, ATK 20, melee swarm
 * - 墨水喷吐者: HP 45, Ink Bolt 35, 2.0s interval, ranged
 * - 书架守卫: HP 300, Slam 50, elite with red-circle telegraph
 * - 小 Boss 目录管理员: HP 1200, ATK 15, summons 3 imps / 15s (max 6), <=50% HP unlocks Paper Whirlwind ring (dmg 12)
 * - 大 Boss 未完结古籍魔导书: HP 2500, 3 phases, all skills >= 0.8s windup + red-circle telegraph
 */
export const ENEMIES: Record<string, EnemyDef> = {
  paper_imp: {
    id: 'paper_imp',
    name: '纸页小鬼',
    spriteKey: 'paper_imp',
    brain: 'paper_imp',
    hp: 60,
    speed: 132,
    damage: 20,
    radius: 16,
    xp: 12,
    loot: [6, 9, 0.4, 1, 1],
    scale: 1.45,
  },
  ink_spitter: {
    id: 'ink_spitter',
    name: '墨水喷吐者',
    spriteKey: 'ink_spitter',
    brain: 'ink_spitter',
    hp: 45,
    speed: 92,
    damage: 35,
    fireRate: 2.0,
    radius: 17,
    xp: 16,
    loot: [8, 11, 0.5, 1, 1],
    scale: 1.5,
    bulletColor: 0x4f46e5,
  },
  bookshelf_guard: {
    id: 'bookshelf_guard',
    name: '书架守卫',
    spriteKey: 'bookshelf_guard',
    brain: 'bookshelf_guard',
    hp: 300,
    speed: 88,
    damage: 50,
    skillDamage: 50,
    radius: 23,
    xp: 35,
    loot: [45, 60, 1, 3, 4],
    scale: 1.75,
    isElite: true,
    bulletColor: 0xf97316,
  },
  mini_boss_catalog: {
    id: 'mini_boss_catalog',
    name: '失控的目录管理员',
    spriteKey: 'mini_boss_catalog',
    brain: 'mini_boss_catalog',
    hp: 1200,
    wardMax: 90,
    speed: 96,
    damage: 15,
    skillDamage: 12,
    radius: 34,
    xp: 120,
    loot: [90, 90, 1, 5, 5],
    scale: 1.85,
    isMiniBoss: true,
    isBoss: true,
    bulletColor: 0x38bdf8,
  },
  boss_grimoire: {
    id: 'boss_grimoire',
    name: '未完结古籍魔导书',
    spriteKey: 'boss_grimoire',
    brain: 'boss_grimoire',
    hp: 2500,
    wardMax: 130,
    speed: 98,
    damage: 15,
    skillDamage: 18,
    radius: 42,
    xp: 260,
    loot: [150, 150, 1, 6, 6],
    scale: 2.0,
    isBoss: true,
    bulletColor: 0x6366f1,
  },
  acid_slime: {
    id: 'acid_slime', brain: 'acid_slime', spriteKey: 'acid_slime', name: '酸液史莱姆',
    hp: 130, damage: 45, speed: 120, radius: 16, scale: 1.45, xp: 12, loot: [12,18,0.4,1,1],
  },
  lab_apprentice: {
    id: 'lab_apprentice', brain: 'lab_apprentice', spriteKey: 'lab_apprentice', name: '失控药剂学徒',
    hp: 100, damage: 45, speed: 100, radius: 16, scale: 1.55, xp: 16, loot: [16,22,0.5,1,1],
  },
  volatile_flask: {
    id: 'volatile_flask', brain: 'volatile_flask', spriteKey: 'volatile_flask', name: '爆裂药剂瓶',
    hp: 80, damage: 110, speed: 174, radius: 14, scale: 1.25, xp: 12, loot: [14,20,0.5,1,1],
  },
  lab_buffer: {
    id: 'lab_buffer', brain: 'lab_buffer', spriteKey: 'lab_buffer', name: '强化药剂师',
    hp: 90, damage: 0, speed: 98, radius: 16, scale: 1.55, xp: 16, loot: [22,28,1,1,1],
  },
  alchemy_golem: {
    id: 'alchemy_golem', brain: 'alchemy_golem', spriteKey: 'alchemy_golem', name: '炼金傀儡',
    hp: 660, damage: 110, skillDamage: 55, speed: 84, radius: 23, scale: 1.95, xp: 35, isElite: true, loot: [90,120,1,3,4],
  },
  lab_supervisor: {
    id: 'lab_supervisor', brain: 'lab_supervisor', spriteKey: 'lab_supervisor', name: '失控的实验主管',
    hp: 2600, damage: 45, speed: 115, radius: 25, scale: 1.9, xp: 120, isBoss: true, isMiniBoss: true, loot: [180,180,1,5,5],
  },
  boss_reactor: {
    id: 'boss_reactor', brain: 'boss_reactor', spriteKey: 'boss_reactor', name: '母液核心',
    hp: 5500, damage: 110, skillDamage: 45, speed: 0, radius: 67, scale: 3, xp: 260, isBoss: true, loot: [300,300,1,6,6],
  },
};
