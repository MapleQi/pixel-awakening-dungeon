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
    name: '旧书库地窖',
    floorBase: 0x26293d,
    floorAlt: 0x2c3048,
    floorAccent: 0x1e2031,
    wallTop: 0x161826,
    wallFront: 0x3b354f,
    wallHighlight: 0x5c537a,
    pillarColor: 0x474163,
    accentGlow: 0x38bdf8,
    fogTint: 0x0e101c,
    torchColor: 0xfbbf24,
  },
  alchemy_lab: {
    id: 'alchemy_lab',
    name: '废弃炼金实验楼',
    floorBase: 0x1c2b2c,
    floorAlt: 0x223436,
    floorAccent: 0x152223,
    wallTop: 0x101c1e,
    wallFront: 0x2d4847,
    wallHighlight: 0x49736f,
    pillarColor: 0x375957,
    accentGlow: 0x34d399,
    fogTint: 0x0a1415,
    torchColor: 0x34d399,
  },
  arcane_gym: {
    id: 'arcane_gym',
    name: '结界体育馆',
    floorBase: 0x352524,
    floorAlt: 0x3e2c2a,
    floorAccent: 0x291c1b,
    wallTop: 0x1c1212,
    wallFront: 0x573732,
    wallHighlight: 0x825148,
    pillarColor: 0x6b433c,
    accentGlow: 0xf97316,
    fogTint: 0x160d0c,
    torchColor: 0xfb923c,
  },
  star_clocktower: {
    id: 'star_clocktower',
    name: '星象钟楼终审厅',
    floorBase: 0x1e213b,
    floorAlt: 0x252a4b,
    floorAccent: 0x17192f,
    wallTop: 0x101224,
    wallFront: 0x3a3b6e,
    wallHighlight: 0x6366f1,
    pillarColor: 0x4b4c8a,
    accentGlow: 0xfacc15,
    fogTint: 0x0b0d1f,
    torchColor: 0xfde047,
  },
};

export const MATERIALS: Record<string, MaterialDef> = {
  enhance_stone: {
    id: 'enhance_stone',
    name: '星辉强化石',
    iconKey: 'icon_enhance_stone',
    rarity: 'uncommon',
    desc: '稳健强化装备的通用结晶，分解多余装备也可获取。',
  },
  mat_paper: {
    id: 'mat_paper',
    name: '符文书页残片',
    iconKey: 'icon_mat_paper',
    rarity: 'common',
    desc: '旧书库怪物掉落的基础材料，用于打造一阶学徒装备。',
  },
  mat_crystal: {
    id: 'mat_crystal',
    name: '浓缩炼金结晶',
    iconKey: 'icon_mat_crystal',
    rarity: 'uncommon',
    desc: '实验楼失控器物掉落的材料，用于打造二阶炼金装备。',
  },
  mat_iron: {
    id: 'mat_iron',
    name: '星铸配重精铁',
    iconKey: 'icon_mat_iron',
    rarity: 'rare',
    desc: '结界体育馆构装体掉落的致密合金，用于打造三阶装备。',
  },
  mat_stardust: {
    id: 'mat_stardust',
    name: '高纯星砂碎屑',
    iconKey: 'icon_mat_stardust',
    rarity: 'epic',
    desc: '星象钟楼凝结的时间星砂，打造毕业史诗与传说装备必备。',
  },
  core_ch1: {
    id: 'core_ch1',
    name: '古籍魔导核心',
    iconKey: 'icon_core_ch1',
    rarity: 'rare',
    desc: '击败【未完结古籍魔导书】掉落的专属核心。',
  },
  core_ch2: {
    id: 'core_ch2',
    name: '过载反应炉芯',
    iconKey: 'icon_core_ch2',
    rarity: 'epic',
    desc: '击败【过载反应釜巨像】掉落的专属核心。',
  },
  core_ch3: {
    id: 'core_ch3',
    name: '铁血体测徽核',
    iconKey: 'icon_core_ch3',
    rarity: 'epic',
    desc: '击败【铁血体测构装体】掉落的专属核心。',
  },
  core_ch4: {
    id: 'core_ch4',
    name: '时之钟摆圣核',
    iconKey: 'icon_core_ch4',
    rarity: 'legendary',
    desc: '击败【终审时之钟魔】掉落的终极毕业核心。',
  },
};

export const ACT1_CHAPTERS: ChapterDef[] = [
  {
    index: 1,
    id: 'ch1',
    actId: 'academy',
    name: '第一章 · 旧书库地窖',
    subtitle: '暴走的折纸怪与未完结的古籍魔导书',
    biomeId: 'library_cellar',
    unlockReqChapter: 0,
    recLevel: { normal: 1, elite: 4, nightmare: 8 },
    recCp: { normal: 130, elite: 320, nightmare: 680 },
    enemyHpMult: { normal: 1.0, elite: 2.05, nightmare: 3.6 },
    enemyDmgMult: { normal: 1.0, elite: 1.55, nightmare: 2.25 },
    rewardMult: { normal: 1.0, elite: 1.75, nightmare: 2.8 },
    monsterPool: ['origami', 'ink_slime', 'type_golem'],
    bossId: 'boss_grimoire',
    bossName: '未完结古籍魔导书',
    bossIntroLine: '“警告：未登记借阅者！启动自动驱逐结界！”',
    commonMaterialId: 'mat_paper',
    bossCoreMaterialId: 'core_ch1',
    setId: 'set_librarian',
    dropSummary: '书页残片 / 古籍核心 / T1装备 / 书库学者套 / 1级宝石',
  },
  {
    index: 2,
    id: 'ch2',
    actId: 'academy',
    name: '第二章 · 废弃炼金实验楼',
    subtitle: '沸腾烧瓶、漏电线圈与过载的炼金巨像',
    biomeId: 'alchemy_lab',
    unlockReqChapter: 1,
    recLevel: { normal: 5, elite: 9, nightmare: 13 },
    recCp: { normal: 360, elite: 780, nightmare: 1450 },
    enemyHpMult: { normal: 2.25, elite: 4.1, nightmare: 6.8 },
    enemyDmgMult: { normal: 1.5, elite: 2.2, nightmare: 3.1 },
    rewardMult: { normal: 1.9, elite: 3.1, nightmare: 4.8 },
    monsterPool: ['flask_imp', 'coil_sentinel', 'condenser', 'ink_slime'],
    bossId: 'boss_reactor',
    bossName: '过载反应釜巨像',
    bossIntroLine: '“魔压 240%……安全阀失效！全区高温清场！”',
    commonMaterialId: 'mat_crystal',
    bossCoreMaterialId: 'core_ch2',
    setId: 'set_alchemist',
    dropSummary: '炼金结晶 / 反应炉芯 / T2紫装 / 炼金过载套 / 机制符文石',
  },
  {
    index: 3,
    id: 'ch3',
    actId: 'academy',
    name: '第三章 · 结界体育馆',
    subtitle: '发球炮台、重力哑铃与铁血体测构装体',
    biomeId: 'arcane_gym',
    unlockReqChapter: 2,
    recLevel: { normal: 10, elite: 14, nightmare: 18 },
    recCp: { normal: 850, elite: 1680, nightmare: 2950 },
    enemyHpMult: { normal: 4.6, elite: 8.2, nightmare: 13.0 },
    enemyDmgMult: { normal: 2.15, elite: 3.05, nightmare: 4.2 },
    rewardMult: { normal: 3.3, elite: 5.2, nightmare: 7.8 },
    monsterPool: ['ball_turret', 'dumbbell_golem', 'coil_sentinel', 'origami'],
    bossId: 'boss_coach',
    bossName: '铁血体测构装体',
    bossIntroLine: '“嘀——！体能复测开始，不及格者立刻出局！”',
    commonMaterialId: 'mat_iron',
    bossCoreMaterialId: 'core_ch3',
    setId: 'set_alchemist',
    dropSummary: '星铸精铁 / 体测徽核 / T3史诗 / 高阶符文石 / 宠物蛋线索',
  },
  {
    index: 4,
    id: 'ch4',
    actId: 'academy',
    name: '第四章 · 星象钟楼终审厅',
    subtitle: '时间沙漏灵与学院毕业终审大考 Boss',
    biomeId: 'star_clocktower',
    unlockReqChapter: 3,
    recLevel: { normal: 15, elite: 19, nightmare: 23 },
    recCp: { normal: 1800, elite: 3300, nightmare: 5600 },
    enemyHpMult: { normal: 8.8, elite: 14.8, nightmare: 23.0 },
    enemyDmgMult: { normal: 2.95, elite: 4.1, nightmare: 5.4 },
    rewardMult: { normal: 5.5, elite: 8.5, nightmare: 12.5 },
    monsterPool: ['hourglass_wraith', 'ball_turret', 'dumbbell_golem', 'coil_sentinel'],
    bossId: 'boss_clock',
    bossName: '终审时之钟魔',
    bossIntroLine: '“毕业钟声已响！证明你足以踏入第 99 号异象大厦！”',
    commonMaterialId: 'mat_stardust',
    bossCoreMaterialId: 'core_ch4',
    setId: 'set_chronos',
    dropSummary: '高纯星砂 / 钟摆圣核 / T4传说神装 / 钟楼时律套 / 毕业凭证',
  },
];

export function getChapterDef(index: number): ChapterDef {
  return ACT1_CHAPTERS.find((c) => c.index === index) ?? ACT1_CHAPTERS[0];
}
