import { PetDef } from '../sim/rpg/types';

export const PETS: PetDef[] = [
  {
    id: 'pet_cat',
    name: '流浪橘座校猫',
    spriteKey: 'pet_cat',
    rarity: 'rare',
    desc: '常驻星辉学院广场的胖橘猫，系着蓝色学院丝带，走起路来尾巴一翘一翘。',
    unlockHint: '完成主线【初入旧书库：阅览区探秘】即可领养',
  },
  {
    id: 'pet_owl',
    name: '戴眼镜的书灵猫头鹰',
    spriteKey: 'pet_owl',
    rarity: 'epic',
    desc: '旧书库修成灵智的白色猫头鹰，戴着黄铜眼镜和一顶迷你学士帽。',
    unlockHint: '通关旧书库第 4 层后 600 学分币领养',
    unlockCondition: { type: 'clear_floor', floor: 4 },
    shopCost: 600,
  },
  {
    id: 'pet_plane',
    name: '魔导发条纸飞机',
    spriteKey: 'pet_plane',
    rarity: 'legendary',
    desc: '高年级学长遗留的自律浮游器，折痕间镶着一枚小小的发条。',
    unlockHint: '通关旧书库第 8 层后 1200 学分币领养',
    unlockCondition: { type: 'clear_floor', floor: 8 },
    shopCost: 1200,
  },
];

export function getPetDef(id: string | null | undefined): PetDef | null {
  if (!id) return null;
  return PETS.find((p) => p.id === id) ?? null;
}
