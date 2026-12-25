import { GEM_SPECS } from '../../content/crafting/crafting';
import { BASE_HERO } from '../../content/hero';
import { getItemTemplate, ITEM_SETS, MECHANIC_RUNES, RARITY_META } from '../../content/items/items';
import { getPetDef } from '../../content/pets';
import { getTitleDef } from '../../content/titles';
import { EquipSlot, WeaponArchetype } from '../core/types';
import { StatKey, StatPipeline } from '../stats/statPipeline';
import { BuildSummary, ItemInstance, MechanicId, RpgSaveProfile, SpireBlessingDef } from './types';

export function getEnhanceMultiplier(enhanceLevel: number): number {
  // Smooth +9% per enhance level (steady, readable, rewarding at +5/+10/+15)
  return 1 + enhanceLevel * 0.09;
}

/**
 * Single Source of Truth: computes exact final stats, Combat Power (CP),
 * active sets, active mechanism runes/traits, pet aura, and title bonuses
 * directly from an RpgSaveProfile. Used identically in Town UI and Dungeon Combat!
 */
export function computeCharacterBuild(
  profile: RpgSaveProfile,
  runBlessings?: readonly SpireBlessingDef[]
): BuildSummary {
  const pipe = new StatPipeline({ ...BASE_HERO.baseStats });

  // 1. Level scaling (modest, steady RPG progression)
  const lvlBonus = Math.max(0, profile.level - 1);
  pipe.addModifier({ id: 'lvl_hp', sourceId: 'level', stat: 'maxHp', kind: 'flat', value: lvlBonus * 14 });
  pipe.addModifier({ id: 'lvl_dmg', sourceId: 'level', stat: 'damage', kind: 'flat', value: lvlBonus * 2.2 });

  // 2. Free Attribute Points (LOG / FOC / VIT / INS)
  const { log, foc, vit, ins } = profile.allocated;
  if (log > 0) {
    pipe.addModifier({ id: 'attr_log_dmg', sourceId: 'attr', stat: 'damage', kind: 'flat', value: log * 2.4 });
    pipe.addModifier({ id: 'attr_log_cm', sourceId: 'attr', stat: 'critMult', kind: 'flat', value: log * 0.012 });
  }
  if (foc > 0) {
    pipe.addModifier({ id: 'attr_foc_as', sourceId: 'attr', stat: 'attackSpeed', kind: 'pct', value: foc * 0.012 });
    pipe.addModifier({ id: 'attr_foc_cc', sourceId: 'attr', stat: 'critChance', kind: 'flat', value: foc * 0.006 });
    pipe.addModifier({ id: 'attr_foc_ms', sourceId: 'attr', stat: 'moveSpeed', kind: 'flat', value: foc * 1.4 });
  }
  if (vit > 0) {
    pipe.addModifier({ id: 'attr_vit_hp', sourceId: 'attr', stat: 'maxHp', kind: 'flat', value: vit * 16 });
    pipe.addModifier({ id: 'attr_vit_arm', sourceId: 'attr', stat: 'armor', kind: 'flat', value: vit * 0.005 });
  }
  if (ins > 0) {
    pipe.addModifier({ id: 'attr_ins_dmg', sourceId: 'attr', stat: 'damage', kind: 'pct', value: ins * 0.01 });
    pipe.addModifier({ id: 'attr_ins_dash', sourceId: 'attr', stat: 'dashCd', kind: 'flat', value: -ins * 0.015 });
    pipe.addModifier({ id: 'attr_ins_ls', sourceId: 'attr', stat: 'lifesteal', kind: 'flat', value: ins * 0.0025 });
  }

  // 3. Equipped Gear + Enhancement + Affixes + Socketed Gems/Runes
  const mechanicsSet = new Set<MechanicId>();
  const setCounts = new Map<string, number>();
  let weaponArchetype: WeaponArchetype = 'pen_blade';
  let weaponSpriteKey = 'wpn_pen_blade';

  const slots: EquipSlot[] = ['weapon', 'head', 'body', 'hands', 'feet', 'accessory'];
  for (const slot of slots) {
    const item = profile.equipped[slot];
    if (!item) continue;
    const tpl = getItemTemplate(item.templateId);
    const rMeta = RARITY_META[item.rarity];
    const enhMult = getEnhanceMultiplier(item.enhanceLevel);

    if (slot === 'weapon' && tpl.weaponArchetype) {
      weaponArchetype = tpl.weaponArchetype;
      weaponSpriteKey = tpl.spriteKey ?? 'wpn_pen_blade';
    }
    if (tpl.setId) {
      setCounts.set(tpl.setId, (setCounts.get(tpl.setId) ?? 0) + 1);
    }

    // Base item stats scale with rarity & enhancement
    tpl.baseStats.forEach((bs, idx) => {
      const scaled =
        bs.stat === 'damage' || bs.stat === 'maxHp'
          ? bs.value * rMeta.statMult * enhMult
          : bs.value * (1 + (rMeta.statMult - 1) * 0.45) * (1 + item.enhanceLevel * 0.03);
      pipe.addModifier({
        id: `eq_${slot}_base_${idx}`,
        sourceId: `eq_${slot}`,
        stat: bs.stat,
        kind: bs.kind,
        value: scaled,
      });
    });

    // Random affixes
    item.affixes.forEach((af, idx) => {
      pipe.addModifier({
        id: `eq_${slot}_af_${idx}`,
        sourceId: `eq_${slot}`,
        stat: af.stat,
        kind: af.kind,
        value: af.value,
      });
    });

    // Legendary trait
    if (item.legendaryTrait) {
      mechanicsSet.add(item.legendaryTrait);
    }

    // Sockets (Attribute Gems & Mechanism Runes)
    item.sockets.forEach((gem, sIdx) => {
      if (!gem) return;
      if (gem.kind === 'gem' && gem.gemColor && gem.tier) {
        const spec = GEM_SPECS[gem.gemColor];
        const val = spec.tierValues[Math.max(0, Math.min(4, gem.tier - 1))];
        pipe.addModifier({
          id: `eq_${slot}_gem_${sIdx}`,
          sourceId: `eq_${slot}`,
          stat: spec.stat,
          kind: spec.kind,
          value: val,
        });
      } else if (gem.kind === 'rune' && gem.runeId) {
        mechanicsSet.add(gem.runeId);
      }
    });
  }

  // 4. Active Set Bonuses (2pc & 4pc)
  const activeSets: BuildSummary['activeSets'] = [];
  for (const [setId, count] of setCounts.entries()) {
    const def = ITEM_SETS[setId];
    if (!def) continue;
    const activeTiers: number[] = [];
    for (const b of def.bonuses) {
      if (count >= b.pieces) {
        activeTiers.push(b.pieces);
        if (b.modifiers) {
          b.modifiers.forEach((m, idx) => {
            pipe.addModifier({
              id: `set_${setId}_${b.pieces}_${idx}`,
              sourceId: `set_${setId}`,
              stat: m.stat,
              kind: m.kind,
              value: m.value,
            });
          });
        }
        if (b.mechanicId) {
          mechanicsSet.add(b.mechanicId);
        }
      }
    }
    activeSets.push({ setId, name: def.name, count, activeTiers });
  }

  // 5. Active Pet Companion Aura
  const activePet = getPetDef(profile.activePetId);
  let creditBonusPct = 0;
  let pickupRadiusBonus = 0;
  if (activePet) {
    creditBonusPct += activePet.creditBonusPct;
    pickupRadiusBonus += activePet.pickupRadiusBonus;
    activePet.statBonuses.forEach((m, idx) => {
      pipe.addModifier({
        id: `pet_${activePet.id}_${idx}`,
        sourceId: 'pet',
        stat: m.stat,
        kind: m.kind,
        value: m.value,
      });
    });
  }

  // 6. Unlocked Titles Collection Passive Bonuses
  for (const tid of profile.unlockedTitles) {
    const tdef = getTitleDef(tid);
    if (!tdef) continue;
    tdef.passiveBonuses.forEach((m, idx) => {
      pipe.addModifier({
        id: `title_${tid}_${idx}`,
        sourceId: `title_${tid}`,
        stat: m.stat,
        kind: m.kind,
        value: m.value,
      });
    });
  }
  const activeTitle = getTitleDef(profile.activeTitleId);

  // 6.5. Temporary Spire Run Blessings (active only during current Trial Spire run)
  if (runBlessings && runBlessings.length > 0) {
    runBlessings.forEach((bl, bIdx) => {
      bl.modifiers.forEach((m, mIdx) => {
        pipe.addModifier({
          id: `spire_bl_${bl.id}_${bIdx}_${mIdx}`,
          sourceId: `spire_${bl.id}`,
          stat: m.stat,
          kind: m.kind,
          value: m.value,
        });
      });
    });
  }

  // 7. Static stat effects of active Mechanics (e.g. Overclock uncaps attackSpeed, Titan Thorns converts maxHp -> damage)
  const activeMechanics = Array.from(mechanicsSet);
  if (mechanicsSet.has('mech_overclock')) {
    pipe.setUncapped('attackSpeed', true);
    pipe.addModifier({
      id: 'mech_overclock_as',
      sourceId: 'mech',
      stat: 'attackSpeed',
      kind: 'pct',
      value: 0.35,
    });
  }
  if (mechanicsSet.has('mech_titan_thorns')) {
    pipe.addConvert({
      id: 'mech_titan_conv',
      sourceId: 'mech',
      from: 'maxHp',
      to: 'damage',
      ratio: 0.06,
    });
  }

  const stats = pipe.snapshot();
  const combatPower = calculateCombatPower(stats, activeMechanics);

  return {
    stats,
    combatPower,
    weaponArchetype,
    weaponSpriteKey,
    activeSets,
    activeMechanics,
    activePet,
    activeTitle,
    creditBonusPct,
    pickupRadiusBonus,
  };
}

export function calculateCombatPower(stats: Record<StatKey, number>, activeMechanics: MechanicId[]): number {
  // Meaningful DPS + EHP + Mechanics CP formula that tracks actual dungeon combat power closely
  const avgCritMult = 1 + stats.critChance * (stats.critMult - 1);
  const effectiveDps = stats.damage * stats.attackSpeed * avgCritMult;
  const effectiveHp = stats.maxHp / Math.max(0.22, 1 - stats.armor);
  const sustainMult = 1 + stats.lifesteal * 2.2;
  const mobilityBonus = Math.max(0, (stats.moveSpeed - 250) * 0.25) + Math.max(0, (2.2 - stats.dashCd) * 35);

  let mechBonus = 0;
  for (const m of activeMechanics) {
    mechBonus += MECHANIC_RUNES[m]?.cpValue ?? 150;
  }

  const cp = effectiveDps * 2.85 + effectiveHp * 0.28 * sustainMult + mobilityBonus + mechBonus;
  return Math.max(10, Math.round(cp));
}

export function previewEquipDelta(
  profile: RpgSaveProfile,
  candidate: ItemInstance
): { currentCp: number; nextCp: number; cpDelta: number; statDiffs: Partial<Record<StatKey, number>> } {
  const current = computeCharacterBuild(profile);
  const nextProfile: RpgSaveProfile = {
    ...profile,
    equipped: {
      ...profile.equipped,
      [candidate.slot]: candidate,
    },
  };
  const next = computeCharacterBuild(nextProfile);
  const keys: StatKey[] = ['damage', 'maxHp', 'attackSpeed', 'critChance', 'critMult', 'armor', 'lifesteal', 'moveSpeed'];
  const statDiffs: Partial<Record<StatKey, number>> = {};
  for (const k of keys) {
    const diff = next.stats[k] - current.stats[k];
    if (Math.abs(diff) > 0.0005) statDiffs[k] = diff;
  }
  return {
    currentCp: current.combatPower,
    nextCp: next.combatPower,
    cpDelta: next.combatPower - current.combatPower,
    statDiffs,
  };
}

export function formatItemSummaryStats(item: ItemInstance): Array<{ label: string; valueText: string; isBase: boolean }> {
  const tpl = getItemTemplate(item.templateId);
  const rMeta = RARITY_META[item.rarity];
  const enhMult = getEnhanceMultiplier(item.enhanceLevel);
  const rows: Array<{ label: string; valueText: string; isBase: boolean }> = [];

  const statNameMap: Record<StatKey, string> = {
    damage: '攻击力',
    maxHp: '最大生命',
    attackSpeed: '攻击速度',
    critChance: '暴击率',
    critMult: '暴击伤害',
    armor: '护甲减伤',
    lifesteal: '生命偷取',
    moveSpeed: '移动速度',
    dashCd: '翻滚冷却',
    projectileSpeed: '弹速',
    scale: '体型',
  };

  for (const bs of tpl.baseStats) {
    const scaled =
      bs.stat === 'damage' || bs.stat === 'maxHp'
        ? bs.value * rMeta.statMult * enhMult
        : bs.value * (1 + (rMeta.statMult - 1) * 0.45) * (1 + item.enhanceLevel * 0.03);
    const isPct =
      bs.kind === 'pct' ||
      bs.stat === 'critChance' ||
      bs.stat === 'critMult' ||
      bs.stat === 'armor' ||
      bs.stat === 'lifesteal';
    const text = isPct
      ? `${scaled >= 0 ? '+' : ''}${Math.round(scaled * 100)}%`
      : bs.stat === 'dashCd'
        ? `${scaled.toFixed(2)}s`
        : `${scaled >= 0 ? '+' : ''}${Math.round(scaled)}`;
    rows.push({ label: statNameMap[bs.stat], valueText: text, isBase: true });
  }

  for (const af of item.affixes) {
    const isPct =
      af.kind === 'pct' ||
      af.stat === 'critChance' ||
      af.stat === 'critMult' ||
      af.stat === 'armor' ||
      af.stat === 'lifesteal';
    const text = isPct
      ? `${af.value >= 0 ? '+' : ''}${Math.round(af.value * 100)}%`
      : `${af.value >= 0 ? '+' : ''}${Math.round(af.value)}`;
    rows.push({ label: af.label, valueText: text, isBase: false });
  }

  return rows;
}
