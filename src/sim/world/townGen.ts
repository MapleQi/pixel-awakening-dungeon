import { ACADEMY_TOWN_DEF } from '../../content/registry/actRegistry';
import { TownNpcDef, TownSceneDef } from '../rpg/types';
import { TILE_SIZE, TileGrid, TileType } from './tileGrid';

export interface TownLampProp {
  x: number;
  y: number;
}

export interface GeneratedTown {
  def: TownSceneDef;
  grid: TileGrid;
  spawnX: number;
  spawnY: number;
  npcs: TownNpcDef[];
  lamps: TownLampProp[];
}

/**
 * Generates a walkable Town Hub directly from any data-driven TownSceneDef.
 * Act I (Starlight Academy Plaza) and future Acts (e.g. Building #99 Lobby)
 * share this exact generator with zero duplicated geometry logic.
 */
export function generateTownFromDef(def: TownSceneDef): GeneratedTown {
  const grid = new TileGrid(def.cols, def.rows);

  // Fill interior plaza floor
  for (let ty = 2; ty <= def.rows - 3; ty++) {
    for (let tx = 2; tx <= def.cols - 3; tx++) {
      grid.set(tx, ty, TileType.FLOOR);
    }
  }

  // Surround perimeter with courtyard walls
  for (let ty = 1; ty <= def.rows - 2; ty++) {
    for (let tx = 1; tx <= def.cols - 2; tx++) {
      if (grid.get(tx, ty) === TileType.VOID) {
        grid.set(tx, ty, TileType.WALL);
      }
    }
  }

  // Place structural pillars
  for (const [px, py] of def.pillars) {
    grid.set(px, py, TileType.PILLAR);
  }

  return {
    def,
    grid,
    spawnX: def.spawnTile.x * TILE_SIZE,
    spawnY: def.spawnTile.y * TILE_SIZE,
    npcs: def.npcs,
    lamps: def.lamps.map((l) => ({ x: l.tileX * TILE_SIZE, y: l.tileY * TILE_SIZE })),
  };
}

/** Backwards-compatible helper for Act I Starlight Academy Plaza. */
export function generateAcademyTown(): GeneratedTown {
  return generateTownFromDef(ACADEMY_TOWN_DEF);
}
