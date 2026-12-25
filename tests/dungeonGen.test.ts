import { describe, expect, it } from 'vitest';
import { SeededRNG } from '../src/sim/core/rng';
import { generateDungeonFloor, sampleSpireSpawnPoint } from '../src/sim/world/dungeonGen';
import { TILE_SIZE, TileType } from '../src/sim/world/tileGrid';

describe('Astral Trial Spire Octagonal Arena Generator', () => {
  it('generates valid seamless octagonal Trial Spire domes and safe spawn points across 160 seeds & all 4 chapters', () => {
    for (let ch = 1; ch <= 4; ch++) {
      for (let seed = 1; seed <= 40; seed++) {
        const floor = generateDungeonFloor(ch, seed * 7919 + ch * 31);
        expect(floor.isSpireArena).toBe(true);
        expect(floor.rooms.length).toBe(1);

        // Center astrolabe spawn must be walkable floor
        const cxTile = Math.floor(floor.arenaCenterX / TILE_SIZE);
        const cyTile = Math.floor(floor.arenaCenterY / TILE_SIZE);
        expect(floor.grid.get(cxTile, cyTile)).toBe(TileType.FLOOR);

        // Octagonal corner bevel must NOT be floor
        expect(floor.grid.get(floor.rooms[0].tx0, floor.rooms[0].ty0)).not.toBe(TileType.FLOOR);

        // Sampled enemy spawn points must always land on walkable floor
        const rng = new SeededRNG(seed);
        for (let k = 0; k < 5; k++) {
          const pt = sampleSpireSpawnPoint(floor, rng, floor.arenaCenterX, floor.arenaCenterY, 160);
          const tx = Math.floor(pt.x / TILE_SIZE);
          const ty = Math.floor(pt.y / TILE_SIZE);
          expect(floor.grid.get(tx, ty)).toBe(TileType.FLOOR);
        }
      }
    }
  });
});
