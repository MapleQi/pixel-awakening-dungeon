import { formatGemAllBonuses, GEM_SPECS } from '../../content/crafting/crafting';
import { BASE_HERO } from '../../content/hero';
import { ALL_EQUIP_SLOTS, getItemTemplate } from '../../content/items/items';
import { getPetDef } from '../../content/pets';
import { getTitleDef } from '../../content/titles';
import { resolveWeaponAttackDef } from '../../content/weapons/attackDefs';
import { WeaponArchetype } from '../core/types';
import { computeArmorMitigation, StatKey, StatPipeline } from '../stats/statPipeline';
import { BuildSummary, HeroPaletteId, HeroVisualLoadout, ItemInstance, RpgSaveProfile } from './types';

/**
 * Exact Enhancement Multiplier: +5% per level (+20 = 2.0x base stats, scales BOTH dual stats together!).
 */
export function getEnhanceMultiplier(enhanceLevel: number): number {
  return 1 + enhanceLevel * 0.05;
}

const ARCHETYPE_COLORS: Record<WeaponArchetype, number> = {
  sword: 0xf97316,
  gun: 0x38bdf8,
  staff: 0xa78bfa,
};

const OUTFIT_LABELS: Record<HeroPaletteId, string> = {
  academy_default: '一阶·旧书库见习服',
  librarian: '二阶·秘银书库礼装',
  alchemist: '炼金翡翠大衣',
  iron_guard: '铁血玄钢战袍',
  chronos: '时律星辰圣袍',
};

function resolveHeroVisualLoadout(profile: RpgSaveProfile, weaponArchetype: WeaponArchetype): HeroVisualLoadout {
  const wpnItem = profile.equipped.weapon;
  const bodyItem = profile.equipped.body;
  const wpnTpl = wpnItem ? getItemTemplate(wpnItem.templateId) : null;
  const bodyTpl = bodyItem ? getItemTemplate(bodyItem.templateId) : null;

  const paletteId: HeroPaletteId = (bodyTpl?.tier ?? 1) >= 2 ? 'librarian' : 'academy_default';
  const weaponTier = wpnTpl?.tier ?? 1;
  const weaponEnhance = wpnItem?.enhanceLevel ?? 0;
  const weaponAccentColor = ARCHETYPE_COLORS[weaponArchetype];

  let auraTier: 0 | 1 | 2 = 0;
  if (weaponTier >= 2 || weaponEnhance >= 16) auraTier = 2;
  else if (weaponEnhance >= 11) auraTier = 1;

  return {
    paletteId,
    outfitLabel: OUTFIT_LABELS[paletteId],
    weaponTier,
    weaponRarity: wpnItem?.rarity ?? 'common',
    weaponEnhance,
    weaponAccentColor,
    weaponSpriteTint: weaponTier >= 2 ? 0xdcf7ff : 0xffffff,
    trailColor: weaponTier >= 2 ? 0x38d9ff : weaponAccentColor,
    hasEnhancedTrail: weaponTier >= 2 || weaponEnhance >= 11,
    auraTier,
    auraColor: weaponTier >= 2 ? 0x78c6ff : weaponAccentColor,
  };
}

/**
 * Single Source of Truth for Character Stats & Combat Power.
 * - Lv.1 + full T1 (+0) starter 6-slot dual-stat gear:
 *   - Max HP: 110 base + 20 head + 45 body + 25 legs = EXACT 200
 *   - Sword: 20 base dmg / 1.8/s; Gun: 8 base dmg / 4.5/s; Staff: 36 base dmg / 1.0/s (~36 base DPS)
 *   - All percentage stats strictly hard-capped (attackSpeed +50% -> 1.5, critChance 80%, moveSpeed +50% -> 390)
 *   - Enhancement (+5%/level) scales BOTH dual stats together cleanly
 *   - 3 dual-stat gems (red / blue / green), 1 socket per gear (6 total)
 */
export function computeCharacterBuild(profile: RpgSaveProfile): BuildSummary {
  const pipe = new StatPipeline({ ...BASE_HERO.baseStats });

  // 1. Modest level scaling (Lv.1 adds 0 so baseline is exact!)
  const lvlBonus = Math.max(0, profile.level - 1);
  if (lvlBonus > 0) {
    pipe.addModifier({ id: 'lvl_hp', sourceId: 'level', stat: 'maxHp', kind: 'flat', value: lvlBonus * 5 });
    pipe.addModifier({ id: 'lvl_arm', sourceId: 'level', stat: 'armor', kind: 'flat', value: lvlBonus * 1 });
  }

  // 2. Allocated attribute points (4 pts per level up; starts at 0 so Lv.1 baseline is exact!)
  const { log, foc, vit, ins } = profile.allocated;
  if (log > 0) {
    pipe.addModifier({ id: 'attr_log_dmg', sourceId: 'attr', stat: 'damage', kind: 'pct', value: log * 0.01 });
    pipe.addModifier({ id: 'attr_log_cm', sourceId: 'attr', stat: 'critMult', kind: 'flat', value: log * 0.005 });
  }
  if (foc > 0) {
    pipe.addModifier({ id: 'attr_foc_as', sourceId: 'attr', stat: 'attackSpeed', kind: 'pct', value: foc * 0.006 });
    pipe.addModifier({ id: 'attr_foc_cc', sourceId: 'attr', stat: 'critChance', kind: 'flat', value: foc * 0.003 });
    pipe.addModifier({ id: 'attr_foc_ms', sourceId: 'attr', stat: 'moveSpeed', kind: 'flat', value: foc * 0.8 });
  }
  if (vit > 0) {
    pipe.addModifier({ id: 'attr_vit_hp', sourceId: 'attr', stat: 'maxHp', kind: 'flat', value: vit * 8 });
    pipe.addModifier({ id: 'attr_vit_arm', sourceId: 'attr', stat: 'armor', kind: 'flat', value: vit * 1.5 });
  }
  if (ins > 0) {
    pipe.addModifier({ id: 'attr_ins_dmg', sourceId: 'attr', stat: 'damage', kind: 'pct', value: ins * 0.006 });
    pipe.addModifier({ id: 'attr_ins_cm', sourceId: 'attr', stat: 'critMult', kind: 'flat', value: ins * 0.005 });
  }

  // 3. 6-Slot Dual-Stat Equipped Gear + +5%/level Enhancement + Dual-Stat Socketed Gems (1 socket/slot)
  let weaponArchetype: WeaponArchetype = 'sword';
  let weaponSpriteKey = 'wpn_sword';

  for (const slot of ALL_EQUIP_SLOTS) {
    const item = profile.equipped[slot];
    if (!item) continue;
    const tpl = getItemTemplate(item.templateId);
    const enhMult = getEnhanceMultiplier(item.enhanceLevel);

    if (slot === 'weapon' && tpl.weaponArchetype) {
      weaponArchetype = tpl.weaponArchetype;
      weaponSpriteKey = tpl.spriteKey ?? 'wpn_sword';
    }

    tpl.baseStats.forEach((bs, idx) => {
      const scaled = bs.value * enhMult;
      pipe.addModifier({
        id: `eq_${slot}_base_${idx}`,
        sourceId: `eq_${slot}`,
        stat: bs.stat,
        kind: bs.kind,
        value: scaled,
      });
    });

    item.sockets.slice(0, 1).forEach((gem, sIdx) => {
      if (!gem) return;
      const spec = GEM_SPECS[gem.gemColor];
      if (!spec) return;
      const tierIdx = Math.max(0, Math.min(4, gem.tier - 1));
      spec.bonuses.forEach((bonus, bIdx) => {
        pipe.addModifier({
          id: `eq_${slot}_gem_${sIdx}_${bIdx}`,
          sourceId: `eq_${slot}`,
          stat: bonus.stat,
          kind: bonus.kind,
          value: bonus.tierValues[tierIdx],
        });
      });
    });
  }

  // 4. Active Pet Aura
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

  // 5. Unlocked Titles Collection Passive Bonuses (title_freshman = 0 bonus so Lv.1 stays exact!)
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

  const stats = pipe.snapshot();
  const armorDrPreview = computeArmorMitigation(stats.armor, 1);
  const combatPower = calculateCombatPower(stats, weaponArchetype, armorDrPreview);
  const visualLoadout = resolveHeroVisualLoadout(profile, weaponArchetype);

  return {
    stats,
    combatPower,
    armorDrPreview,
    weaponArchetype,
    weaponSpriteKey,
    visualLoadout,
    activePet,
    activeTitle,
    creditBonusPct,
    pickupRadiusBonus,
  };
}

export function calculateCombatPower(
  stats: Record<StatKey, number>,
  archetype: WeaponArchetype,
  armorDr?: number
): number {
  const rate = resolveWeaponAttackDef(archetype).attacksPerSec;
  const avgCritMult = 1 + stats.critChance * (stats.critMult - 1);
  const effectiveDps = stats.damage * rate * stats.attackSpeed * avgCritMult;
  const dr = armorDr ?? computeArmorMitigation(stats.armor, 1);
  const effectiveHp = stats.maxHp / Math.max(0.35, 1 - dr);
  const cp = effectiveDps * 2.4 + effectiveHp * 0.35;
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
  const keys: StatKey[] = ['damage', 'maxHp', 'attackSpeed', 'critChance', 'critMult', 'armor', 'moveSpeed'];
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
  const enhMult = getEnhanceMultiplier(item.enhanceLevel);
  const rows: Array<{ label: string; valueText: string; isBase: boolean }> = [];

  const statNameMap: Record<StatKey, string> = {
    damage: '攻击力',
    maxHp: '最大生命',
    attackSpeed: '攻击速度',
    critChance: '暴击率',
    critMult: '暴击伤害',
    armor: '防御力',
    lifesteal: '生命偷取',
    moveSpeed: '移动速度',
    dashCd: '冲刺冷却',
    projectileSpeed: '弹速',
    scale: '体型',
  };

  for (const bs of tpl.baseStats) {
    const scaled = bs.value * enhMult;
    const isPct =
      bs.kind === 'pct' ||
      bs.stat === 'critChance' ||
      bs.stat === 'critMult' ||
      bs.stat === 'lifesteal';
    const text = isPct
      ? `${scaled >= 0 ? '+' : ''}${(scaled * 100).toFixed(scaled * 100 % 1 === 0 ? 0 : 1)}%`
      : `${scaled >= 0 ? '+' : ''}${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}`;
    rows.push({ label: statNameMap[bs.stat], valueText: text, isBase: true });
  }

  for (const g of item.sockets) {
    if (!g) continue;
    const spec = GEM_SPECS[g.gemColor];
    if (!spec) continue;
    rows.push({
      label: `Lv.${g.tier} ${spec.name}`,
      valueText: formatGemAllBonuses(g.gemColor, g.tier),
      isBase: false,
    });
  }

  return rows;
}
