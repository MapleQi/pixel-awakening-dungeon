import { BiomeId } from '../../sim/core/types';
import { ActDef, ActId, BiomeThemeDef, ChapterDef, MaterialDef, TownSceneDef } from '../../sim/rpg/types';
import { ACADEMY_BIOMES, ACT1_CHAPTERS, MATERIALS } from '../acts/act1_academy';
import { MAIN_QUESTS } from '../quests/quests';

/**
 * Data-driven Town Hall layout for Act I: Starlight Academy Grand Courtyard.
 * Shared as Single Source of Truth by both headless Town collision generation
 * and PixiJS HD-2D TilemapBaker / architectural set-dressing!
 */
export const ACADEMY_TOWN_DEF: TownSceneDef = {
  id: 'town_academy',
  actId: 'academy',
  name: '星辉魔导学院广场',
  cols: 28,
  rows: 18,
  spawnTile: { x: 14, y: 9.5 },
  pillars: [
    [10, 5],
    [17, 5],
    [10, 12],
    [17, 12],
  ],
  npcs: [
    {
      id: 'portal_dungeon',
      name: '旧书库入口阵',
      roleTag: '第一章 · 8层旧书库',
      spriteKey: 'portal_dungeon',
      tileX: 13.5,
      tileY: 3.3,
      glowColor: 0x66c7e8,
    },
    {
      id: 'mentor',
      name: '导师 · 艾尔文',
      roleTag: '主线与悬赏',
      spriteKey: 'npc_mentor',
      tileX: 5.5,
      tileY: 6.5,
      glowColor: 0xd9a441,
    },
    {
      id: 'armorer',
      name: '换装商 · 巴伦',
      roleTag: '初级武器·满级进阶',
      spriteKey: 'npc_armorer',
      tileX: 21.5,
      tileY: 6.5,
      glowColor: 0xc084fc,
    },
    {
      id: 'blacksmith',
      name: '炼金主管 · 霍克',
      roleTag: '强化(+20)·宝石镶嵌',
      spriteKey: 'npc_blacksmith',
      tileX: 6.5,
      tileY: 13.0,
      glowColor: 0xf59e0b,
    },
    {
      id: 'merchant',
      name: '补给店主 · 莉娜',
      roleTag: '活力药水补给',
      spriteKey: 'npc_merchant',
      tileX: 21.5,
      tileY: 13.0,
      glowColor: 0x4cb874,
    },
    {
      id: 'portal_tower',
      name: '封印之门（未开放）',
      roleTag: '后续章节敬请期待',
      spriteKey: 'portal_tower',
      tileX: 13.5,
      tileY: 14.8,
      glowColor: 0xf1cf7a,
    },
  ],
  lamps: [
    { tileX: 11.5, tileY: 2.8 },
    { tileX: 16.5, tileY: 2.8 },
    { tileX: 11.5, tileY: 15.2 },
    { tileX: 16.5, tileY: 15.2 },
    { tileX: 4.0, tileY: 4.0 },
    { tileX: 24.0, tileY: 4.0 },
    { tileX: 4.0, tileY: 14.5 },
    { tileX: 24.0, tileY: 14.5 },
    { tileX: 10.6, tileY: 9.0 },
    { tileX: 17.4, tileY: 9.0 },
  ],
  carpets: [
    // North-South & East-West ceremonial crimson runners connecting North Trial Portal <-> South Act II Gate
    { tileX: 13, tileY: 4, tileW: 2, tileH: 11, pxOffsetX: 6, pxTrimW: -12, mainColor: '#7d1e22', trimColor: '#d4a246' },
    { tileX: 5, tileY: 8, tileW: 18, tileH: 2, pxOffsetY: 8, pxTrimH: -16, mainColor: '#7d1e22', trimColor: '#d4a246' },
    // Mentor Study Carpet (Upper-Left)
    { tileX: 4, tileY: 5, tileW: 4, tileH: 3, pxOffsetY: 8, mainColor: '#253159', trimColor: '#c89131' },
    // Armorer Baron Weaponry Carpet (Upper-Right)
    { tileX: 20, tileY: 5, tileW: 4, tileH: 3, pxOffsetY: 8, pxTrimW: 12, mainColor: '#4c1d3d', trimColor: '#d4a246' },
    // Blacksmith Forge Hearth Pad (Lower-Left)
    { tileX: 4, tileY: 11, tileW: 4, tileH: 3, pxOffsetY: 8, pxTrimW: 12, mainColor: '#3d281c', trimColor: '#b56e2b' },
    // Merchant Lina Supply Mat (Lower-Right)
    { tileX: 20, tileY: 11, tileW: 4, tileH: 3, pxOffsetY: 8, pxTrimW: 12, mainColor: '#1d5438', trimColor: '#d4a246' },
    // Act II Sealed Threshold Mat (South Center, directly opposite North Trial Portal)
    { tileX: 12, tileY: 14, tileW: 4, tileH: 2, pxOffsetY: 4, pxTrimH: 8, mainColor: '#36322f', trimColor: '#d4a246' },
  ],
  decorProps: [
    // 6 Hanging Academy Banners along North Wall
    { spriteKey: 'prop_banner', tileX: 5.5, tileY: 2.02, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 8.5, tileY: 2.02, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 11.8, tileY: 2.02, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 16.2, tileY: 2.02, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 19.5, tileY: 2.02, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 22.5, tileY: 2.02, zOffset: -40, fps: 2.4 },
    // Mentor Bookshelves framing Upper-Left study alcove cleanly
    { spriteKey: 'prop_bookshelf', tileX: 3.85, tileY: 4.85, zOffset: -12 },
    { spriteKey: 'prop_bookshelf', tileX: 8.15, tileY: 4.85, zOffset: -12 },
    // Armorer Weapon Racks framing Upper-Right Armory alcove cleanly
    {
      spriteKey: 'prop_weapon_rack',
      tileX: 24.3,
      tileY: 6.5,
      zOffset: -6,
      lightColor: 0xf1cf7a,
      lightScale: 2.0,
      lightAlpha: 0.22,
      lightOffsetY: -14,
    },
    { spriteKey: 'prop_weapon_rack', tileX: 19.8, tileY: 4.85, zOffset: -12 },
    // Blacksmith Blazing Forge Hearth (Lower-Left — clear of Hawk's label)
    {
      spriteKey: 'prop_forge_hearth',
      tileX: 3.35,
      tileY: 12.85,
      zOffset: -6,
      fps: 6.0,
      lightColor: 0xff8c2b,
      lightScale: 2.6,
      lightAlpha: 0.34,
      lightOffsetY: -16,
    },
    // Merchant Apothecary Supply Stall (Lower-Right — clear of Lina's label)
    {
      spriteKey: 'prop_stall',
      tileX: 24.75,
      tileY: 12.85,
      zOffset: -6,
      lightColor: 0xf6dc8d,
      lightScale: 2.1,
      lightAlpha: 0.24,
      lightOffsetY: -16,
    },
  ],
  stainedGlassWindowCols: [4, 7, 10, 17, 20, 23],
  centerAstrolabeTile: { x: 14, y: 9 },
  theme: {
    id: 'library_cellar',
    name: '星辉魔导学院广场',
    floorBase: 0x4c3c2d,
    floorAlt: 0x574534,
    floorAccent: 0x3b2d21,
    wallTop: 0x1e130c,
    wallFront: 0x6b4e38,
    wallHighlight: 0xa6835c,
    pillarColor: 0x806348,
    accentGlow: 0xf1cf7a,
    fogTint: 0x17100a,
    torchColor: 0xf6c968,
  },
};

export const ACT1_DEF: ActDef = {
  id: 'academy',
  name: '第一幕 · 星辉魔导学院',
  subtitle: '见习生异象清剿试炼',
  atlasKey: 'act1',
  townDef: ACADEMY_TOWN_DEF,
  biomes: ACADEMY_BIOMES,
  chapters: ACT1_CHAPTERS,
  materials: MATERIALS,
  mainQuests: MAIN_QUESTS,
};

const ACT_REGISTRY: Partial<Record<ActId, ActDef>> = {
  academy: ACT1_DEF,
};

export function registerAct(def: ActDef): void {
  ACT_REGISTRY[def.id] = def;
}

export function getActDef(actId: ActId = 'academy'): ActDef {
  return ACT_REGISTRY[actId] ?? ACT1_DEF;
}

export function getRegisteredActs(): ActDef[] {
  return Object.values(ACT_REGISTRY).filter((x): x is ActDef => Boolean(x));
}

export function getChaptersForAct(actId: ActId = 'academy'): ChapterDef[] {
  return getActDef(actId).chapters;
}

export function getChapterDefForAct(actId: ActId, chapterIndex: number): ChapterDef {
  const chs = getChaptersForAct(actId);
  return chs.find((c) => c.index === chapterIndex) ?? chs[0];
}

export function getBiomeTheme(biomeId: BiomeId, actId: ActId = 'academy'): BiomeThemeDef {
  const act = getActDef(actId);
  return act.biomes[biomeId] ?? ACADEMY_BIOMES[biomeId] ?? ACADEMY_BIOMES.library_cellar;
}

export function getAllMaterials(): Record<string, MaterialDef> {
  const merged: Record<string, MaterialDef> = {};
  for (const act of getRegisteredActs()) {
    Object.assign(merged, act.materials);
  }
  return merged;
}

export function getMaterialDef(materialId: string): MaterialDef | undefined {
  for (const act of getRegisteredActs()) {
    if (act.materials[materialId]) return act.materials[materialId];
  }
  return undefined;
}
