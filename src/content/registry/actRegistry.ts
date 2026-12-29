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
      tileX: 14.0,
      tileY: 3.25,
      glowColor: 0xc084fc,
    },
    {
      id: 'mentor',
      name: '导师 · 艾尔文',
      roleTag: '主线与悬赏',
      spriteKey: 'npc_mentor',
      tileX: 6.0,
      tileY: 6.0,
      glowColor: 0xd9a441,
    },
    {
      id: 'armorer',
      name: '装备商 · 巴伦',
      roleTag: '初级武器·满级进阶',
      spriteKey: 'npc_armorer',
      tileX: 22.0,
      tileY: 6.0,
      glowColor: 0xc084fc,
    },
    {
      id: 'blacksmith',
      name: '炼金主管 · 霍克',
      roleTag: '强化(+20)·宝石镶嵌',
      spriteKey: 'npc_blacksmith',
      tileX: 6.0,
      tileY: 12.0,
      glowColor: 0xf59e0b,
    },
    {
      id: 'merchant',
      name: '补给店主 · 莉娜',
      roleTag: '活力药水补给',
      spriteKey: 'npc_merchant',
      tileX: 22.0,
      tileY: 12.0,
      glowColor: 0x4cb874,
    },
    {
      id: 'portal_tower',
      name: '封印之门（未开放）',
      roleTag: '后续章节敬请期待',
      spriteKey: 'portal_tower',
      tileX: 14.0,
      tileY: 14.85,
      glowColor: 0xf1cf7a,
    },
  ],
  lamps: [
    // Flanking North Portal & South Sealed Gate
    { tileX: 11.4, tileY: 3.3 },
    { tileX: 16.6, tileY: 3.3 },
    { tileX: 11.4, tileY: 14.7 },
    { tileX: 16.6, tileY: 14.7 },
    // 4 Outer Courtyard Corners
    { tileX: 3.0, tileY: 3.0 },
    { tileX: 25.0, tileY: 3.0 },
    { tileX: 3.0, tileY: 15.0 },
    { tileX: 25.0, tileY: 15.0 },
    // 4 Inner Astrolabe Corner Lamps (cleanly clear of all crimson runners!)
    { tileX: 11.8, tileY: 6.8 },
    { tileX: 16.2, tileY: 6.8 },
    { tileX: 11.8, tileY: 11.2 },
    { tileX: 16.2, tileY: 11.2 },
  ],
  carpets: [
    // North-South & East-West ceremonial crimson runners (100% centered on 14.0, 9.0)
    { tileX: 13.15, tileY: 3.6, tileW: 1.7, tileH: 10.5, mainColor: '#7d1e22', trimColor: '#d4a246' },
    { tileX: 4.5, tileY: 8.2, tileW: 19.0, tileH: 1.6, mainColor: '#7d1e22', trimColor: '#d4a246' },
    // Mentor Study Carpet (Upper-Left, centered at 6.0, 6.0)
    { tileX: 4.0, tileY: 4.5, tileW: 4.0, tileH: 3.0, mainColor: '#253159', trimColor: '#c89131' },
    // Armorer Baron Weaponry Carpet (Upper-Right, centered at 22.0, 6.0)
    { tileX: 20.0, tileY: 4.5, tileW: 4.0, tileH: 3.0, mainColor: '#4c1d3d', trimColor: '#d4a246' },
    // Blacksmith Forge Hearth Pad (Lower-Left, centered at 6.0, 12.0)
    { tileX: 4.0, tileY: 10.5, tileW: 4.0, tileH: 3.0, mainColor: '#3d281c', trimColor: '#b56e2b' },
    // Merchant Lina Supply Mat (Lower-Right, centered at 22.0, 12.0)
    { tileX: 20.0, tileY: 10.5, tileW: 4.0, tileH: 3.0, mainColor: '#1d5438', trimColor: '#d4a246' },
    // Act II Sealed Threshold Mat (South Center, centered at 14.0, 14.825)
    { tileX: 12.0, tileY: 14.0, tileW: 4.0, tileH: 1.65, mainColor: '#36322f', trimColor: '#d4a246' },
  ],
  decorProps: [
    // 4 Symmetric Hanging Academy Banners cleanly between north-wall pilasters & stained-glass windows
    { spriteKey: 'prop_banner', tileX: 6.15, tileY: 2.08, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 11.82, tileY: 2.08, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 16.18, tileY: 2.08, zOffset: -40, fps: 2.4 },
    { spriteKey: 'prop_banner', tileX: 21.85, tileY: 2.08, zOffset: -40, fps: 2.4 },
    // Twin Bookshelves framing Mentor cleanly behind study carpet
    { spriteKey: 'prop_bookshelf', tileX: 4.85, tileY: 4.0, zOffset: -12 },
    { spriteKey: 'prop_bookshelf', tileX: 7.15, tileY: 4.0, zOffset: -12 },
    // Twin Weapon Racks mirroring Mentor bookshelves behind Armorer Baron
    {
      spriteKey: 'prop_weapon_rack',
      tileX: 20.85,
      tileY: 4.0,
      zOffset: -12,
      lightColor: 0xf1cf7a,
      lightScale: 2.0,
      lightAlpha: 0.22,
      lightOffsetY: -14,
    },
    { spriteKey: 'prop_weapon_rack', tileX: 23.15, tileY: 4.0, zOffset: -12 },
    // Blacksmith Blazing Forge Hearth (Lower-Left outer flank, cleanly facing East toward Hawk)
    {
      spriteKey: 'prop_forge_hearth',
      tileX: 3.15,
      tileY: 12.0,
      zOffset: -6,
      fps: 6.0,
      lightColor: 0xff8c2b,
      lightScale: 2.6,
      lightAlpha: 0.34,
      lightOffsetY: -16,
    },
    // Merchant Apothecary Supply Stall (Lower-Right mirror flank, cleanly facing West toward Lina)
    {
      spriteKey: 'prop_stall',
      tileX: 24.85,
      tileY: 12.0,
      zOffset: -6,
      lightColor: 0xf6dc8d,
      lightScale: 2.1,
      lightAlpha: 0.24,
      lightOffsetY: -16,
    },
  ],
  stainedGlassWindowCols: [3.8, 8.8, 18.2, 23.2],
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
