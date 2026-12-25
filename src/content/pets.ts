import { PetDef } from '../sim/rpg/types';

export const PETS: PetDef[] = [
  {
    id: 'pet_cat',
    name: '流浪橘座校猫',
    spriteKey: 'pet_cat',
    rarity: 'rare',
    desc: '常驻星辉学院广场的胖橘猫，系着蓝色学院丝带，最爱帮你满地搜刮掉落物。',
    auraDesc: '自动冲向并拾取大范围掉落物；学分币获取 +15%，移动速度 +6%。',
    pickupRadiusBonus: 130,
    creditBonusPct: 0.15,
    assistDmgMult: 0.55,
    assistCooldown: 2.6,
    assistColor: 0xfb923c,
    statBonuses: [{ stat: 'moveSpeed', kind: 'pct', value: 0.06 }],
    unlockHint: '完成主线【初探旧书库】即可领养',
  },
  {
    id: 'pet_owl',
    name: '戴眼镜的书灵猫头鹰',
    spriteKey: 'pet_owl',
    rarity: 'epic',
    desc: '旧书库修成灵智的白色猫头鹰，佩戴迷你学士帽，能看破敌方异象弱点。',
    auraDesc: '暴击率 +8%，攻击力 +10%，定期发射追踪星光羽毛协助攻击。',
    pickupRadiusBonus: 105,
    creditBonusPct: 0.1,
    assistDmgMult: 0.9,
    assistCooldown: 2.0,
    assistColor: 0x38bdf8,
    statBonuses: [
      { stat: 'critChance', kind: 'flat', value: 0.08 },
      { stat: 'damage', kind: 'pct', value: 0.1 },
    ],
    unlockHint: '学院补给站 900 学分币领养（通关第 1 章解锁）',
    unlockCondition: { type: 'clear_chapter', chapterIndex: 1 },
    shopCost: 900,
  },
  {
    id: 'pet_plane',
    name: '魔导发条纸飞机',
    spriteKey: 'pet_plane',
    rarity: 'legendary',
    desc: '炼金社高年级学长遗留的自律浮游器，高速巡航并发射连珠星辉光束。',
    auraDesc: '攻击速度 +12%，吸血 +4%，高频发射穿透风刃协助清场。',
    pickupRadiusBonus: 120,
    creditBonusPct: 0.2,
    assistDmgMult: 1.15,
    assistCooldown: 1.45,
    assistColor: 0xfde047,
    statBonuses: [
      { stat: 'attackSpeed', kind: 'pct', value: 0.12 },
      { stat: 'lifesteal', kind: 'flat', value: 0.04 },
    ],
    unlockHint: '学院补给站 2400 学分币领养（通关第 3 章后开放）',
    unlockCondition: { type: 'clear_chapter', chapterIndex: 3 },
    shopCost: 2400,
  },
];

export function getPetDef(id: string | null | undefined): PetDef | null {
  if (!id) return null;
  return PETS.find((p) => p.id === id) ?? null;
}
