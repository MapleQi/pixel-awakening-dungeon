import { ACT1_CHAPTERS } from '../../content/acts/act1_academy';
import {
  AFFIX_POOL,
  getItemTemplate,
  ITEM_TEMPLATES,
  MECHANIC_RUNES,
  RARITY_META,
} from '../../content/items/items';
import { Difficulty, EquipSlot, ItemRarity } from '../core/types';
import { SeededRNG } from '../core/rng';
import { GemColor, GemInstance, ItemInstance, MechanicId, StatAffix } from './types';

let uidSeq = 1;
export function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq.toString(36)}`;
}

export function formatStatValue(stat: string, kind: 'flat' | 'pct', val: number): string {
  const isPctStat =
    kind === 'pct' ||
    stat === 'critChance' ||
    stat === 'critMult' ||
    stat === 'lifesteal';
  if (isPctStat) {
    const sign = val >= 0 ? '+' : '';
    return `${sign}${Math.round(val * 100)}%`;
  }
  const sign = val >= 0 ? '+' : '';
  const rounded = Math.abs(val) < 1 ? val.toFixed(2) : String(Math.round(val));
  return `${sign}${rounded}`;
}

export function statDisplayName(stat: string): string {
  const map: Record<string, string> = {
    damage: '攻击力',
    maxHp: '最大生命',
    attackSpeed: '攻击速度',
    critChance: '暴击率',
    critMult: '暴击伤害',
    armor: '护甲值',
    lifesteal: '生命偷取',
    moveSpeed: '移动速度',
    dashCd: '翻滚冷却',
    projectileSpeed: '弹速',
    scale: '体型',
  };
  return map[stat] ?? stat;
}

export function rollAffixesForItem(
  tier: number,
  rarity: ItemRarity,
  count: number,
  rng: SeededRNG,
  lockedAffix?: StatAffix | null,
  lockedIndex = -1
): StatAffix[] {
  const meta = RARITY_META[rarity];
  const affixes: StatAffix[] = [];
  const usedKeys = new Set<string>();
  if (lockedAffix) {
    usedKeys.add(`${lockedAffix.stat}:${lockedAffix.kind}`);
  }
  for (let i = 0; i < count; i++) {
    if (lockedAffix && i === lockedIndex) {
      affixes.push({ ...lockedAffix });
      continue;
    }
    const candidates = AFFIX_POOL.filter((a) => !usedKeys.has(`${a.stat}:${a.kind}`));
    if (candidates.length === 0) break;
    const pick = rng.pick(candidates);
    usedKeys.add(`${pick.stat}:${pick.kind}`);
    const tierFactor = Math.pow(pick.scalePerTier, tier - 1);
    const rarityBoost = 1 + (meta.statMult - 1) * 0.45;
    const raw = rng.range(pick.baseMin, pick.baseMax) * tierFactor * rarityBoost;
    const isIntegerStat =
      pick.kind === 'flat' &&
      pick.stat !== 'critChance' &&
      pick.stat !== 'critMult' &&
      pick.stat !== 'lifesteal';
    const value = isIntegerStat ? Math.max(1, Math.round(raw)) : Math.round(raw * 1000) / 1000;
    affixes.push({
      stat: pick.stat,
      kind: pick.kind,
      value,
      label: pick.label,
    });
  }
  return affixes;
}

export function createItemInstance(
  templateId: string,
  rarity: ItemRarity,
  rng: SeededRNG,
  opts?: { itemLevel?: number; locked?: boolean }
): ItemInstance {
  const tpl = getItemTemplate(templateId);
  const meta = RARITY_META[rarity];
  const itemLevel = opts?.itemLevel ?? Math.max(1, (tpl.tier - 1) * 5 + 1);

  const affixes = rollAffixesForItem(tpl.tier, rarity, meta.affixCount, rng);

  let legendaryTrait: MechanicId | undefined;
  if (rarity === 'legendary') {
    if (tpl.defaultLegendaryTrait) {
      legendaryTrait = tpl.defaultLegendaryTrait;
    } else {
      const runeKeys = Object.keys(MECHANIC_RUNES) as MechanicId[];
      legendaryTrait = rng.pick(runeKeys);
    }
  }

  const sockets: Array<GemInstance | null> = Array.from({ length: meta.sockets }, () => null);
  return {
    uid: nextUid('itm'),
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    itemLevel,
    affixes,
    enhanceLevel: 0,
    enhancePity: 0,
    socketCount: meta.sockets,
    sockets,
    legendaryTrait,
    locked: opts?.locked ?? false,
  };
}

export function createStarterEquipped(rng: SeededRNG): Partial<Record<EquipSlot, ItemInstance>> {
  return {
    weapon: createItemInstance('wpn_pen_t1', 'common', rng, { itemLevel: 1 }),
    body: createItemInstance('body_t1', 'common', rng, { itemLevel: 1 }),
    feet: createItemInstance('feet_t1', 'common', rng, { itemLevel: 1 }),
  };
}

export function rollDungeonEquipDrop(
  chapterIndex: number,
  difficulty: Difficulty,
  source: 'normal' | 'elite' | 'chest' | 'boss',
  rng: SeededRNG
): ItemInstance {
  const ch = ACT1_CHAPTERS.find((c) => c.index === chapterIndex) ?? ACT1_CHAPTERS[0];
  // Hardcore slow-burn rarity weights: normal monsters mostly common/uncommon, bosses & higher difficulties roll rare/epic/legendary
  const diffShift = difficulty === 'nightmare' ? 2 : difficulty === 'elite' ? 1 : 0;
  let weights: Array<{ r: ItemRarity; w: number }>;
  if (source === 'boss') {
    weights = [
      { r: 'uncommon', w: Math.max(5, 32 - diffShift * 12) },
      { r: 'rare', w: 46 },
      { r: 'epic', w: 18 + diffShift * 12 + chapterIndex * 3 },
      { r: 'legendary', w: Math.max(0, (chapterIndex >= 2 ? 3 : 1) + diffShift * 5 + (chapterIndex === 4 ? 7 : 0)) },
    ];
  } else if (source === 'chest' || source === 'elite') {
    weights = [
      { r: 'common', w: Math.max(8, 30 - diffShift * 10) },
      { r: 'uncommon', w: 45 },
      { r: 'rare', w: 20 + diffShift * 8 },
      { r: 'epic', w: 4 + diffShift * 6 + (chapterIndex >= 3 ? 4 : 0) },
      { r: 'legendary', w: diffShift >= 1 && chapterIndex >= 2 ? 1.5 + diffShift : 0 },
    ];
  } else {
    weights = [
      { r: 'common', w: Math.max(25, 62 - diffShift * 14) },
      { r: 'uncommon', w: 30 + diffShift * 6 },
      { r: 'rare', w: 7 + diffShift * 6 },
      { r: 'epic', w: diffShift >= 1 ? 1.5 + diffShift * 2 : 0.4 },
      { r: 'legendary', w: 0 },
    ];
  }

  let total = 0;
  for (const x of weights) total += x.w;
  let roll = rng.next() * total;
  let rarity: ItemRarity = 'common';
  for (const x of weights) {
    roll -= x.w;
    if (roll <= 0) {
      rarity = x.r;
      break;
    }
  }

  // Pick tier appropriate for chapter (with small chance to drop current or previous tier)
  const maxTier = Math.min(4, chapterIndex);
  const minTier = Math.max(1, chapterIndex - (source === 'boss' ? 0 : 1));
  const pool = ITEM_TEMPLATES.filter((t) => {
    if (t.tier < minTier || t.tier > maxTier) return false;
    // Bias bosses toward their chapter's signature set items
    return true;
  });

  let chosen = rng.pick(pool);
  if (source === 'boss' && ch.setId && rng.chance(0.55)) {
    const setPool = pool.filter((t) => t.setId === ch.setId);
    if (setPool.length > 0) chosen = rng.pick(setPool);
  }

  const itemLevel = ch.recLevel[difficulty] + rng.int(0, 2);
  return createItemInstance(chosen.id, rarity, rng, { itemLevel });
}

export function createGemInstance(color: GemColor, tier: number): GemInstance {
  return {
    uid: nextUid('gem'),
    kind: 'gem',
    gemColor: color,
    tier: Math.max(1, Math.min(5, tier)),
  };
}

export function createRuneInstance(runeId: MechanicId): GemInstance {
  return {
    uid: nextUid('rune'),
    kind: 'rune',
    runeId,
  };
}

export function rollDungeonGemOrRune(chapterIndex: number, difficulty: Difficulty, isBoss: boolean, rng: SeededRNG): GemInstance {
  const runeChance = isBoss
    ? chapterIndex >= 2
      ? 0.45
      : 0.22
    : difficulty === 'nightmare'
      ? 0.14
      : 0.04;
  if (rng.chance(runeChance)) {
    const pool: MechanicId[] = [
      'mech_multishot',
      'mech_chain_lightning',
      'mech_soul_orbs',
      'mech_titan_thorns',
      'mech_explosive_burst',
      'mech_overclock',
    ];
    return createRuneInstance(rng.pick(pool));
  }
  const colors: GemColor[] = ['red', 'yellow', 'green', 'purple'];
  const tier =
    chapterIndex >= 4 && difficulty !== 'normal'
      ? rng.chance(0.45)
        ? 3
        : 2
      : chapterIndex >= 2 && (isBoss || difficulty !== 'normal')
        ? rng.chance(0.4)
          ? 2
          : 1
        : 1;
  return createGemInstance(rng.pick(colors), tier);
}

export function getSalvageValue(item: ItemInstance): { credits: number; enhanceStones: number } {
  const tpl = getItemTemplate(item.templateId);
  const rarityScore: Record<ItemRarity, number> = {
    common: 1,
    uncommon: 2,
    rare: 4,
    epic: 8,
    legendary: 18,
  };
  const r = rarityScore[item.rarity];
  const credits = Math.round((12 + tpl.tier * 14) * r + item.enhanceLevel * 25);
  const enhanceStones = Math.max(1, Math.floor(r * 0.65 + tpl.tier * 0.5 + item.enhanceLevel * 0.8));
  return { credits, enhanceStones };
}
