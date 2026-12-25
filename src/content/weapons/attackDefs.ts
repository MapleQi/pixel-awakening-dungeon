import { WeaponArchetype } from '../../sim/core/types';
import { WeaponAttackDef } from '../../sim/rpg/types';
import { getItemTemplate } from '../items/items';

/**
 * Composable, data-driven Weapon Attack Definitions.
 * Adding new weapons or exotic Legendary attack patterns only requires configuring
 * an archetype or template-level `attackOverride` — zero changes to combat engine code.
 */
export const WEAPON_ATTACK_DEFS: Record<WeaponArchetype, WeaponAttackDef> = {
  pen_blade: {
    archetype: 'pen_blade',
    delivery: 'melee_wave',
    projShape: 'slash_wave',
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.24,
    speed: 620,
    radius: 13,
    life: 0.36,
    pierce: 2,
    homing: 0,
    explosiveRadius: 0,
    damageMult: 1.0,
    waveDamageMult: 0.62,
    meleeRadius: 96,
    meleeArc: 1.9,
    meleeKnockback: 230,
    recoil: 5,
    color: 0x38bdf8,
    sfx: 'slash',
  },
  cube_gun: {
    archetype: 'cube_gun',
    delivery: 'projectile_fan',
    projShape: 'bullet',
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.14,
    speed: 740,
    radius: 6,
    life: 0.85,
    pierce: 0,
    homing: 0,
    explosiveRadius: 0,
    damageMult: 0.86,
    recoil: 4,
    color: 0x38bdf8,
    sfx: 'shoot',
  },
  alch_cannon: {
    archetype: 'alch_cannon',
    delivery: 'mortar_blast',
    projShape: 'rocket',
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.22,
    speed: 520,
    radius: 10,
    life: 0.95,
    pierce: 0,
    homing: 0,
    explosiveRadius: 74,
    damageMult: 1.28,
    recoil: 8,
    color: 0xf97316,
    sfx: 'explosion',
  },
  star_staff: {
    archetype: 'star_staff',
    delivery: 'homing_orb',
    projShape: 'star_orb',
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.26,
    speed: 540,
    radius: 8,
    life: 1.25,
    pierce: 1,
    homing: 7.5,
    explosiveRadius: 0,
    damageMult: 0.96,
    recoil: 4,
    color: 0xc084fc,
    sfx: 'shoot',
  },
};

export function resolveWeaponAttackDef(archetype: WeaponArchetype, templateId?: string): WeaponAttackDef {
  const base = WEAPON_ATTACK_DEFS[archetype] ?? WEAPON_ATTACK_DEFS.pen_blade;
  if (!templateId) return base;
  const tpl = getItemTemplate(templateId);
  if (!tpl.attackOverride) return base;
  return { ...base, ...tpl.attackOverride };
}
