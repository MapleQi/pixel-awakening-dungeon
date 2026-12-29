import { EquipSlot, GearCategory, ItemRarity } from '../../sim/core/types';
import { ItemTemplate } from '../../sim/rpg/types';

export const TOTAL_GAME_CHAPTERS = 8;
export const MAX_GEAR_TIERS = 8;

const TIER_CN = ['一阶', '二阶', '三阶', '四阶', '五阶', '六阶', '七阶', '八阶'];

export function getTierLabel(tier: number): string {
  const idx = Math.max(0, Math.min(TIER_CN.length - 1, Math.floor(tier) - 1));
  return TIER_CN[idx] ?? `第${tier}阶`;
}

export const RARITY_META: Record<
  ItemRarity,
  { name: string; color: string; inkColor: string; hex: number }
> = {
  common: { name: '一阶', color: '#e8dec6', inkColor: '#5c4b39', hex: 0xe8dec6 },
  uncommon: { name: '精良', color: '#6be094', inkColor: '#1b693c', hex: 0x6be094 },
  rare: { name: '二阶', color: '#78c6ff', inkColor: '#184f8c', hex: 0x78c6ff },
  epic: { name: '高阶', color: '#d4a3ff', inkColor: '#692a8c', hex: 0xd4a3ff },
  legendary: { name: '传世', color: '#f7c954', inkColor: '#9e5606', hex: 0xf7c954 },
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

export function getShardMaterialForCategory(category: GearCategory, tier = 1): string {
  return 'shard_' + category + '_t' + tier;
}

export function getBlueprintMaterialForCategory(category: GearCategory, tier = 1): string {
  return 'blueprint_' + category + '_t' + tier;
}

/**
 * 8-Chapter / 8-Tier Linear Dual-Stat Gear Catalog (1 tier per chapter; Chapter 1 opens T1 -> T2):
 * - All 6 slots carry EXACT dual base stats (both scale +5%/level on enhancement, +20 = 2.0x):
 *   1. 武器: 攻击 + 攻速小幅 (攻速上限 +50%)
 *   2. 头盔: 暴击率 (上限 80%) + 生命
 *   3. 胸甲: 生命主 + 防御副
 *   4. 护腿: 防御主 + 生命副 (与胸甲权重错开)
 *   5. 靴子: 移速 (上限 +50%) + 防御
 *   6. 饰品: 暴击伤害 + 攻击小幅
 * - Every piece has EXACTLY 1 gem socket (6 sockets total across 6 slots), inherited cleanly on advancement!
 * - Lv.1 + full T1 +0 HP: 110 base + 20 head + 45 body + 25 legs = EXACT 200 HP!
 */
export const ITEM_TEMPLATES: ItemTemplate[] = [
  // ==================== 3 INDEPENDENT WEAPON LINES (T1 -> T2 of 8 Tiers) ====================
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
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 20 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.03 },
    ],
    desc: '一阶武器（全八阶）· 扇形大弧线左右交替斩击（基础 20 伤 / 1.8 攻速），火焰附加每秒造成攻击力 25% 的点燃伤害，持续 3 秒。',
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
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 44 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.07 },
    ],
    desc: '二阶进阶武器（全八阶）· 基础攻击 44 / 攻速 +7%（均高于一阶 +20），完整继承已镶嵌宝石。',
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
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 8 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.03 },
    ],
    desc: '一阶武器（全八阶）· 高频持续射击（基础 8 伤 / 4.5 攻速，不穿透，无换弹），机动拉扯利器。',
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
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 18 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.07 },
    ],
    desc: '二阶进阶武器（全八阶）· 基础攻击 18 / 攻速 +7%（均高于一阶 +20），完整继承已镶嵌宝石。',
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
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 36 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.03 },
    ],
    desc: '一阶武器（全八阶）· 上举凝聚星光球后轰出范围爆炸（基础 36 伤 / 1.0 攻速，无耗蓝）。',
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
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 78 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.07 },
    ],
    desc: '二阶进阶武器（全八阶）· 基础攻击 78 / 攻速 +7%（均高于一阶 +20），完整继承已镶嵌宝石。',
  },

  // ==================== 4 ARMOR SLOTS (HEAD / BODY / LEGS / FEET) — ALL DUAL-STAT ====================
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
      { stat: 'critChance', kind: 'flat', value: 0.05 },
      { stat: 'maxHp', kind: 'flat', value: 20 },
    ],
    desc: '一阶头盔 · 暴击率（封顶 80%）+ 最大生命，强化时双属性同步成长。',
  },
  {
    id: 'head_t2',
    name: '秘银书库战盔',
    slot: 'head',
    category: 'armor',
    iconKey: 'icon_head',
    tier: 2,
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'critChance', kind: 'flat', value: 0.12 },
      { stat: 'maxHp', kind: 'flat', value: 46 },
    ],
    desc: '二阶头盔 · 双属性高于一阶 +20，完整继承已镶嵌宝石。',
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
      { stat: 'maxHp', kind: 'flat', value: 45 },
      { stat: 'armor', kind: 'flat', value: 4 },
    ],
    desc: '一阶胸甲 · 生命为主、防御为辅，与护腿权重错开；强化双属性齐涨。',
  },
  {
    id: 'body_t2',
    name: '秘银古籍胸甲',
    slot: 'body',
    category: 'armor',
    iconKey: 'icon_body',
    tier: 2,
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 100 },
      { stat: 'armor', kind: 'flat', value: 10 },
    ],
    desc: '二阶胸甲 · 生命为主、防御为辅，双属性高于一阶 +20，完整继承宝石。',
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
      { stat: 'armor', kind: 'flat', value: 9 },
      { stat: 'maxHp', kind: 'flat', value: 25 },
    ],
    desc: '一阶护腿 · 防御为主、生命为辅，与胸甲权重错开；强化双属性齐涨。',
  },
  {
    id: 'legs_t2',
    name: '秘银书库护腿',
    slot: 'legs',
    category: 'armor',
    iconKey: 'icon_hands',
    tier: 2,
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'armor', kind: 'flat', value: 20 },
      { stat: 'maxHp', kind: 'flat', value: 56 },
    ],
    desc: '二阶护腿 · 防御为主、生命为辅，双属性高于一阶 +20，完整继承宝石。',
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
      { stat: 'moveSpeed', kind: 'pct', value: 0.05 },
      { stat: 'armor', kind: 'flat', value: 5 },
    ],
    desc: '一阶靴子 · 移速（封顶 +50%）+ 防御力，强化时双属性同步成长。',
  },
  {
    id: 'feet_t2',
    name: '秘银疾行战靴',
    slot: 'feet',
    category: 'armor',
    iconKey: 'icon_feet',
    tier: 2,
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'moveSpeed', kind: 'pct', value: 0.12 },
      { stat: 'armor', kind: 'flat', value: 12 },
    ],
    desc: '二阶战靴 · 双属性高于一阶 +20，完整继承已镶嵌宝石。',
  },

  // ==================== ACCESSORY SLOT — DUAL-STAT (CRIT DMG + SMALL ATK) ====================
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
      { stat: 'critMult', kind: 'flat', value: 0.1 },
      { stat: 'damage', kind: 'pct', value: 0.04 },
    ],
    desc: '一阶饰品 · 暴击伤害 + 攻击力小幅提升，强化时双属性同步成长。',
  },
  {
    id: 'acc_t2',
    name: '古籍星盘圣徽',
    slot: 'accessory',
    category: 'accessory',
    iconKey: 'icon_accessory',
    tier: 2,
    socketCount: 1,
    rarity: 'rare',
    baseStats: [
      { stat: 'critMult', kind: 'flat', value: 0.24 },
      { stat: 'damage', kind: 'pct', value: 0.1 },
    ],
    desc: '二阶饰品 · 双属性高于一阶 +20，完整继承已镶嵌宝石。',
  },
];

// Third-tier base equipment is the current ceiling.
const thirdTier: Record<string, [string, number, number]> = {
  wpn_sword_t2: ['三阶剑', 97, 0.15], wpn_gun_t2: ['三阶枪', 40, 0.15], wpn_staff_t2: ['三阶法杖', 172, 0.15],
  head_t2: ['三阶头盔', 0.26, 101], body_t2: ['三阶胸甲', 220, 22], legs_t2: ['三阶护腿', 44, 123],
  feet_t2: ['三阶靴子', 0.26, 26], acc_t2: ['三阶饰品', 0.53, 0.22],
};
for (const item of ITEM_TEMPLATES.filter(t => t.tier === 2)) {
  const [name, primary, secondary] = thirdTier[item.id];
  const id = item.id.replace('_t2', '_t3');
  ITEM_TEMPLATES.push({ ...item, id, name, tier: 3, rarity: 'epic',
    desc: '三阶基础装备 · 强化尚未开放，仍可自由镶嵌。',
    baseStats: item.baseStats.map((s, i) => ({ ...s, value: i === 0 ? primary : secondary })),
  });
  item.nextTemplateId = id;
}

const TEMPLATE_MAP = new Map<string, ItemTemplate>(ITEM_TEMPLATES.map((t) => [t.id, t]));

export function getItemTemplate(id: string): ItemTemplate {
  return TEMPLATE_MAP.get(id) ?? ITEM_TEMPLATES[0];
}
