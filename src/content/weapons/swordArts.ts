import { getItemTemplate } from '../items/items';
import type { RpgSaveProfile } from '../../sim/rpg/types';

export const ART_NAMES = ['火焰附加','双刃剑舞','旋风斩','破势重斩','剑气','剑阵','落雷剑','星光轨迹'] as const;
export type SwordArt = 'flame' | 'dual' | 'spin' | 'heavy';
export function swordTier(p: RpgSaveProfile): number {
  const sword = [...Object.values(p.equipped), ...p.inventory].find(item =>
    item && getItemTemplate(item.templateId).weaponArchetype === 'sword');
  return sword?.tier ?? 0;
}
// Only the first two techniques can be selected or restored from a save.
export function equippedSwordArt(p: RpgSaveProfile): SwordArt {
  return p.swordArt === 'dual' && swordTier(p) >= 2 ? 'dual' : 'flame';
}
export function swordStrike(art: SwordArt, swing: number, attacksPerSecond: number) {
  const heavy = art === 'heavy', spin = art === 'spin', dual = art === 'dual';
  const slam = heavy && swing % 3 === 0;
  return {
    arc: (spin ? 360 : dual ? 90 : slam ? 60 : 120) * Math.PI / 180,
    metres: dual ? 2 : slam ? 3 : 2.4,
    ratio: dual ? 0.7 : spin ? 0.8 : slam ? 1.8 : heavy ? 1.45 : 1,
    seconds: (spin ? 0.72 : dual ? 1/1.6 : heavy ? 1/0.75 : 1) / attacksPerSecond,
    moveScale: spin ? 0.75 : 1, slam, spin, dual, heavy, ignite: art === 'flame',
    colour: dual ? 0x83e7f5 : spin ? 0x8bdabe : heavy ? 0xf6c476 : 0xff6329,
  };
}
