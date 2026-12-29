import { WeaponArchetype } from '../../sim/core/types';
import { createItemInstance } from '../../sim/rpg/itemFactory';
import { ItemInstance, RpgSaveProfile } from '../../sim/rpg/types';
import { tierEconomy, MAX_ENHANCE_LEVEL } from '../crafting/crafting';
import { getBlueprintMaterialForCategory, getItemTemplate, getTierLabel } from '../items/items';

export interface StarterWeaponOffer {
  archetype: WeaponArchetype;
  templateId: string;
  name: string;
  creditsCost: number;
  summary: string;
  mechanicTag: string;
}

/**
 * Baron the Equipment Advancement Merchant (换装商人):
 * - NO random shelf, NO random gear sales!
 * - Role 1: Sell the other two T1 starter weapons (150 credits each, one-time per line) for 3-line independent growth.
 * - Role 2: Advance any +20 T1 item (+ 5 category blueprints + 200 credits) -> T2 +0 item, inheriting all socketed gems!
 */
export const STARTER_WEAPON_OFFERS: StarterWeaponOffer[] = [
  {
    archetype: 'sword',
    templateId: 'wpn_sword_t1',
    name: '见习烈焰剑',
    creditsCost: 150,
    summary: '每刀 20 · 攻速 1.8/秒 · 扇形左右大弧斩',
    mechanicTag: '火焰附加：每秒点燃 25% 攻击，持续 3 秒 · 附带攻速小幅',
  },
  {
    archetype: 'gun',
    templateId: 'wpn_gun_t1',
    name: '见习魔导手铳',
    creditsCost: 150,
    summary: '每发 8 · 攻速 4.5/秒 · 单体不穿透',
    mechanicTag: '高速持续连射（无换弹）· 附带攻速小幅',
  },
  {
    archetype: 'staff',
    templateId: 'wpn_staff_t1',
    name: '见习爆裂法杖',
    creditsCost: 150,
    summary: '每发 36 · 攻速 1.0/秒 · 范围爆炸',
    mechanicTag: '上举蓄球爆发（无耗蓝）· 附带攻速小幅',
  },
];

export const BASE_GEAR = [
  ['head_t1', 100], ['body_t1', 140], ['legs_t1', 120], ['feet_t1', 100], ['acc_t1', 140],
] as const;

export function buyBaseGear(profile: RpgSaveProfile, id: string) {
  const offer = BASE_GEAR.find(([key]) => key === id);
  if (!offer) return { ok: false, message: '没有该商品' };
  const { slot, name } = getItemTemplate(id);
  if (profile.equipped[slot] || profile.inventory.some(item => item.slot === slot)) {
    return { ok: false, message: '已拥有该部位装备' };
  }
  if (profile.credits < offer[1]) return { ok: false, message: '学分币不足' };
  profile.credits -= offer[1];
  profile.equipped[slot] = createItemInstance(id);
  return { ok: true, message: '已购入并穿戴【' + name + '】' };
}

export function hasWeaponLine(profile: RpgSaveProfile, archetype: WeaponArchetype): boolean {
  const all: ItemInstance[] = [];
  if (profile.equipped.weapon) all.push(profile.equipped.weapon);
  for (const it of profile.inventory) {
    if (it.slot === 'weapon') all.push(it);
  }
  return all.some((it) => getItemTemplate(it.templateId).weaponArchetype === archetype);
}

export function buyStarterWeaponFromBaron(
  profile: RpgSaveProfile,
  archetype: WeaponArchetype
): { ok: boolean; item?: ItemInstance; message: string } {
  const offer = STARTER_WEAPON_OFFERS.find((o) => o.archetype === archetype);
  if (!offer) return { ok: false, message: '未找到该初级武器' };
  if (hasWeaponLine(profile, archetype)) {
    return { ok: false, message: `你已拥有【${offer.name}】武器线，三系武器各自独立成长` };
  }
  if (profile.credits < offer.creditsCost) {
    return { ok: false, message: `学分币不足（需要 ${offer.creditsCost} 币）` };
  }

  profile.credits -= offer.creditsCost;
  const item = createItemInstance(offer.templateId);
  profile.inventory.unshift(item);
  return { ok: true, item, message: `购入【${item.name}】！可在角色行囊切换，三条武器线独立强化进阶。` };
}

export function getAdvanceRequirement(item: ItemInstance): {
  canAdvanceTemplate: boolean;
  nextTemplateId?: string;
  blueprintId: string;
  blueprintCost: number;
  creditsCost: number;
  requiresEnhanceLevel: number;
} {
  const tpl = getItemTemplate(item.templateId);
  const cost = tpl.nextTemplateId ? tierEconomy(tpl.tier) : null;
  const blueprintId = cost ? getBlueprintMaterialForCategory(tpl.category, tpl.tier) : '';
  return {
    canAdvanceTemplate: Boolean(tpl.nextTemplateId),
    nextTemplateId: tpl.nextTemplateId,
    blueprintId,
    blueprintCost: cost?.plans ?? 0,
    creditsCost: cost?.advance ?? 0,
    requiresEnhanceLevel: MAX_ENHANCE_LEVEL,
  };
}

export function checkCanAdvanceItem(
  profile: RpgSaveProfile,
  item: ItemInstance
): { ok: boolean; reason?: string } {
  const req = getAdvanceRequirement(item);
  if (!req.canAdvanceTemplate || !req.nextTemplateId) {
    return { ok: false, reason: '三阶装备已达本期上限' };
  }
  if (item.enhanceLevel < req.requiresEnhanceLevel) {
    return { ok: false, reason: `需先强化至满级 +${req.requiresEnhanceLevel}（当前 +${item.enhanceLevel}）` };
  }
  if (profile.credits < req.creditsCost) {
    return { ok: false, reason: `学分币不足（需要 ${req.creditsCost} 币）` };
  }
  const haveBp = profile.materials[req.blueprintId] ?? 0;
  if (haveBp < req.blueprintCost) {
    return { ok: false, reason: `进阶图纸不足（${haveBp}/${req.blueprintCost} 张）` };
  }
  return { ok: true };
}

/**
 * Advances a +20 T1 item into its T2 +0 successor at Baron:
 * - Consumes 5 category blueprints + 200 credits
 * - Replaces the item in-place (equipped or inventory)
 * - Resets enhanceLevel to 0 while strictly increasing base stats above T1 +20
 * - Inherits all socketed gems cleanly into the new item's sockets!
 */
export function advanceItemAtBaron(
  profile: RpgSaveProfile,
  itemUid: string
): { ok: boolean; newItem?: ItemInstance; message: string } {
  let location: 'equipped' | 'inventory' | null = null;
  let target: ItemInstance | null = null;
  let invIdx = -1;

  for (const it of Object.values(profile.equipped)) {
    if (it && it.uid === itemUid) {
      location = 'equipped';
      target = it;
      break;
    }
  }
  if (!target) {
    invIdx = profile.inventory.findIndex((i) => i.uid === itemUid);
    if (invIdx >= 0) {
      location = 'inventory';
      target = profile.inventory[invIdx];
    }
  }
  if (!target || !location) return { ok: false, message: '未找到目标装备' };

  const check = checkCanAdvanceItem(profile, target);
  if (!check.ok) return { ok: false, message: check.reason ?? '无法进阶' };

  const req = getAdvanceRequirement(target);
  const nextItem = createItemInstance(req.nextTemplateId!);

  // Inherit socketed gems cleanly!
  let inheritedCount = 0;
  for (let i = 0; i < target.sockets.length && i < nextItem.sockets.length; i++) {
    if (target.sockets[i]) {
      nextItem.sockets[i] = target.sockets[i];
      inheritedCount += 1;
    }
  }

  profile.credits -= req.creditsCost;
  profile.materials[req.blueprintId] = Math.max(0, (profile.materials[req.blueprintId] ?? 0) - req.blueprintCost);
  profile.stats.advancesDone += 1;

  if (location === 'equipped') {
    profile.equipped[target.slot] = nextItem;
  } else {
    profile.inventory[invIdx] = nextItem;
  }

  const gemNote = inheritedCount > 0 ? `，已完整继承 ${inheritedCount} 颗宝石` : '';
  return {
    ok: true,
    newItem: nextItem,
    message: `进阶成功！【${target.name} +20】已进阶为${getTierLabel(nextItem.tier)}【${nextItem.name} +0】${gemNote}！${nextItem.templateId === 'wpn_sword_t2' ? '已解锁双刃剑舞，可在大厅角色页装备。' : ''}`,
  };
}
