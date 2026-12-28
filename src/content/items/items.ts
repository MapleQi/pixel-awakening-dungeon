import { EquipSlot, GearCategory, ItemRarity } from '../../sim/core/types';
import { ItemTemplate } from '../../sim/rpg/types';

export const RARITY_META: Record<
  ItemRarity,
  { name: string; color: string; inkColor: string; hex: number }
> = {
  common: { name: '一阶', color: '#e8dec6', inkColor: '#5c4b39', hex: 0xe8dec6 },
  uncommon: { name: '一阶', color: '#6be094', inkColor: '#1b693c', hex: 0x6be094 },
  rare: { name: '二阶', color: '#78c6ff', inkColor: '#184f8c', hex: 0x78c6ff },
  epic: { name: '三阶', color: '#d4a3ff', inkColor: '#692a8c', hex: 0xd4a3ff },
  legendary: { name: '四阶', color: '#f7c954', inkColor: '#9e5606', hex: 0xf7c954 },
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '武器',
  head: '头盔',
  body: '胸甲',
  legs: '护腿',
  feet: '靴子',
  accessory: '饰品',
};

export const ALL_EQUIP_SLOTS: EquipSlot[] = ['weapon', 'head', 'body', 'legs', 'feet', 'accessory'];

export function getSlotCategory(slot: EquipSlot): GearCategory {
  if (slot === 'weapon') return 'weapon';
  if (slot === 'accessory') return 'accessory';
  return 'armor';
}

export function getShardMaterialForCategory(category: GearCategory): string {
  if (category === 'weapon') return 'shard_weapon_t1';
  if (category === 'accessory') return 'shard_accessory_t1';
  return 'shard_armor_t1';
}

export function getBlueprintMaterialForCategory(category: GearCategory): string {
  if (category === 'weapon') return 'blueprint_weapon_t1';
  if (category === 'accessory') return 'blueprint_accessory_t1';
  return 'blueprint_armor_t1';
}

/**
 * Chapter 1 Fixed Linear Gear Catalog (NO random affixes, NO random rolls!):
 * - T1 (+0..+20, +5% per level -> +20 is 2.0x base)
 * - T2 (+0..+20, reserved advancement target strictly stronger at +0 than T1 +20!)
 * - T1 has 1 gem socket; T2 has 2 gem sockets (inherits socketed gem on advancement!)
 */
export const ITEM_TEMPLATES: ItemTemplate[] = [
  // ==================== 3 INDEPENDENT WEAPON LINES (T1 -> T2) ====================
  {
    id: 'wpn_sword_t1',
    name: '见习烈焰剑',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'sword',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_sword',
    tier: 1,
    nextTemplateId: 'wpn_sword_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 30 }],
    desc: '一阶武器 · 扇形近战斩击（攻速 1.2/秒），命中附带火焰点燃 5/秒 持续 3 秒。',
  },
  {
    id: 'wpn_sword_t2',
    name: '秘银星焰剑',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'sword',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_sword',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 66 }],
    desc: '二阶进阶武器 · 基础攻击 66（高于一阶 +20 的 60），继承原有宝石并解锁第 2 孔位。',
  },
  {
    id: 'wpn_gun_t1',
    name: '见习魔导手铳',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_gun',
    tier: 1,
    nextTemplateId: 'wpn_gun_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 12 }],
    desc: '一阶武器 · 高频射击（攻速 3/秒，不穿透），弹匣 12 发，换弹 1.2 秒（可移动不可射击）。',
  },
  {
    id: 'wpn_gun_t2',
    name: '秘银连珠魔铳',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_gun',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 27 }],
    desc: '二阶进阶武器 · 基础攻击 27（高于一阶 +20 的 24），继承原有宝石并解锁第 2 孔位。',
  },
  {
    id: 'wpn_staff_t1',
    name: '见习爆裂法杖',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_staff',
    tier: 1,
    nextTemplateId: 'wpn_staff_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 55 }],
    desc: '一阶武器 · 高伤范围爆炸（攻速 0.65/秒），每发耗蓝 20（蓝量上限 100，每秒回 10）。',
  },
  {
    id: 'wpn_staff_t2',
    name: '古籍星爆权杖',
    slot: 'weapon',
    category: 'weapon',
    weaponArchetype: 'staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_staff',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [{ stat: 'damage', kind: 'flat', value: 120 }],
    desc: '二阶进阶武器 · 基础攻击 120（高于一阶 +20 的 110），继承原有宝石并解锁第 2 孔位。',
  },

  // ==================== 4 ARMOR SLOTS (HEAD / BODY / LEGS / FEET) ====================
  {
    id: 'head_t1',
    name: '旧书库见习头盔',
    slot: 'head',
    category: 'armor',
    iconKey: 'icon_head',
    tier: 1,
    nextTemplateId: 'head_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 15 },
      { stat: 'armor', kind: 'flat', value: 3 },
    ],
    desc: '一阶防具 · 头盔部位，强化每级 +5% 基础属性，满 +20 可找巴伦进阶。',
  },
  {
    id: 'head_t2',
    name: '秘银书库战盔',
    slot: 'head',
    category: 'armor',
    iconKey: 'icon_head',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 35 },
      { stat: 'armor', kind: 'flat', value: 8 },
    ],
    desc: '二阶进阶头盔 · 基础数值高于一阶 +20，继承宝石并解锁第 2 孔位。',
  },
  {
    id: 'body_t1',
    name: '旧书库见习胸甲',
    slot: 'body',
    category: 'armor',
    iconKey: 'icon_body',
    tier: 1,
    nextTemplateId: 'body_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 30 },
      { stat: 'armor', kind: 'flat', value: 6 },
    ],
    desc: '一阶防具 · 胸甲部位，稳步提升生存上限与护甲减伤。',
  },
  {
    id: 'body_t2',
    name: '秘银古籍胸甲',
    slot: 'body',
    category: 'armor',
    iconKey: 'icon_body',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 68 },
      { stat: 'armor', kind: 'flat', value: 15 },
    ],
    desc: '二阶进阶胸甲 · 基础数值高于一阶 +20，继承宝石并解锁第 2 孔位。',
  },
  {
    id: 'legs_t1',
    name: '旧书库见习护腿',
    slot: 'legs',
    category: 'armor',
    iconKey: 'icon_hands',
    tier: 1,
    nextTemplateId: 'legs_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 20 },
      { stat: 'armor', kind: 'flat', value: 4 },
    ],
    desc: '一阶防具 · 护腿部位，提供扎实生命与下盘防护。',
  },
  {
    id: 'legs_t2',
    name: '秘银书库护腿',
    slot: 'legs',
    category: 'armor',
    iconKey: 'icon_hands',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 46 },
      { stat: 'armor', kind: 'flat', value: 10 },
    ],
    desc: '二阶进阶护腿 · 基础数值高于一阶 +20，继承宝石并解锁第 2 孔位。',
  },
  {
    id: 'feet_t1',
    name: '旧书库见习靴子',
    slot: 'feet',
    category: 'armor',
    iconKey: 'icon_feet',
    tier: 1,
    nextTemplateId: 'feet_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 15 },
      { stat: 'moveSpeed', kind: 'flat', value: 10 },
    ],
    desc: '一阶防具 · 靴子部位，提升生命与走位移速。',
  },
  {
    id: 'feet_t2',
    name: '秘银疾行战靴',
    slot: 'feet',
    category: 'armor',
    iconKey: 'icon_feet',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 34 },
      { stat: 'moveSpeed', kind: 'flat', value: 24 },
    ],
    desc: '二阶进阶战靴 · 基础数值高于一阶 +20，继承宝石并解锁第 2 孔位。',
  },

  // ==================== ACCESSORY SLOT ====================
  {
    id: 'acc_t1',
    name: '旧书库星辉饰品',
    slot: 'accessory',
    category: 'accessory',
    iconKey: 'icon_accessory',
    tier: 1,
    nextTemplateId: 'acc_t2',
    socketCount: 1,
    rarity: 'common',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 10 },
      { stat: 'armor', kind: 'flat', value: 3 },
    ],
    desc: '一阶饰品 · 使用专属饰品强化碎片突破、饰品进阶图纸进阶。',
  },
  {
    id: 'acc_t2',
    name: '古籍星盘圣徽',
    slot: 'accessory',
    category: 'accessory',
    iconKey: 'icon_accessory',
    tier: 2,
    socketCount: 2,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 25 },
      { stat: 'armor', kind: 'flat', value: 8 },
      { stat: 'damage', kind: 'flat', value: 4 },
    ],
    desc: '二阶进阶饰品 · 基础数值高于一阶 +20，继承宝石并解锁第 2 孔位。',
  },
];

const TEMPLATE_MAP = new Map<string, ItemTemplate>(ITEM_TEMPLATES.map((t) => [t.id, t]));

export function getItemTemplate(id: string): ItemTemplate {
  return TEMPLATE_MAP.get(id) ?? ITEM_TEMPLATES[0];
}
