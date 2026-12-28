import { TitleDef } from '../sim/rpg/types';

export const TITLES: TitleDef[] = [
  {
    id: 'title_freshman',
    name: '星辉新生',
    color: '#93c5fd',
    desc: '踏入星辉魔导学院的第一枚徽记。',
    conditionDesc: '初始解锁',
    condition: { type: 'always' },
    passiveBonuses: [],
  },
  {
    id: 'title_early_bird',
    name: '书库探路者',
    color: '#34d399',
    desc: '首次打通旧书库入口走廊与阅览区。',
    conditionDesc: '通关旧书库第 2 层',
    condition: { type: 'clear_floor', floor: 2 },
    passiveBonuses: [{ stat: 'moveSpeed', kind: 'pct', value: 0.03 }],
  },
  {
    id: 'title_steady_forge',
    name: '稳健锻造师',
    color: '#f97316',
    desc: '在霍克工坊将装备稳步强化至 +5 以上。',
    conditionDesc: '任意装备强化达到 +5',
    condition: { type: 'enhance_any', targetLevel: 5 },
    passiveBonuses: [{ stat: 'armor', kind: 'flat', value: 4 }],
  },
  {
    id: 'title_catalog_breaker',
    name: '目录破局者',
    color: '#38bdf8',
    desc: '在第 4 层目录大厅击败目录管理员并解锁第 4 层起点与技能【星辉冲击】。',
    conditionDesc: '通关旧书库第 4 层',
    condition: { type: 'clear_floor', floor: 4 },
    passiveBonuses: [{ stat: 'maxHp', kind: 'flat', value: 15 }],
  },
  {
    id: 'title_slayer',
    name: '书库清道夫',
    color: '#c084fc',
    desc: '清剿百名以上旧书库异象魔物的老练外勤。',
    conditionDesc: '累计击败 100 只异象怪物',
    condition: { type: 'kill_enemies', count: 100 },
    passiveBonuses: [{ stat: 'damage', kind: 'flat', value: 3 }],
  },
  {
    id: 'title_advancer',
    name: '二阶换装者',
    color: '#fbbf24',
    desc: '将一件满 +20 装备在巴伦处成功进阶至二阶。',
    conditionDesc: '完成 1 次装备进阶',
    condition: { type: 'advance_any', count: 1 },
    passiveBonuses: [{ stat: 'maxHp', kind: 'flat', value: 20 }],
  },
  {
    id: 'title_library_master',
    name: '旧书库征服者',
    color: '#fde047',
    desc: '击败第 8 层三阶段大 Boss【未完结古籍魔导书】，彻底平定第一章旧书库！',
    conditionDesc: '通关第一章·旧书库第 8 层',
    condition: { type: 'clear_floor', floor: 8 },
    passiveBonuses: [
      { stat: 'damage', kind: 'pct', value: 0.05 },
      { stat: 'maxHp', kind: 'flat', value: 25 },
    ],
  },
];

export function getTitleDef(id: string | null | undefined): TitleDef | null {
  if (!id) return null;
  return TITLES.find((t) => t.id === id) ?? null;
}
