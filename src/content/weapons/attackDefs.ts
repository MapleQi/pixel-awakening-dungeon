import { WeaponArchetype } from '../../sim/core/types';
import { WeaponAttackDef } from '../../sim/rpg/types';
import { getItemTemplate } from '../items/items';

/**
 * Composable, data-driven Weapon Attack Definitions (exact tuned balance).
 * Adding new weapons or exotic Legendary attack patterns only requires configuring
 * an archetype or template-level `attackOverride` — zero changes to combat engine code.
 */
export const WEAPON_ATTACK_DEFS: Record<WeaponArchetype, WeaponAttackDef> = {
  pen_blade: {
    archetype: 'pen_blade',
    delivery: 'melee_wave',
    projShape: 'slash_wave',
    baseCd: 0.34,
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.24,
    speed: 620,
    radius: 10,
    life: 0.34,
    pierce: 2,
    homing: 0,
    explosiveRadius: 0,
    damageMult: 1.15,
    waveDamageMult: 0.65,
    waveColor: 0x67e8f9,
    meleeRadius: 126,
    meleeMultiRadius: 148,
    meleeArc: 1.95,
    meleeMultiArc: 2.45,
    recoil: 7,
    color: 0x38bdf8,
    sfx: 'shoot',
  },
  cube_gun: {
    archetype: 'cube_gun',
    delivery: 'projectile_fan',
    projShape: 'bullet',
    baseCd: 0.21,
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.14,
    jitterRad: 0.025,
    speed: 740,
    useStatProjSpeed: true,
    radius: 6,
    life: 1.15,
    pierce: 0,
    homing: 0,
    explosiveRadius: 0,
    damageMult: 1.0,
    multishotDmgMult: 0.78,
    recoil: 7,
    color: 0x38bdf8,
    sfx: 'shoot',
  },
  alch_cannon: {
    archetype: 'alch_cannon',
    delivery: 'mortar_blast',
    projShape: 'rocket',
    baseCd: 0.56,
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.2,
    speed: 610,
    radius: 9.5,
    life: 1.15,
    pierce: 0,
    homing: 0,
    explosiveRadius: 96,
    damageMult: 1.25,
    multishotDmgMult: 0.85,
    recoil: 7,
    shakeMag: 3.5,
    color: 0xf97316,
    sfx: 'explosion',
  },
  star_staff: {
    archetype: 'star_staff',
    delivery: 'homing_orb',
    projShape: 'star_orb',
    baseCd: 0.3,
    baseCount: 1,
    multishotBonus: 2,
    spreadRad: 0.26,
    speed: 660,
    radius: 8,
    life: 1.3,
    pierce: 1,
    homing: 4.8,
    explosiveRadius: 0,
    damageMult: 1.05,
    multishotDmgMult: 0.8,
    recoil: 7,
    color: 0xa78bfa,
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
