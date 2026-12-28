import { PetDef } from '../sim/rpg/types';

export const PETS: PetDef[] = [
  {
    id: 'pet_cat',
    name: '流浪橘座校猫',
    spriteKey: 'pet_cat',
    rarity: 'rare',
    desc: '常驻星辉学院广场的胖橘猫，系着蓝色学院丝带，最爱帮你满地搜刮掉落物。',
    auraDesc: '自动冲向并拾取掉落物；移动速度 +5%。',
    pickupRadiusBonus: 120,
    creditBonusPct: 0,
    assistDmgMult: 0.25,
    assistCooldown: 3.0,
    assistColor: 0xfb923c,
    statBonuses: [{ stat: 'moveSpeed', kind: 'pct', value: 0.05 }],
    unlockHint: '完成主线【初入旧书库：阅览区撤离】即可领养',
  },
  {
    id: 'pet_owl',
    name: '书灵猫头鹰',
    spriteKey: 'pet_owl',
    rarity: 'epic',
    desc: '旧书库修成灵智的白色猫头鹰，佩戴迷你学士帽，能看破敌方异象弱点。',
    auraDesc: '暴击率 +5%，定期发射星光羽毛协助攻击。',
    pickupRadiusBonus: 100,
    creditBonusPct: 0,
    assistDmgMult: 0.35,
    assistCooldown: 2.5,
    assistColor: 0x38bdf8,
    statBonuses: [{ stat: 'critChance', kind: 'flat', value: 0.05 }],
    unlockHint: '通关旧书库第 4 层后 600 学分币领养',
    unlockCondition: { type: 'clear_floor', floor: 4 },
    shopCost: 600,
  },
  {
    id: 'pet_plane',
    name: '魔导发条纸飞机',
    spriteKey: 'pet_plane',
    rarity: 'legendary',
    desc: '高年级学长遗留的自律浮游器，高速巡航协助探路清场。',
    auraDesc: '攻速 +6%，高频发射星辉风刃协助攻击。',
    pickupRadiusBonus: 115,
    creditBonusPct: 0,
    assistDmgMult: 0.45,
    assistCooldown: 2.0,
    assistColor: 0xfde047,
    statBonuses: [{ stat: 'attackSpeed', kind: 'pct', value: 0.06 }],
    unlockHint: '通关旧书库第 8 层后 1200 学分币领养',
    unlockCondition: { type: 'clear_floor', floor: 8 },
    shopCost: 1200,
  },
];

export function getPetDef(id: string | null | undefined): PetDef | null {
  if (!id) return null;
  return PETS.find((p) => p.id === id) ?? null;
}
