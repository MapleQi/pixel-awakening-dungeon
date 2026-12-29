import { QuestDef } from '../../sim/rpg/types';

export const MAIN_QUESTS: QuestDef[] = [
  {
    id: 'q1_library_extract',
    order: 1,
    title: '初入旧书库：阅览区探秘',
    kind: 'main',
    summary: '进入第一章·旧书库，打通第 1~2 层熟悉三把武器与冲刺手感。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '欢迎来到星辉魔导学院，见习生！旧书库共 8 层已陷入异象封锁。前 2 层是入口走廊与阅览区，适合熟悉武器手感与冲刺走位。',
      },
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '书库的第 4 层与第 8 层设有【星辉撤离阵 / 存档点】：打完第 4 层或第 8 层可带走 100% 收获并解锁直达起点；若中途阵亡则会遗失本趟一半收获，务必量力而行！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '干得漂亮！广场上的【流浪橘座校猫】已经认可你了，带它一起进书库探险吧。',
      },
    ],
    objective: { type: 'clear_floor', floor: 2 },
    rewards: {
      credits: 80,
      xp: 60,
      petId: 'pet_cat',
      titleId: 'title_early_bird',
    },
  },
  {
    id: 'q2_enhance_five',
    order: 2,
    title: '工坊修行：强化与镶嵌',
    kind: 'main',
    summary: '前往炼金工坊找霍克，将任意一件装备强化至 +5。',
    introDialogue: [
      {
        speaker: '炼金主管 · 霍克',
        avatarKey: 'npc_blacksmith',
        text: '书库 3 层往后的书架迷宫与目录大厅可不轻松！用刚攒到的学分币和强化材料，把你的趁手兵器强化到 +5 再深入。',
      },
    ],
    completeDialogue: [
      {
        speaker: '炼金主管 · 霍克',
        avatarKey: 'npc_blacksmith',
        text: '手稳心细！记住：+10→+11 与 +15→+16 两个突破节点需要第 4 层小 Boss 掉落的对应强化碎片，满 +20 后就能去找巴伦进阶二阶神兵！',
      },
    ],
    objective: { type: 'enhance_any', targetLevel: 5 },
    rewards: {
      credits: 100,
      xp: 80,
      titleId: 'title_steady_forge',
    },
  },
  {
    id: 'q3_catalog_miniboss',
    order: 3,
    title: '目录大厅：击败目录管理员',
    kind: 'main',
    summary: '打通旧书库第 4 层，击败小 Boss【目录管理员】解锁 4 层起点与技能【星辉冲击】。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '第 4 层目录大厅盘踞着【目录管理员】，它会定时召唤纸页小鬼，半血后还会释放环形纸页旋风。击败它不仅能拿到强化碎片与宝石，还能解锁第 4 层起点、撤离点与主动技【星辉冲击】！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '第 4 层直达起点与技能【星辉冲击】已经开通！接下来第 5~7 层会出现挥舞重砸红圈预警的【书架守卫】与高密度墨水回廊，记得先找霍克强化突破装备！',
      },
    ],
    objective: { type: 'clear_floor', floor: 4 },
    rewards: {
      credits: 160,
      xp: 140,
    },
  },
  {
    id: 'q4_grimoire_boss',
    order: 4,
    title: '古籍密室：终结未完结古籍魔导书',
    kind: 'main',
    summary: '通关旧书库第 8 层，击败大 Boss【未完结古籍魔导书】解锁 8 层起点与大招【星穹审判】。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '最深处的第 8 层古籍密室关押着暴走的【未完结古籍魔导书】。它拥有三个狂暴阶段与全屏墨浪，留意 0.8 秒以上红圈预警与安全缝隙，拿下首批进阶图纸并觉醒大招【星穹审判】吧！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '旧书库已彻底平定，第 8 层直达起点与大招【星穹审判】为你开放！攒齐满 +20 装备与 5 张对应进阶图纸后，找装备商巴伦换装踏入二阶之境（全八章八阶）吧！',
      },
    ],
    objective: { type: 'clear_floor', floor: 8 },
    rewards: {
      credits: 240,
      xp: 240,
      titleId: 'title_library_master',
    },
  },
];

const labSteps: Array<[string, string, QuestDef['objective']]> = [
  ['消毒入口与药剂储藏室', '打通炼金实验楼第 2 层。', { type: 'clear_floor', chapter: 2, floor: 2 }],
  ['二阶强化', '将任一二阶装备强化至 +5。', { type: 'enhance_any', targetLevel: 5, tier: 2 }],
  ['失控的实验主管', '打通炼金实验楼第 4 层。', { type: 'clear_floor', chapter: 2, floor: 4 }],
  ['母液核心', '打通炼金实验楼第 8 层。', { type: 'clear_floor', chapter: 2, floor: 8 }],
];
labSteps.forEach(([title, summary, objective], i) => {
  const base = MAIN_QUESTS[i].rewards;
  const mentor = { speaker: '导师 · 艾尔文', avatarKey: 'npc_mentor' };
  MAIN_QUESTS.push({ id: 'lab_' + (i + 1), order: i + 5, kind: 'main', title, summary, objective,
    introDialogue: [{ ...mentor, text: summary }], completeDialogue: [{ ...mentor, text: '已完成「' + title + '」，请领取报酬。' }],
    rewards: { credits: base.credits * 2, xp: base.xp } });
});

export function getMainQuest(id: string): QuestDef | null {
  return MAIN_QUESTS.find((q) => q.id === id) ?? null;
}

export function getNextMainQuest(currentId: string): QuestDef | null {
  const idx = MAIN_QUESTS.findIndex((q) => q.id === currentId);
  if (idx < 0 || idx + 1 >= MAIN_QUESTS.length) return null;
  return MAIN_QUESTS[idx + 1];
}
