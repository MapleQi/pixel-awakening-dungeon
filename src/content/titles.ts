import { TitleDef } from '../sim/rpg/types';

export const TITLES: TitleDef[] = [
  {
    id: 'title_freshman',
    name: '星辉新生',
    color: '#93c5fd',
    desc: '踏入星辉魔导学院的第一枚徽记。',
    conditionDesc: '初始解锁',
    condition: { type: 'always' },
    passiveBonuses: [{ stat: 'maxHp', kind: 'flat', value: 12 }],
  },
  {
    id: 'title_early_bird',
    name: '早八幸存者',
    color: '#34d399',
    desc: '顶着困意打通旧书库地窖的顽强见习生。',
    conditionDesc: '通关第一章·旧书库地窖',
    condition: { type: 'clear_chapter', chapterIndex: 1 },
    passiveBonuses: [
      { stat: 'maxHp', kind: 'flat', value: 20 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.03 },
    ],
  },
  {
    id: 'title_crafter',
    name: '炼金学徒',
    color: '#fbbf24',
    desc: '亲手在炼金工坊锻造出第一件专属装备。',
    conditionDesc: '在炼金工坊打造 1 件装备',
    condition: { type: 'craft_any', count: 1 },
    passiveBonuses: [{ stat: 'damage', kind: 'flat', value: 6 }],
  },
  {
    id: 'title_steady_forge',
    name: '稳健锻造师',
    color: '#f97316',
    desc: '深谙保底之道，稳步把装备强化至 +5 以上。',
    conditionDesc: '任意装备强化达到 +5',
    condition: { type: 'enhance_any', targetLevel: 5 },
    passiveBonuses: [
      { stat: 'damage', kind: 'pct', value: 0.04 },
      { stat: 'armor', kind: 'flat', value: 0.02 },
    ],
  },
  {
    id: 'title_alchemist',
    name: '防爆实验员',
    color: '#2dd4bf',
    desc: '在过载反应釜爆炸前将其彻底制服。',
    conditionDesc: '通关第二章·废弃炼金实验楼',
    condition: { type: 'clear_chapter', chapterIndex: 2 },
    passiveBonuses: [
      { stat: 'maxHp', kind: 'flat', value: 35 },
      { stat: 'critChance', kind: 'flat', value: 0.02 },
    ],
  },
  {
    id: 'title_gym_ace',
    name: '满绩体测王',
    color: '#fb7185',
    desc: '以绝对实力击碎铁血体测构装体的威压。',
    conditionDesc: '通关第三章·结界体育馆',
    condition: { type: 'clear_chapter', chapterIndex: 3 },
    passiveBonuses: [
      { stat: 'damage', kind: 'pct', value: 0.05 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.04 },
    ],
  },
  {
    id: 'title_legend_hunter',
    name: '欧皇降临',
    color: '#f59e0b',
    desc: '见证冲天金光的幸运见习生。',
    conditionDesc: '获得 1 件传说品质装备',
    condition: { type: 'legendary_found', count: 1 },
    passiveBonuses: [{ stat: 'critMult', kind: 'flat', value: 0.12 }],
  },
  {
    id: 'title_slayer',
    name: '异象清道夫',
    color: '#c084fc',
    desc: '清剿百名以上校园异象魔物的老练外勤。',
    conditionDesc: '累计击败 150 只异象怪物',
    condition: { type: 'kill_enemies', count: 150 },
    passiveBonuses: [{ stat: 'damage', kind: 'flat', value: 12 }],
  },
  {
    id: 'title_graduate',
    name: '星辉荣誉毕业生',
    color: '#fde047',
    desc: '击败终审时之钟魔，获得踏入【第 99 号异象大厦】的最高推荐函！',
    conditionDesc: '通关第四章·星象钟楼终审厅',
    condition: { type: 'clear_chapter', chapterIndex: 4 },
    grantsGraduation: true,
    passiveBonuses: [
      { stat: 'damage', kind: 'pct', value: 0.08 },
      { stat: 'maxHp', kind: 'pct', value: 0.08 },
      { stat: 'critChance', kind: 'flat', value: 0.04 },
    ],
  },
];

export function getTitleDef(id: string | null | undefined): TitleDef | null {
  if (!id) return null;
  return TITLES.find((t) => t.id === id) ?? null;
}
