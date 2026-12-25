import { TownNpcDef } from '../rpg/types';
import { TILE_SIZE, TileGrid, TileType } from './tileGrid';

export interface TownLampProp {
  x: number;
  y: number;
}

export interface GeneratedTown {
  grid: TileGrid;
  spawnX: number;
  spawnY: number;
  npcs: TownNpcDef[];
  lamps: TownLampProp[];
}

/**
 * Generates the walkable Starlight Academy Plaza (Act I Town Hub).
 * Cozy 28x18 cobblestone courtyard with Mentor, Alchemy Forge, Supply Kiosk,
 * North Trial Portal, and East Sealed Act II Building #99 Elevator Gateway.
 */
export function generateAcademyTown(): GeneratedTown {
  const cols = 28;
  const rows = 18;
  const grid = new TileGrid(cols, rows);

  // Fill interior plaza floor
  for (let ty = 2; ty <= rows - 3; ty++) {
    for (let tx = 2; tx <= cols - 3; tx++) {
      grid.set(tx, ty, TileType.FLOOR);
    }
  }

  // Surround perimeter with Academy courtyard walls
  for (let ty = 1; ty <= rows - 2; ty++) {
    for (let tx = 1; tx <= cols - 2; tx++) {
      if (grid.get(tx, ty) === TileType.VOID) {
        grid.set(tx, ty, TileType.WALL);
      }
    }
  }

  // Decorative Academy courtyard pillars framing the central star plaza
  const pillars: Array<[number, number]> = [
    [10, 5],
    [17, 5],
    [10, 12],
    [17, 12],
  ];
  for (const [px, py] of pillars) {
    grid.set(px, py, TileType.PILLAR);
  }

  const npcs: TownNpcDef[] = [
    {
      id: 'portal_dungeon',
      name: '试炼传送阵',
      roleTag: '出征副本',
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
      id: 'blacksmith',
      name: '炼金主管 · 霍克',
      roleTag: '打造·强化·镶嵌',
      spriteKey: 'npc_blacksmith',
      tileX: 6.5,
      tileY: 13.0,
      glowColor: 0xf59e0b,
    },
    {
      id: 'merchant',
      name: '补给店主 · 莉娜',
      roleTag: '学分商店',
      spriteKey: 'npc_merchant',
      tileX: 21.5,
      tileY: 13.0,
      glowColor: 0x4cb874,
    },
    {
      id: 'portal_tower',
      name: '第 99 号大厦推荐门',
      roleTag: '第二幕入口',
      spriteKey: 'portal_tower',
      tileX: 22.5,
      tileY: 6.2,
      glowColor: 0xf1cf7a,
    },
  ];

  const lamps: TownLampProp[] = [
    { x: 11.5 * TILE_SIZE, y: 2.8 * TILE_SIZE },
    { x: 16.5 * TILE_SIZE, y: 2.8 * TILE_SIZE },
    { x: 4.0 * TILE_SIZE, y: 4.0 * TILE_SIZE },
    { x: 24.0 * TILE_SIZE, y: 4.0 * TILE_SIZE },
    { x: 4.0 * TILE_SIZE, y: 14.5 * TILE_SIZE },
    { x: 24.0 * TILE_SIZE, y: 14.5 * TILE_SIZE },
    { x: 10.6 * TILE_SIZE, y: 9.0 * TILE_SIZE },
    { x: 17.4 * TILE_SIZE, y: 9.0 * TILE_SIZE },
  ];

  return {
    grid,
    spawnX: 14 * TILE_SIZE,
    spawnY: 9.5 * TILE_SIZE,
    npcs,
    lamps,
  };
}
