import { getItemTemplate } from '../../content/items/items';
import { EquipSlot, WeaponArchetype } from '../core/types';
import { GemColor, GemInstance, ItemInstance } from './types';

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

/**
 * Creates a clean deterministic ItemInstance from a fixed Chapter template
 * (ZERO random affixes, ZERO random rolls!).
 */
export function createItemInstance(templateId: string): ItemInstance {
  const tpl = getItemTemplate(templateId);
  const sockets: Array<GemInstance | null> = Array.from({ length: tpl.socketCount }, () => null);
  return {
    uid: nextUid('itm'),
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity: tpl.rarity,
    tier: tpl.tier,
    enhanceLevel: 0,
    socketCount: tpl.socketCount,
    sockets,
  };
}

export function getStarterWeaponTemplateId(archetype: WeaponArchetype): string {
  if (archetype === 'gun') return 'wpn_gun_t1';
  if (archetype === 'staff') return 'wpn_staff_t1';
  return 'wpn_sword_t1';
}

/**
 * Full T1 +0 starter 6-slot loadout granted immediately upon choosing one of the 3 starter weapons!
 * Total HP with BASE_HERO (110) + 5 armor/acc pieces (15+30+20+15+10 = 90) = EXACT 200 HP!
 */
export function createStarterEquipped(starterWeapon: WeaponArchetype = 'sword'): Partial<Record<EquipSlot, ItemInstance>> {
  return {
    weapon: createItemInstance(getStarterWeaponTemplateId(starterWeapon)),
    head: createItemInstance('head_t1'),
    body: createItemInstance('body_t1'),
    legs: createItemInstance('legs_t1'),
    feet: createItemInstance('feet_t1'),
    accessory: createItemInstance('acc_t1'),
  };
}

export function createGemInstance(color: GemColor, tier = 1): GemInstance {
  return {
    uid: nextUid('gem'),
    kind: 'gem',
    gemColor: color,
    tier: Math.max(1, Math.min(5, tier)),
  };
}
