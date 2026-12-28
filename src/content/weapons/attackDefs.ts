import { WeaponArchetype } from '../../sim/core/types';
import { WeaponAttackDef } from '../../sim/rpg/types';

/**
 * Exact Chapter 1 Benchmark Weapon Definitions (3 independent lines):
 * - 剑 (sword): 30 dmg, 1.2/s, fan arc; flame ignite 5/s for 3s
 * - 枪 (gun): 12 dmg, 3.0/s, non-piercing, 12-round mag, 1.2s reload (moveable, cannot shoot)
 * - 法杖 (staff): 55 dmg, 0.65/s, AoE explosion; 20 mana cost (100 max, 10/s regen)
 */
export const WEAPON_ATTACK_DEFS: Record<WeaponArchetype, WeaponAttackDef> = {
  sword: {
    archetype: 'sword',
    delivery: 'melee_fan',
    projShape: 'bullet',
    attacksPerSec: 1.2,
    baseCd: 1 / 1.2,
    speed: 0,
    radius: 0,
    life: 0,
    pierce: 0,
    explosiveRadius: 0,
    meleeRadius: 124,
    meleeArc: 1.95,
    burnDmgPerSec: 5,
    burnDurationSec: 3.0,
    recoil: 6,
    color: 0xf97316,
    sfx: 'slash',
  },
  gun: {
    archetype: 'gun',
    delivery: 'gun_shot',
    projShape: 'bullet',
    attacksPerSec: 3.0,
    baseCd: 1 / 3.0,
    speed: 780,
    radius: 5.5,
    life: 1.05,
    pierce: 0,
    explosiveRadius: 0,
    magSize: 12,
    reloadSec: 1.2,
    recoil: 5,
    color: 0x38bdf8,
    sfx: 'shoot',
  },
  staff: {
    archetype: 'staff',
    delivery: 'staff_blast',
    projShape: 'star_orb',
    attacksPerSec: 0.65,
    baseCd: 1 / 0.65,
    speed: 580,
    radius: 9,
    life: 1.25,
    pierce: 0,
    explosiveRadius: 96,
    manaCost: 20,
    recoil: 7,
    shakeMag: 3.0,
    color: 0xa78bfa,
    sfx: 'explosion',
  },
};

export function resolveWeaponAttackDef(archetype: WeaponArchetype): WeaponAttackDef {
  return WEAPON_ATTACK_DEFS[archetype] ?? WEAPON_ATTACK_DEFS.sword;
}
