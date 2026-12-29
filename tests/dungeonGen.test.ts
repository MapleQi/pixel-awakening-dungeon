import { describe, expect, it } from 'vitest';
import { CH1_FLOORS, CH1_TOTAL_FLOORS } from '../src/content/dungeon/ch1Floors';
import { generateLibraryFloor, isTileReachable } from '../src/sim/world/dungeonGen';
import { TILE_SIZE } from '../src/sim/world/tileGrid';

describe('Chapter 1 Old Library 8-Floor Linear Dungeon Generation', () => {
  it('generates all 8 floors with guaranteed BFS reachability from spawn to every monster, stairs, and extraction altar', () => {
    expect(CH1_FLOORS.length).toBe(CH1_TOTAL_FLOORS);
    expect(CH1_TOTAL_FLOORS).toBe(8);

    for (let f = 1; f <= 8; f++) {
      const floor = generateLibraryFloor(f, 2026 + f);
      const { spawnTile, stairsTile, extractTile, hasExtractionPoint } = floor.floorDef;

      // Extraction & checkpoint beacons strictly on Floors 4 and 8!
      const shouldHaveExtract = f === 4 || f === 8;
      expect(hasExtractionPoint).toBe(shouldHaveExtract);
      expect(extractTile !== null).toBe(shouldHaveExtract);

      // Reachability: spawn -> stairs
      expect(isTileReachable(floor.grid, spawnTile.tx, spawnTile.ty, stairsTile.tx, stairsTile.ty)).toBe(true);

      // Reachability: spawn -> extraction altar (when present)
      if (extractTile) {
        expect(isTileReachable(floor.grid, spawnTile.tx, spawnTile.ty, extractTile.tx, extractTile.ty)).toBe(true);
      }

      // Reachability: spawn -> every encounter monster spawn point
      for (const seg of floor.segments) {
        for (const sp of seg.spawns) {
          const tx = Math.floor(sp.x / TILE_SIZE);
          const ty = Math.floor(sp.y / TILE_SIZE);
          expect(isTileReachable(floor.grid, spawnTile.tx, spawnTile.ty, tx, ty)).toBe(true);
        }
      }
    }
  });

  it('matches the exact 8-floor monster roster, boss placement, and ~15 mobs per normal floor', () => {
    const countFloor = (f: number) =>
      CH1_FLOORS[f - 1].segments.flatMap((s) => s.spawns).map((s) => s.defId);

    // Floor 1: ONLY paper_imp, 3 segments, 15 mobs
    const f1 = countFloor(1);
    expect(CH1_FLOORS[0].segments.length).toBe(3);
    expect(f1.length).toBe(15);
    expect(f1.every((id) => id === 'paper_imp')).toBe(true);

    // Floor 2: paper_imp + ink_spitter (15 mobs)
    const f2 = countFloor(2);
    expect(f2.length).toBe(15);
    expect(f2).toContain('ink_spitter');
    expect(f2).not.toContain('bookshelf_guard');

    // Floor 3: bookshelf maze (15 mobs)
    expect(countFloor(3).length).toBe(15);

    // Floor 4: Mini-Boss Catalog Manager ONLY appears on Floor 4
    const f4 = countFloor(4);
    expect(f4.filter((id) => id === 'mini_boss_catalog').length).toBe(1);

    // Floor 5: Bookshelf Guard first appears here
    const f5 = countFloor(5);
    expect(f5.filter((id) => id === 'bookshelf_guard').length).toBeGreaterThanOrEqual(3);

    // Floor 6: Ink Corridor has highest ink_spitter count
    const f6Spitters = countFloor(6).filter((id) => id === 'ink_spitter').length;
    const f2Spitters = f2.filter((id) => id === 'ink_spitter').length;
    expect(f6Spitters).toBe(f2Spitters * 2);

    // Exactly one pair in the final mixed encounter, not two per segment.
    expect(countFloor(7).filter(id => id === 'bookshelf_guard')).toHaveLength(2);
    const last = CH1_FLOORS[6].segments.at(-1)!.spawns;
    expect(last.filter(s => s.defId === 'bookshelf_guard')).toHaveLength(2);
    expect(last.some(s => s.defId === 'ink_spitter')).toBe(true);

    // Floor 8: Final Boss Grimoire strictly on Floor 8
    const f8 = countFloor(8);
    expect(f8).toEqual(['boss_grimoire']);
  });
});
