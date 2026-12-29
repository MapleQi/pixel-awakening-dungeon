import { WeaponArchetype } from '../../sim/core/types';
import { WeaponAttackDef } from '../../sim/rpg/types';

/**
 * Exact Chapter 1 Benchmark Weapon Definitions (3 independent lines, all ~36 base DPS):
 * - 剑 (sword): 20 dmg, 1.8/s, wide alternating fan arc + flame ignite 5/s for 3s
 * - 枪 (gun): 8 dmg, 4.5/s, non-piercing rapid fire, NO reload
 * - 法杖 (staff): 36 dmg, 1.0/s, AoE explosion, raise-and-charge orb windup, NO mana cost
 */
export const WEAPON_ATTACK_DEFS: Record<WeaponArchetype, WeaponAttackDef> = {
  sword: {
    archetype: 'sword',
    delivery: 'melee_fan',
    projShape: 'bullet',
    attacksPerSec: 1.8,
    baseCd: 1 / 1.8,
    speed: 0,
    radius: 0,
    life: 0,
    pierce: 0,
    explosiveRadius: 0,
    meleeRadius: 96,
    meleeArc: 2 * Math.PI / 3,
    burnRatio: 0.25,
    burnDurationSec: 3.0,
    recoil: 5,
    shakeMag: 1.8,
    color: 0xf97316,
    sfx: 'slash',
    hitSfx: 'hit_sword',
  },
  gun: {
    archetype: 'gun',
    delivery: 'gun_shot',
    projShape: 'bullet',
    attacksPerSec: 4.5,
    baseCd: 1 / 4.5,
    speed: 820,
    radius: 5.5,
    life: 1.0,
    pierce: 0,
    explosiveRadius: 0,
    recoil: 6.5,
    shakeMag: 1.2,
    color: 0x38bdf8,
    sfx: 'shoot',
    hitSfx: 'hit_gun',
  },
  staff: {
    archetype: 'staff',
    delivery: 'staff_blast',
    projShape: 'star_orb',
    attacksPerSec: 1.0,
    baseCd: 1.0,
    speed: 620,
    radius: 9.5,
    life: 1.25,
    pierce: 0,
    explosiveRadius: 96,
    castWindupSec: 0.16,
    recoil: 7.5,
    shakeMag: 3.2,
    color: 0xa78bfa,
    sfx: 'cast_staff',
    hitSfx: 'hit_staff',
  },
};

export function resolveWeaponAttackDef(archetype: WeaponArchetype): WeaponAttackDef {
  return WEAPON_ATTACK_DEFS[archetype] ?? WEAPON_ATTACK_DEFS.sword;
}
