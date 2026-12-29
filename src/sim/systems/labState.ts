import type { LabLayout } from '../../content/dungeon/ch2Floors';
import { TILE_SIZE as T } from '../world/tileGrid';

export type LabEffect = 'acid' | 'spray' | 'jet' | 'charge' | 'green' | 'red' | 'purple' | 'smash' | 'blast' | 'tile' | 'bell';
export interface LabArea {
  kind: LabEffect;
  x: number; y: number; radius: number; angle: number;
  originX: number; originY: number;
  delay: number; windup: number; life: number; duration: number; tick: number;
  damage: number; source: string; owner?: number;
}
export function createLabState(layout: LabLayout) {
  const pos = (t: number) => (t + 0.5) * T;
  const areas: LabArea[] = layout.acid.map(([x,y,r]) => ({
    x: pos(x), y: pos(y), radius: r*T, kind: 'acid', angle: 0, originX: pos(x), originY: pos(y),
    delay: 0, windup: 0, life: Infinity, duration: Infinity, tick: 0, damage: 20, source: '酸液池',
  }));
  return {
    layout, areas, broken: new Set<number>(), time: 0, tide: 0, tideTime: 0, acidCd: 0,
    ventTimers: layout.vents.map((_,i) => 1.5 + i * 1.2),
    pathField: new Int16Array(layout.cols * layout.rows), pathTarget: -1,
  };
}
export type LabState = ReturnType<typeof createLabState>;
