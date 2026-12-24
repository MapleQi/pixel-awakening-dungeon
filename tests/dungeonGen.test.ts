import { describe, expect, it } from 'vitest';
import { generateDungeonFloor, setRoomGatesLocked } from '../src/sim/world/dungeonGen';
import { TileType } from '../src/sim/world/tileGrid';

describe('Multi-Room Procedural Dungeon Generator', () => {
  it('generates 100% connected valid floors across 200 seeds and 3 floors', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const floorIdx = ((seed - 1) % 3) + 1;
      const floor = generateDungeonFloor(floorIdx, seed * 7919);

      expect(floor.rooms.length).toBeGreaterThanOrEqual(6);
      const start = floor.rooms[floor.startRoomId];
      const boss = floor.rooms[floor.bossRoomId];
      expect(start.type).toBe('start');
      expect(boss.type).toBe('boss');
      expect(floor.rooms.some((r) => r.type === 'treasure')).toBe(true);
      expect(floor.rooms.some((r) => r.type === 'shrine')).toBe(true);

      // BFS reachability check over room graph
      const visited = new Set<number>([start.id]);
      const queue = [start.id];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const nb of floor.rooms[cur].neighbors) {
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }
      expect(visited.size).toBe(floor.rooms.length);

      // Verify start & boss centers are walkable floor
      expect(floor.grid.isSolidWorld(start.cx, start.cy)).toBe(false);
      expect(floor.grid.isSolidWorld(boss.cx, boss.cy)).toBe(false);

      // Verify gate locking & unlocking toggles doorway tiles cleanly
      expect(boss.gateTiles.length).toBeGreaterThan(0);
      setRoomGatesLocked(floor.grid, boss, true);
      for (const g of boss.gateTiles) {
        expect(floor.grid.get(g.tx, g.ty)).toBe(TileType.GATE);
      }
      setRoomGatesLocked(floor.grid, boss, false);
      for (const g of boss.gateTiles) {
        expect(floor.grid.get(g.tx, g.ty)).toBe(TileType.FLOOR);
      }
    }
  });
});
