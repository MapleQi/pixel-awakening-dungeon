import { describe, expect, it } from 'vitest';
import { generateDungeonFloor } from '../src/sim/world/dungeonGen';
import { TileType } from '../src/sim/world/tileGrid';

describe('Academy Multi-Room Dungeon Generator', () => {
  it('generates 100% reachable rooms across 160 seeds and all 4 Academy chapters', () => {
    for (let ch = 1; ch <= 4; ch++) {
      for (let seed = 1; seed <= 40; seed++) {
        const floor = generateDungeonFloor(ch, seed * 7919 + ch * 31);
        expect(floor.rooms.length).toBeGreaterThanOrEqual(5);
        expect(floor.bossRoomId).not.toBe(floor.startRoomId);

        // BFS from start room
        const visited = new Set<number>([floor.startRoomId]);
        const q = [floor.startRoomId];
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const nb of floor.rooms[cur].neighbors) {
            if (!visited.has(nb)) {
              visited.add(nb);
              q.push(nb);
            }
          }
        }
        expect(visited.size).toBe(floor.rooms.length);

        // Verify start & boss centers are walkable floor tiles
        const start = floor.rooms[floor.startRoomId];
        const boss = floor.rooms[floor.bossRoomId];
        expect(floor.grid.get(Math.floor((start.tx0 + start.tx1) / 2), Math.floor((start.ty0 + start.ty1) / 2))).toBe(
          TileType.FLOOR
        );
        expect(floor.grid.get(Math.floor((boss.tx0 + boss.tx1) / 2), Math.floor((boss.ty0 + boss.ty1) / 2))).toBe(
          TileType.FLOOR
        );
      }
    }
  });
});
