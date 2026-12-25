import { QuestDef } from '../../sim/rpg/types';

export const MAIN_QUESTS: QuestDef[] = [
  {
    id: 'q1_library',
    order: 1,
    title: '第一章：旧书库的失控古籍',
    kind: 'main',
    summary: '前往试炼传送阵，挑战并通关【第一章 · 旧书库地窖（普通）】。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '欢迎来到星辉魔导学院，见习生！昨晚旧书库地窖的魔力法阵突然过载，折纸怪和未完结的古籍全暴走了。',
      },
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '去补给站备点活力剂，再从北方【试炼传送阵】下去清场。记住：打不过可以清完房间先安全撤离，但若体力透支会被强行传回、遗落 30% 未结算学分与材料！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '干得漂亮！那本暴走古籍总算安静下来了。广场上常来蹭吃蹭喝的【流浪橘座校猫】好像特别喜欢你，以后就让它跟着你一起出外勤捡掉落物吧！',
      },
    ],
    objective: { type: 'clear_chapter', chapterIndex: 1, difficulty: 'normal' },
    rewards: {
      credits: 180,
      xp: 120,
      materials: { enhance_stone: 4, mat_paper: 6 },
      petId: 'pet_cat',
      titleId: 'title_early_bird',
      potions: 2,
    },
  },
  {
    id: 'q2_forge',
    order: 2,
    title: '工坊进修：稳健锻造之道',
    kind: 'main',
    summary: '前往【炼金工坊】，将任意一件装备强化至 +3（或打造 1 件装备）。',
    introDialogue: [
      {
        speaker: '炼金主管 · 霍克',
        avatarKey: 'npc_blacksmith',
        text: '嘿，新人！听说你把旧书库扫平了？接下来实验楼的怪物可不是白装能硬扛的。来我工坊把武器稳健强化到 +3，顺便看看怎么用书页和核心定向打造稀有装备！',
      },
    ],
    completeDialogue: [
      {
        speaker: '炼金主管 · 霍克',
        avatarKey: 'npc_blacksmith',
        text: '不错，手感沉稳多了吧？咱学院工坊讲究科学保底，强化绝不碎装！收下这枚【多重齐射符文】，嵌进带孔装备里你就知道什么叫质变了！',
      },
    ],
    objective: { type: 'enhance_any', targetLevel: 3, allowCraftFallback: true },
    rewards: {
      credits: 220,
      xp: 160,
      materials: { enhance_stone: 5 },
      runeId: 'mech_multishot',
    },
  },
  {
    id: 'q3_alchemy',
    order: 3,
    title: '第二章：沸腾的废弃实验楼',
    kind: 'main',
    summary: '强化装备与加点后，通关【第二章 · 废弃炼金实验楼（普通）】。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '我们追踪到旧书库的过载魔压来自隔壁的【废弃炼金实验楼】。里面那台反应釜巨像已经突破安全红线了，务必做好战力准备再进去！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '惊人的成长速度！你带回来的反应炉芯显示，异象的频率和城外传说中的【第 99 号异象大厦】如出一辙……先把这枚【雷霆连锁符文】带上，准备迎接更严酷的试炼吧！',
      },
    ],
    objective: { type: 'clear_chapter', chapterIndex: 2, difficulty: 'normal' },
    rewards: {
      credits: 450,
      xp: 360,
      materials: { enhance_stone: 8, mat_crystal: 8 },
      runeId: 'mech_chain_lightning',
      titleId: 'title_alchemist',
    },
  },
  {
    id: 'q4_gym',
    order: 4,
    title: '第三章：铁血结界体育馆',
    kind: 'main',
    summary: '刷取二阶紫装、镶嵌符文提升战力，通关【第三章 · 结界体育馆（普通）】。',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '结界体育馆的体测构装体完全失控了，发球机把整座馆打成了弹幕地狱。如果觉得吃力，不妨先回前两章刷精英难度攒材料打造一套二阶紫装！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '连铁血体测构装体都败在你手下！距离拿到星辉学院毕业证只差最后一道关卡——【星象钟楼终审厅】。收下【噬魂环绕符文】，去迎接毕业终审吧！',
      },
    ],
    objective: { type: 'clear_chapter', chapterIndex: 3, difficulty: 'normal' },
    rewards: {
      credits: 920,
      xp: 750,
      materials: { enhance_stone: 12, mat_iron: 10 },
      runeId: 'mech_soul_orbs',
      titleId: 'title_gym_ace',
    },
  },
  {
    id: 'q5_clocktower',
    order: 5,
    title: '终章大考：星象钟楼毕业终审',
    kind: 'main',
    summary: '打造高强神装，挑战并击败【第四章 · 星象钟楼终审厅】的终审时之钟魔！',
    introDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '钟楼顶端的时间法阵已经鸣响。战胜【终审时之钟魔】，学院便会正式为你举办毕业典礼，并签发通往【第 99 号异象大厦（第二幕）】的最高推荐函！',
      },
    ],
    completeDialogue: [
      {
        speaker: '导师 · 艾尔文',
        avatarKey: 'npc_mentor',
        text: '恭喜毕业，【星辉荣誉毕业生】！你已从稚嫩的见习生蜕变为独当一面的异象清障大师。广场东侧的【第 99 号异象大厦推荐门】已经为你亮起——在第二幕资料片正式开启前，你也可以继续挑战噩梦难度、凑齐毕业传说套装！',
      },
    ],
    objective: { type: 'clear_chapter', chapterIndex: 4, difficulty: 'normal' },
    grantsGraduation: true,
    rewards: {
      credits: 2200,
      xp: 1500,
      materials: { enhance_stone: 20, mat_stardust: 12 },
      runeId: 'mech_overclock',
      titleId: 'title_graduate',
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
