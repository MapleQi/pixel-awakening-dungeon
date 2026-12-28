import { QuestDef } from '../../sim/rpg/types';

/**
 * Chapter 1 Benchmark Main Quests (Old Library 8-Floor Linear Progression).
 * Strictly aligned to Chapter 1 — zero Ch.2..4 quests, zero enhancement material shortcuts!
 */
export const MAIN_QUESTS: QuestDef[] = [
  {
    id: 'q1_library_extract',
    order: 1,
    title: '初入旧书库：阅览区撤离',
    kind: 'main',
    summary: '进入第一章·旧书库，打通第 1~2 层并完成一次撤离（或继续深入）。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '欢迎来到星辉魔导学院，见习生！旧书库共 8 层已陷入异象封锁。前 2 层是入口走廊与阅览区，适合熟悉武器手感与走位。',
      },
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '每推进 2 层（2/4/6 层）都会在楼梯旁激活撤离阵。见好就收可带走 100% 收获，若倒下则会遗失本趟一半收获，务必量力而行！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '干得漂亮！广场上的【流浪橘座校猫】已经认可你了，带它一起进书库帮忙拾取学分币与强化材料吧。',
      },
    ],
    objective: { type: 'clear_floor', floor: 2 },
    rewards: {
      credits: 80,
      xp: 60,
      petId: 'pet_cat',
      titleId: 'title_early_bird',
      potions: 1,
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
    summary: '打通旧书库第 4 层，击败小 Boss【目录管理员】并解锁 3 层起点。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '第 4 层目录大厅盘踞着【目录管理员】，它会定时召唤纸页小鬼，半血后还会释放环形纸页旋风。击败它不仅能拿到三类一阶强化碎片，还能解锁第 3 层起点！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '第 3 层直达起点已经开通！接下来第 5~7 层会出现挥舞重砸红圈预警的【书架守卫】与高密度墨水回廊，记得先找霍克突破装备！',
      },
    ],
    objective: { type: 'clear_floor', floor: 4 },
    rewards: {
      credits: 160,
      xp: 140,
      potions: 2,
    },
  },
  {
    id: 'q4_grimoire_boss',
    order: 4,
    title: '古籍密室：终结未完结古籍魔导书',
    kind: 'main',
    summary: '通关旧书库第 8 层，击败三阶段大 Boss【未完结古籍魔导书】获取一阶进阶图纸。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '最深处的第 8 层古籍密室关押着暴走的【未完结古籍魔导书】。它拥有三个狂暴阶段与全屏墨浪，留意 0.8 秒以上红圈预警与安全缝隙，拿下首批进阶图纸吧！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '旧书库已彻底平定，第 7 层直达起点为你开放！攒齐满 +20 装备与 5 张对应进阶图纸后，找装备商巴伦换装踏入二阶之境吧！',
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

export function getMainQuest(id: string): QuestDef | null {
  return MAIN_QUESTS.find((q) => q.id === id) ?? null;
}

export function getNextMainQuest(currentId: string): QuestDef | null {
  const idx = MAIN_QUESTS.findIndex((q) => q.id === currentId);
  if (idx < 0 || idx + 1 >= MAIN_QUESTS.length) return null;
  return MAIN_QUESTS[idx + 1];
}
