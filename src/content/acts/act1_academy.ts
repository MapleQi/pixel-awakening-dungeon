import { BiomeId } from '../../sim/core/types';
import { ChapterDef, MaterialDef } from '../../sim/rpg/types';

export interface AcademyBiomeTheme {
  id: BiomeId;
  name: string;
  floorBase: number;
  floorAlt: number;
  floorAccent: number;
  wallTop: number;
  wallFront: number;
  wallHighlight: number;
  pillarColor: number;
  accentGlow: number;
  fogTint: number;
  torchColor: number;
}

export const ACADEMY_BIOMES: Record<BiomeId, AcademyBiomeTheme> = {
  library_cellar: {
    id: 'library_cellar',
    name: '旧书库',
    floorBase: 0x3b2c22,
    floorAlt: 0x463529,
    floorAccent: 0x2c2018,
    wallTop: 0x1b120d,
    wallFront: 0x5c3d29,
    wallHighlight: 0x916442,
    pillarColor: 0x6e4a31,
    accentGlow: 0xd9a441,
    fogTint: 0x160e09,
    torchColor: 0xf6c968,
  },
  alchemy_lab: {
    id: 'alchemy_lab',
    name: '炼金实验楼',
    floorBase: 0x202e2a,
    floorAlt: 0x273833,
    floorAccent: 0x16211e,
    wallTop: 0x101a18,
    wallFront: 0x365249,
    wallHighlight: 0x5c8a7b,
    pillarColor: 0x45695d,
    accentGlow: 0x4ade80,
    fogTint: 0x0c1412,
    torchColor: 0x6ee7b7,
  },
  arcane_gym: {
    id: 'arcane_gym',
    name: '结界体育馆（未开放）',
    floorBase: 0x4c3222,
    floorAlt: 0x593b28,
    floorAccent: 0x362217,
    wallTop: 0x21130d,
    wallFront: 0x733c2a,
    wallHighlight: 0xad6245,
    pillarColor: 0x874934,
    accentGlow: 0xf59e0b,
    fogTint: 0x1a0f0a,
    torchColor: 0xfbbf24,
  },
  star_clocktower: {
    id: 'star_clocktower',
    name: '星象钟楼终审厅（未开放）',
    floorBase: 0x211f36,
    floorAlt: 0x2a2745,
    floorAccent: 0x161426,
    wallTop: 0x110f1f,
    wallFront: 0x3f3766,
    wallHighlight: 0x8072b8,
    pillarColor: 0x544a85,
    accentGlow: 0xf1cf7a,
    fogTint: 0x0f0d1c,
    torchColor: 0xf6dc8d,
  },
};

/**
 * Chapter 1 Benchmark Materials:
 * - Common Enhancement Material (`mat_enhance`)
 * - 3 Categories of T1 Breakthrough Shards (Mini-Boss Floor 4): Weapon / Armor / Accessory
 * - 3 Categories of T1 Advancement Blueprints (Final Boss Floor 8): Weapon / Armor / Accessory
 */
export const MATERIALS: Record<string, MaterialDef> = {
  mat_enhance: {
    id: 'mat_enhance',
    name: '星辉强化材料',
    iconKey: 'icon_enhance_stone',
    rarity: 'uncommon',
    desc: '仅用于一阶装备；+1~+10 每次耗 1 个，+11~+20 每次耗 2 个。',
  },
  shard_weapon_t1: {
    id: 'shard_weapon_t1',
    name: '一阶武器强化碎片',
    iconKey: 'icon_core_ch1',
    rarity: 'rare',
    desc: '第 4 层小 Boss【目录管理员】掉落；武器 +10→+11 与 +15→+16 突破每次消耗 5 个。',
  },
  shard_armor_t1: {
    id: 'shard_armor_t1',
    name: '一阶防具强化碎片',
    iconKey: 'icon_mat_paper',
    rarity: 'rare',
    desc: '第 4 层小 Boss【目录管理员】掉落；头盔/胸甲/护腿/靴子通用，每次突破消耗 5 个。',
  },
  shard_accessory_t1: {
    id: 'shard_accessory_t1',
    name: '一阶饰品强化碎片',
    iconKey: 'icon_mat_crystal',
    rarity: 'rare',
    desc: '第 4 层小 Boss【目录管理员】掉落；饰品 +10→+11 与 +15→+16 突破每次消耗 5 个。',
  },
  blueprint_weapon_t1: {
    id: 'blueprint_weapon_t1',
    name: '一阶武器进阶图纸',
    iconKey: 'icon_ui_scroll',
    rarity: 'epic',
    desc: '第 8 层大 Boss【未完结古籍魔导书】掉落；武器满 +20 找巴伦进阶需消耗 5 张。',
  },
  blueprint_armor_t1: {
    id: 'blueprint_armor_t1',
    name: '一阶防具进阶图纸',
    iconKey: 'icon_mat_iron',
    rarity: 'epic',
    desc: '第 8 层大 Boss【未完结古籍魔导书】掉落；四件防具通用，每件进阶消耗 5 张（共 20 张）。',
  },
  blueprint_accessory_t1: {
    id: 'blueprint_accessory_t1',
    name: '一阶饰品进阶图纸',
    iconKey: 'icon_mat_stardust',
    rarity: 'epic',
    desc: '第 8 层大 Boss【未完结古籍魔导书】掉落；饰品满 +20 找巴伦进阶需消耗 5 张。',
  },
};

MATERIALS.mat_alchemy = {
  id: 'mat_alchemy', name: '炼金强化材料', iconKey: 'icon_enhance_stone', rarity: 'uncommon',
  desc: '炼金实验楼掉落，仅用于二阶装备强化。',
};
for (const item of Object.values(MATERIALS)) {
  if (!item.id.endsWith('_t1')) continue;
  const id = item.id.replace('_t1', '_t2');
  MATERIALS[id] = { ...item, id, name: item.name.replace('一阶', '二阶'),
    desc: id.startsWith('shard') ? '实验主管掉落。二阶每次突破消耗 6 个。' : '母液核心掉落。二阶进阶需 6 张。' };
}

export const ACT1_CHAPTERS: ChapterDef[] = [
  {
    index: 1,
    id: 'ch1',
    actId: 'academy',
    name: '第一章 · 旧书库',
    subtitle: '8 层线性书架迷廊：第 4 层目录管理员 · 第 8 层未完结古籍魔导书',
    biomeId: 'library_cellar',
    lockedPlaceholder: false,
    totalFloors: 8,
    miniBossFloor: 4,
    bossFloor: 8,
    miniBossId: 'mini_boss_catalog',
    miniBossName: '目录管理员',
    bossId: 'boss_grimoire',
    bossName: '未完结古籍魔导书',
    bossIntroLine: '“警告：未登记借阅者！书库封锁，禁止携卷离馆！”',
    dropSummary: '学分币 / 强化材料 / 三色双属性宝石 / 第4层强化碎片 / 第8层进阶图纸',
  },
  {
    index: 2,
    id: 'ch2',
    actId: 'academy',
    name: '第二章 · 炼金实验楼',
    subtitle: '实验室与蒸馏管道 · 第 4 层实验主管 · 第 8 层母液核心',
    biomeId: 'alchemy_lab', lockedPlaceholder: false,
    totalFloors: 8, miniBossFloor: 4, bossFloor: 8,
    miniBossId: 'lab_supervisor', miniBossName: '失控的实验主管',
    bossId: 'boss_reactor', bossName: '母液核心', bossIntroLine: '巨型反应釜室 · 母液核心',
    dropSummary: '炼金强化材料 / 1–2 级宝石 / 二阶强化碎片与进阶图纸',
  },
  {
    index: 3,
    id: 'ch3',
    actId: 'academy',
    name: '第三章 · 结界体育馆',
    subtitle: '敬请期待（暂未开放）',
    biomeId: 'arcane_gym',
    lockedPlaceholder: true,
    totalFloors: 8,
    miniBossFloor: 4,
    bossFloor: 8,
    miniBossId: 'mini_boss_catalog',
    miniBossName: '未开放',
    bossId: 'boss_coach',
    bossName: '铁血体测构装体',
    bossIntroLine: '“第三章尚未开放。”',
    dropSummary: '暂未开放',
  },
  {
    index: 4,
    id: 'ch4',
    actId: 'academy',
    name: '第四章 · 星象钟楼终审厅',
    subtitle: '敬请期待（暂未开放）',
    biomeId: 'star_clocktower',
    lockedPlaceholder: true,
    totalFloors: 8,
    miniBossFloor: 4,
    bossFloor: 8,
    miniBossId: 'mini_boss_catalog',
    miniBossName: '未开放',
    bossId: 'boss_clock',
    bossName: '终审时之钟魔',
    bossIntroLine: '“第四章尚未开放。”',
    dropSummary: '暂未开放',
  },
];

export function getChapterDef(index: number): ChapterDef {
  return ACT1_CHAPTERS.find((c) => c.index === index) ?? ACT1_CHAPTERS[0];
}
