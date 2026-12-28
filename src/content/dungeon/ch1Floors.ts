/**
 * Handcrafted 8-Floor Linear Old Library Layouts (Chapter 1 Benchmark):
 * - West -> East progression along corridors + bookshelf alcoves + end staircase
 * - Segmented enemy triggers as player advances down each wing
 * - Extraction beacons at the end of Floors 2, 4, and 6
 * - Starting floors: 1 (default), 3 (after F4), 5 (after F6), 7 (after F8)
 * - Mini-Boss (目录管理员) strictly on Floor 4; Final Boss (未完结古籍魔导书) strictly on Floor 8
 */

export interface FloorRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SegmentSpawnDef {
  defId: string;
  tx: number;
  ty: number;
}

export interface EncounterSegmentDef {
  id: number;
  /** Player crossing `triggerTileX` activates this encounter segment */
  triggerTileX: number;
  bannerText?: string;
  spawns: SegmentSpawnDef[];
}

export interface Ch1FloorDef {
  floor: number; // 1..8
  name: string;
  subtitle: string;
  cols: number;
  rows: number;
  spawnTile: { tx: number; ty: number };
  stairsTile: { tx: number; ty: number };
  /** Present strictly on Floors 2, 4, and 6 */
  extractTile: { tx: number; ty: number } | null;
  hasExtractionPoint: boolean;
  isMiniBossFloor?: boolean;
  isBossFloor?: boolean;
  tutorialHint?: string;
  /** Depth reward scaling (deeper pairs reward more without material rain) */
  creditRewardMult: number;
  /** Walkable floor rectangles carved out of VOID */
  floorRects: FloorRect[];
  /** Library wooden bookshelf tiles (solid cover + visual character) */
  bookshelves: Array<[number, number]>;
  /** Stone pillars */
  pillars: Array<[number, number]>;
  /** Segmented monster encounters triggered linearly West -> East */
  segments: EncounterSegmentDef[];
}

export const CH1_TOTAL_FLOORS = 8;
export const CH1_START_FLOORS = [1, 3, 5, 7] as const;

export function getUnlockedStartFloorsForMaxCleared(maxClearedFloor: number): number[] {
  const out = [1];
  if (maxClearedFloor >= 4) out.push(3);
  if (maxClearedFloor >= 6) out.push(5);
  if (maxClearedFloor >= 8) out.push(7);
  return out;
}

export const CH1_FLOORS: Ch1FloorDef[] = [
  // ==================== FLOOR 1: 入口走廊 (15 纸页小鬼，三段触发，教学) ====================
  {
    floor: 1,
    name: '第 1 层 · 入口走廊',
    subtitle: '只有纸页小鬼，三段触发，熟悉移动、攻击与拾取',
    cols: 52,
    rows: 14,
    spawnTile: { tx: 4, ty: 7 },
    stairsTile: { tx: 48, ty: 7 },
    extractTile: null,
    hasExtractionPoint: false,
    tutorialHint: '教学：WASD 移动 · 左键/F 攻击 · 击败纸页小鬼并拾取学分币与强化材料，推进到尽头楼梯！',
    creditRewardMult: 1.0,
    floorRects: [
      { x0: 2, y0: 5, x1: 49, y1: 9 }, // Main straight library corridor
      { x0: 10, y0: 3, x1: 18, y1: 11 }, // Bay 1
      { x0: 23, y0: 3, x1: 31, y1: 11 }, // Bay 2
      { x0: 36, y0: 3, x1: 45, y1: 11 }, // Bay 3
    ],
    bookshelves: [
      [11, 3], [12, 3], [16, 3], [17, 3],
      [11, 11], [12, 11], [16, 11], [17, 11],
      [25, 4], [29, 4], [25, 10], [29, 10],
      [38, 4], [42, 4], [38, 10], [42, 10],
    ],
    pillars: [
      [20, 5], [20, 9],
      [33, 5], [33, 9],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 6.5,
        bannerText: '第一段走廊：消灭前方纸页小鬼，熟悉普攻与拾取！',
        spawns: [
          { defId: 'paper_imp', tx: 13, ty: 6 },
          { defId: 'paper_imp', tx: 15, ty: 8 },
          { defId: 'paper_imp', tx: 14, ty: 4 },
          { defId: 'paper_imp', tx: 14, ty: 10 },
        ],
      },
      {
        id: 2,
        triggerTileX: 20.5,
        bannerText: '第二段书架隔间：纸页小鬼从两侧涌出，善用 Space 翻滚走位！',
        spawns: [
          { defId: 'paper_imp', tx: 26, ty: 6 },
          { defId: 'paper_imp', tx: 27, ty: 8 },
          { defId: 'paper_imp', tx: 28, ty: 5 },
          { defId: 'paper_imp', tx: 28, ty: 9 },
          { defId: 'paper_imp', tx: 30, ty: 7 },
        ],
      },
      {
        id: 3,
        triggerTileX: 33.5,
        bannerText: '第三段前厅：肃清残余纸页小鬼后，前往尽头【下行楼梯】！',
        spawns: [
          { defId: 'paper_imp', tx: 39, ty: 6 },
          { defId: 'paper_imp', tx: 39, ty: 8 },
          { defId: 'paper_imp', tx: 41, ty: 5 },
          { defId: 'paper_imp', tx: 41, ty: 9 },
          { defId: 'paper_imp', tx: 43, ty: 6 },
          { defId: 'paper_imp', tx: 43, ty: 8 },
        ],
      },
    ],
  },

  // ==================== FLOOR 2: 阅览区 (9 小鬼 + 6 墨水喷吐者 = 15 只，打完可撤离) ====================
  {
    floor: 2,
    name: '第 2 层 · 阅览区',
    subtitle: '小鬼与书架后的墨水喷吐者协同压制 · 打完激活撤离点',
    cols: 54,
    rows: 16,
    spawnTile: { tx: 4, ty: 8 },
    stairsTile: { tx: 50, ty: 6 },
    extractTile: { tx: 50, ty: 10 },
    hasExtractionPoint: true,
    creditRewardMult: 1.0,
    floorRects: [
      { x0: 2, y0: 6, x1: 51, y1: 10 }, // Central aisle
      { x0: 9, y0: 3, x1: 19, y1: 13 }, // Reading Room 1
      { x0: 23, y0: 3, x1: 33, y1: 13 }, // Reading Room 2
      { x0: 37, y0: 3, x1: 47, y1: 13 }, // Reading Room 3
      { x0: 47, y0: 5, x1: 51, y1: 11 }, // Landing + Extraction Bay
    ],
    bookshelves: [
      // Bookshelf dividers providing ranged cover for Ink Spitters with wide flank lanes!
      [14, 4], [14, 5], [14, 11], [14, 12],
      [27, 4], [27, 5], [27, 11], [27, 12],
      [41, 4], [41, 5], [41, 11], [41, 12],
    ],
    pillars: [
      [21, 6], [21, 10],
      [35, 6], [35, 10],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 7.5,
        bannerText: '第一阅览室：留意书架后的【墨水喷吐者】远程墨弹！',
        spawns: [
          { defId: 'paper_imp', tx: 12, ty: 7 },
          { defId: 'paper_imp', tx: 12, ty: 9 },
          { defId: 'paper_imp', tx: 13, ty: 8 },
          { defId: 'ink_spitter', tx: 16, ty: 5 },
          { defId: 'ink_spitter', tx: 16, ty: 11 },
        ],
      },
      {
        id: 2,
        triggerTileX: 21.5,
        spawns: [
          { defId: 'paper_imp', tx: 25, ty: 7 },
          { defId: 'paper_imp', tx: 25, ty: 9 },
          { defId: 'paper_imp', tx: 29, ty: 8 },
          { defId: 'ink_spitter', tx: 30, ty: 4 },
          { defId: 'ink_spitter', tx: 30, ty: 12 },
        ],
      },
      {
        id: 3,
        triggerTileX: 35.5,
        bannerText: '东翼阅览区：清完即可在尽头撤离或继续深入第 3 层！',
        spawns: [
          { defId: 'paper_imp', tx: 39, ty: 7 },
          { defId: 'paper_imp', tx: 39, ty: 9 },
          { defId: 'paper_imp', tx: 42, ty: 8 },
          { defId: 'ink_spitter', tx: 44, ty: 5 },
          { defId: 'ink_spitter', tx: 44, ty: 11 },
        ],
      },
    ],
  },

  // ==================== FLOOR 3: 书架迷宫 (10 小鬼 + 5 喷吐者 = 15 只，窄走廊两侧夹击) ====================
  {
    floor: 3,
    name: '第 3 层 · 书架迷宫',
    subtitle: '窄走廊与两侧书架隔间夹击 · 谨防前后包抄',
    cols: 56,
    rows: 18,
    spawnTile: { tx: 4, ty: 9 },
    stairsTile: { tx: 52, ty: 9 },
    extractTile: null,
    hasExtractionPoint: false,
    creditRewardMult: 1.15,
    floorRects: [
      { x0: 2, y0: 7, x1: 53, y1: 11 }, // Narrow 5-tile central corridor
      // North & South flank pockets
      { x0: 10, y0: 3, x1: 17, y1: 15 },
      { x0: 24, y0: 3, x1: 31, y1: 15 },
      { x0: 38, y0: 3, x1: 45, y1: 15 },
    ],
    bookshelves: [
      // Maze walls inside pockets creating tight crossfire ambushes
      [11, 6], [16, 6], [11, 12], [16, 12],
      [25, 6], [30, 6], [25, 12], [30, 12],
      [27, 9], [28, 9], // Central maze shelf splitting middle corridor into top/bottom lanes!
      [39, 6], [44, 6], [39, 12], [44, 12],
    ],
    pillars: [
      [20, 7], [20, 11],
      [34, 7], [34, 11],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 8,
        bannerText: '迷宫入口：纸页小鬼正从南北书架隔间夹击！',
        spawns: [
          { defId: 'paper_imp', tx: 13, ty: 4 },
          { defId: 'paper_imp', tx: 14, ty: 5 },
          { defId: 'paper_imp', tx: 13, ty: 14 },
          { defId: 'paper_imp', tx: 14, ty: 13 },
          { defId: 'ink_spitter', tx: 16, ty: 9 },
        ],
      },
      {
        id: 2,
        triggerTileX: 21.5,
        spawns: [
          { defId: 'paper_imp', tx: 27, ty: 5 },
          { defId: 'paper_imp', tx: 28, ty: 13 },
          { defId: 'paper_imp', tx: 30, ty: 8 },
          { defId: 'ink_spitter', tx: 26, ty: 4 },
          { defId: 'ink_spitter', tx: 29, ty: 14 },
        ],
      },
      {
        id: 3,
        triggerTileX: 35.5,
        spawns: [
          { defId: 'paper_imp', tx: 41, ty: 5 },
          { defId: 'paper_imp', tx: 41, ty: 13 },
          { defId: 'paper_imp', tx: 44, ty: 9 },
          { defId: 'ink_spitter', tx: 42, ty: 4 },
          { defId: 'ink_spitter', tx: 42, ty: 14 },
        ],
      },
    ],
  },

  // ==================== FLOOR 4: 目录大厅 (5 前锋 + 小 Boss 目录管理员，掉强化碎片 + 撤离点) ====================
  {
    floor: 4,
    name: '第 4 层 · 目录大厅',
    subtitle: '小 Boss【目录管理员】镇守 · 掉落一阶强化碎片 · 打通解锁 3 层起点',
    cols: 46,
    rows: 18,
    spawnTile: { tx: 4, ty: 9 },
    stairsTile: { tx: 42, ty: 7 },
    extractTile: { tx: 42, ty: 11 },
    hasExtractionPoint: true,
    isMiniBossFloor: true,
    creditRewardMult: 1.15,
    floorRects: [
      { x0: 2, y0: 7, x1: 16, y1: 11 }, // Entry corridor
      { x0: 15, y0: 3, x1: 40, y1: 15 }, // Grand Catalog Hall
      { x0: 40, y0: 5, x1: 43, y1: 13 }, // East Landing + Extraction Altar
    ],
    bookshelves: [
      [18, 4], [19, 4], [36, 4], [37, 4],
      [18, 14], [19, 14], [36, 14], [37, 14],
    ],
    pillars: [
      [22, 6], [33, 6],
      [22, 12], [33, 12],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 6.5,
        bannerText: '目录前廊：清除警戒小队后踏入大厅迎战小 Boss！',
        spawns: [
          { defId: 'paper_imp', tx: 10, ty: 8 },
          { defId: 'paper_imp', tx: 10, ty: 10 },
          { defId: 'paper_imp', tx: 12, ty: 9 },
          { defId: 'ink_spitter', tx: 14, ty: 8 },
          { defId: 'ink_spitter', tx: 14, ty: 10 },
        ],
      },
      {
        id: 2,
        triggerTileX: 16.5,
        bannerText: '【小 Boss】目录管理员现身！每 15 秒召唤小鬼，半血解锁纸页旋风！',
        spawns: [{ defId: 'mini_boss_catalog', tx: 30, ty: 9 }],
      },
    ],
  },

  // ==================== FLOOR 5: 深层书库 (10 小鬼 + 3 喷吐者 + 3 书架守卫 = 16 只) ====================
  {
    floor: 5,
    name: '第 5 层 · 深层书库',
    subtitle: '精英【书架守卫】首次登场 · 蓄力砸地红圈预警',
    cols: 56,
    rows: 18,
    spawnTile: { tx: 4, ty: 9 },
    stairsTile: { tx: 52, ty: 9 },
    extractTile: null,
    hasExtractionPoint: false,
    creditRewardMult: 1.3,
    floorRects: [
      { x0: 2, y0: 7, x1: 53, y1: 11 },
      { x0: 9, y0: 4, x1: 19, y1: 14 },
      { x0: 23, y0: 3, x1: 34, y1: 15 },
      { x0: 38, y0: 4, x1: 48, y1: 14 },
    ],
    bookshelves: [
      [12, 5], [16, 5], [12, 13], [16, 13],
      [27, 4], [30, 4], [27, 14], [30, 14],
      [42, 5], [45, 5], [42, 13], [45, 13],
    ],
    pillars: [
      [21, 7], [21, 11],
      [36, 7], [36, 11],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 8,
        bannerText: '深层禁区：精英【书架守卫】首次现身，留意脚下红圈重砸预警！',
        spawns: [
          { defId: 'bookshelf_guard', tx: 15, ty: 9 },
          { defId: 'paper_imp', tx: 13, ty: 7 },
          { defId: 'paper_imp', tx: 13, ty: 11 },
          { defId: 'paper_imp', tx: 17, ty: 7 },
          { defId: 'paper_imp', tx: 17, ty: 11 },
        ],
      },
      {
        id: 2,
        triggerTileX: 21.5,
        spawns: [
          { defId: 'bookshelf_guard', tx: 29, ty: 9 },
          { defId: 'ink_spitter', tx: 32, ty: 6 },
          { defId: 'ink_spitter', tx: 32, ty: 12 },
          { defId: 'paper_imp', tx: 26, ty: 7 },
          { defId: 'paper_imp', tx: 26, ty: 11 },
          { defId: 'paper_imp', tx: 28, ty: 6 },
        ],
      },
      {
        id: 3,
        triggerTileX: 36.5,
        spawns: [
          { defId: 'bookshelf_guard', tx: 44, ty: 9 },
          { defId: 'ink_spitter', tx: 46, ty: 6 },
          { defId: 'paper_imp', tx: 40, ty: 7 },
          { defId: 'paper_imp', tx: 40, ty: 11 },
          { defId: 'paper_imp', tx: 45, ty: 12 },
        ],
      },
    ],
  },

  // ==================== FLOOR 6: 墨水回廊 (6 小鬼 + 11 喷吐者 = 17 只，弹幕最密 + 撤离点) ====================
  {
    floor: 6,
    name: '第 6 层 · 墨水回廊',
    subtitle: '喷吐者翻倍与小鬼群交织 · 弹幕密度最高 · 打通解锁 5 层起点',
    cols: 56,
    rows: 18,
    spawnTile: { tx: 4, ty: 9 },
    stairsTile: { tx: 52, ty: 7 },
    extractTile: { tx: 52, ty: 11 },
    hasExtractionPoint: true,
    creditRewardMult: 1.3,
    floorRects: [
      { x0: 2, y0: 5, x1: 50, y1: 13 }, // Long wide bullet-hell ink colonnade
      { x0: 50, y0: 5, x1: 53, y1: 13 }, // East Landing + Extraction Bay
    ],
    bookshelves: [
      // Tactical cover islands along the ink corridor
      [13, 7], [13, 11],
      [25, 6], [25, 9], [25, 12],
      [37, 7], [37, 11],
    ],
    pillars: [
      [19, 6], [19, 12],
      [31, 6], [31, 12],
      [43, 6], [43, 12],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 7.5,
        bannerText: '墨水回廊：大量墨水喷吐者列阵，善用书架掩体与翻滚穿弹！',
        spawns: [
          { defId: 'paper_imp', tx: 11, ty: 8 },
          { defId: 'paper_imp', tx: 11, ty: 10 },
          { defId: 'ink_spitter', tx: 16, ty: 6 },
          { defId: 'ink_spitter', tx: 17, ty: 9 },
          { defId: 'ink_spitter', tx: 16, ty: 12 },
        ],
      },
      {
        id: 2,
        triggerTileX: 20,
        spawns: [
          { defId: 'paper_imp', tx: 23, ty: 7 },
          { defId: 'paper_imp', tx: 23, ty: 11 },
          { defId: 'ink_spitter', tx: 28, ty: 6 },
          { defId: 'ink_spitter', tx: 29, ty: 8 },
          { defId: 'ink_spitter', tx: 29, ty: 10 },
          { defId: 'ink_spitter', tx: 28, ty: 12 },
        ],
      },
      {
        id: 3,
        triggerTileX: 33,
        bannerText: '回廊深处：突破最后一道墨弹火网即可抵达第 6 层撤离阵！',
        spawns: [
          { defId: 'paper_imp', tx: 39, ty: 8 },
          { defId: 'paper_imp', tx: 39, ty: 10 },
          { defId: 'ink_spitter', tx: 45, ty: 6 },
          { defId: 'ink_spitter', tx: 46, ty: 8 },
          { defId: 'ink_spitter', tx: 46, ty: 10 },
          { defId: 'ink_spitter', tx: 45, ty: 12 },
        ],
      },
    ],
  },

  // ==================== FLOOR 7: 守卫长廊 (6 守卫 + 6 喷吐者 + 5 小鬼 = 17 只) ====================
  {
    floor: 7,
    name: '第 7 层 · 守卫长廊',
    subtitle: '双书架守卫与墨水喷吐者混编重防 · 密室前最后防线',
    cols: 56,
    rows: 18,
    spawnTile: { tx: 4, ty: 9 },
    stairsTile: { tx: 52, ty: 9 },
    extractTile: null,
    hasExtractionPoint: false,
    creditRewardMult: 1.45,
    floorRects: [
      { x0: 2, y0: 6, x1: 53, y1: 12 },
      { x0: 10, y0: 4, x1: 20, y1: 14 },
      { x0: 24, y0: 4, x1: 34, y1: 14 },
      { x0: 38, y0: 4, x1: 48, y1: 14 },
    ],
    bookshelves: [
      [14, 4], [15, 4], [14, 14], [15, 14],
      [28, 4], [29, 4], [28, 14], [29, 14],
      [42, 4], [43, 4], [42, 14], [43, 14],
    ],
    pillars: [
      [22, 7], [22, 11],
      [36, 7], [36, 11],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 8,
        bannerText: '守卫长廊：双书架守卫协同封路，避开重叠重砸红圈！',
        spawns: [
          { defId: 'bookshelf_guard', tx: 14, ty: 7 },
          { defId: 'bookshelf_guard', tx: 14, ty: 11 },
          { defId: 'ink_spitter', tx: 18, ty: 6 },
          { defId: 'ink_spitter', tx: 18, ty: 12 },
          { defId: 'paper_imp', tx: 16, ty: 9 },
        ],
      },
      {
        id: 2,
        triggerTileX: 22.5,
        spawns: [
          { defId: 'bookshelf_guard', tx: 28, ty: 7 },
          { defId: 'bookshelf_guard', tx: 28, ty: 11 },
          { defId: 'ink_spitter', tx: 32, ty: 6 },
          { defId: 'ink_spitter', tx: 32, ty: 12 },
          { defId: 'paper_imp', tx: 26, ty: 8 },
          { defId: 'paper_imp', tx: 26, ty: 10 },
        ],
      },
      {
        id: 3,
        triggerTileX: 36.5,
        spawns: [
          { defId: 'bookshelf_guard', tx: 42, ty: 7 },
          { defId: 'bookshelf_guard', tx: 42, ty: 11 },
          { defId: 'ink_spitter', tx: 46, ty: 6 },
          { defId: 'ink_spitter', tx: 46, ty: 12 },
          { defId: 'paper_imp', tx: 40, ty: 8 },
          { defId: 'paper_imp', tx: 40, ty: 10 },
        ],
      },
    ],
  },

  // ==================== FLOOR 8: 古籍密室 (大 Boss 未完结古籍魔导书三阶段，掉进阶图纸) ====================
  {
    floor: 8,
    name: '第 8 层 · 古籍密室',
    subtitle: '大 Boss【未完结古籍魔导书】三阶段终战 · 掉落一阶进阶图纸 · 通关解锁 7 层起点',
    cols: 44,
    rows: 20,
    spawnTile: { tx: 4, ty: 10 },
    stairsTile: { tx: 39, ty: 10 },
    extractTile: null,
    hasExtractionPoint: false,
    isBossFloor: true,
    creditRewardMult: 1.45,
    floorRects: [
      { x0: 2, y0: 8, x1: 12, y1: 12 }, // Entry sanctum corridor
      { x0: 12, y0: 3, x1: 40, y1: 17 }, // Monumental Ancient Grimoire Sanctum
    ],
    bookshelves: [
      [14, 3], [15, 3], [36, 3], [37, 3],
      [14, 17], [15, 17], [36, 17], [37, 17],
    ],
    pillars: [
      [18, 6], [33, 6],
      [18, 14], [33, 14],
    ],
    segments: [
      {
        id: 1,
        triggerTileX: 11.5,
        bannerText: '【最终首领】未完结古籍魔导书苏醒！警惕三阶段变化与红圈预警！',
        spawns: [{ defId: 'boss_grimoire', tx: 28, ty: 10 }],
      },
    ],
  },
];

export function getCh1FloorDef(floorNum: number): Ch1FloorDef {
  const clamped = Math.max(1, Math.min(CH1_TOTAL_FLOORS, Math.floor(floorNum)));
  return CH1_FLOORS[clamped - 1] ?? CH1_FLOORS[0];
}
