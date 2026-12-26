import { EquipSlot, ItemRarity } from '../../sim/core/types';
import { ItemTemplate, MechanicId, RuneDef, SetDef } from '../../sim/rpg/types';
import { StatKey } from '../../sim/stats/statPipeline';

/**
 * V5 Compressed Rarity Multipliers:
 * Quality shines through extra Affix slots, Sockets, and Legendary Mechanics —
 * NOT exponential raw stat inflation!
 */
export const RARITY_META: Record<
  ItemRarity,
  { name: string; color: string; inkColor: string; hex: number; statMult: number; affixCount: number; sockets: number }
> = {
  common: { name: '普通', color: '#e8dec6', inkColor: '#5c4b39', hex: 0xe8dec6, statMult: 1.0, affixCount: 0, sockets: 0 },
  uncommon: { name: '精良', color: '#6be094', inkColor: '#1b693c', hex: 0x6be094, statMult: 1.12, affixCount: 1, sockets: 0 },
  rare: { name: '稀有', color: '#78c6ff', inkColor: '#184f8c', hex: 0x78c6ff, statMult: 1.26, affixCount: 2, sockets: 1 },
  epic: { name: '史诗', color: '#d4a3ff', inkColor: '#692a8c', hex: 0xd4a3ff, statMult: 1.42, affixCount: 3, sockets: 2 },
  legendary: { name: '传说', color: '#f7c954', inkColor: '#9e5606', hex: 0xf7c954, statMult: 1.6, affixCount: 3, sockets: 2 },
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '主武器',
  head: '头饰',
  body: '学袍',
  hands: '护手',
  feet: '战靴',
  accessory: '徽章',
};

/**
 * V5 Trade-Off Core Mechanic Runes (Max 3 simultaneous active cores!).
 * Every rune reshapes gameplay with both a signature payoff AND a real build trade-off.
 */
export const MECHANIC_RUNES: Record<MechanicId, RuneDef> = {
  mech_multishot: {
    id: 'mech_multishot',
    name: '多重齐射符文',
    iconKey: 'icon_rune',
    color: '#38bdf8',
    shortTag: '弹幕+2 / 单发-18%',
    desc: '普攻额外追加 2 道侧翼弹幕或宽幅剑气，横扫群怪质变。',
    tradeoffDesc: '代价：基础攻击力 -18%',
    cpValue: 85,
  },
  mech_chain_lightning: {
    id: 'mech_chain_lightning',
    name: '雷霆连锁符文',
    iconKey: 'icon_rune',
    color: '#a78bfa',
    shortTag: '电链弹射 / 暴伤-15%',
    desc: '攻击命中时 35% 概率触发 3 跳星辉链电（50% 攻击力，受灵能加成）。',
    tradeoffDesc: '代价：暴击伤害 -15%',
    cpValue: 90,
  },
  mech_soul_orbs: {
    id: 'mech_soul_orbs',
    name: '噬魂环绕符文',
    iconKey: 'icon_rune',
    color: '#f43f5e',
    shortTag: '魂球续航 / 攻速-10%',
    desc: '周身环绕 3 颗星辉噬魂球绞杀近身敌人，并触发温和生命回复（受每秒吸血上限约束）。',
    tradeoffDesc: '代价：主武器攻击速度 -10%',
    cpValue: 92,
  },
  mech_titan_thorns: {
    id: 'mech_titan_thorns',
    name: '巨神反伤符文',
    iconKey: 'icon_rune',
    color: '#10b981',
    shortTag: '血牛反伤 / 移速-10%',
    desc: '将最大生命的 4% 额外转化为攻击力；受击时释放反震冲击波并获 10% 护盾。',
    tradeoffDesc: '代价：移动速度 -10%，暴击率 -8%',
    cpValue: 95,
  },
  mech_explosive_burst: {
    id: 'mech_explosive_burst',
    name: '爆裂追击符文',
    iconKey: 'icon_rune',
    color: '#f97316',
    shortTag: '爆裂清场 / 翻滚+0.25s',
    desc: '击杀敌人或暴击时引爆炼金星爆（65% 攻击力范围伤害），连环清场。',
    tradeoffDesc: '代价：翻滚冷却 +0.25 秒',
    cpValue: 88,
  },
  mech_overclock: {
    id: 'mech_overclock',
    name: '超频极速符文',
    iconKey: 'icon_rune',
    color: '#facc15',
    shortTag: '攻速破限3.2 / 血-15%',
    desc: '攻速上限由 2.2 提升至 3.2，攻速 +28%，且每 6 次攻击发射穿透星辉射线。',
    tradeoffDesc: '代价：最大生命 -15%，基础攻击力 -12%',
    cpValue: 105,
  },
  mech_crit_nova: {
    id: 'mech_crit_nova',
    name: '星辉暴击新星',
    iconKey: 'icon_rune',
    color: '#fbbf24',
    shortTag: '暴击星爆 / 攻击-10%',
    desc: '暴击时在目标脚下引爆星辰新星，额外造成 55% 攻击力范围伤害（0.65s 冷却）。',
    tradeoffDesc: '代价：基础攻击力 -10%',
    cpValue: 92,
  },
  mech_dash_echo: {
    id: 'mech_dash_echo',
    name: '时律残影折跃',
    iconKey: 'icon_rune',
    color: '#818cf8',
    shortTag: '翻滚星弹 / 血-10%',
    desc: '翻滚时留下残影向周围齐射 5 发追踪星弹，并立即获得 12% 最大生命护盾。',
    tradeoffDesc: '代价：最大生命 -10%',
    cpValue: 95,
  },
};

export const ITEM_SETS: Record<string, SetDef> = {
  set_librarian: {
    id: 'set_librarian',
    name: '书库学者套装',
    themeColor: '#38bdf8',
    bonuses: [
      {
        pieces: 2,
        desc: '攻击力 +10%，暴击率 +5%',
        modifiers: [
          { stat: 'damage', kind: 'pct', value: 0.1 },
          { stat: 'critChance', kind: 'flat', value: 0.05 },
        ],
      },
      {
        pieces: 4,
        desc: '激活【雷霆连锁】：高频触发星辉链电（占用 1 枚核心机制位）',
        mechanicId: 'mech_chain_lightning',
      },
    ],
  },
  set_alchemist: {
    id: 'set_alchemist',
    name: '炼金过载套装',
    themeColor: '#34d399',
    bonuses: [
      {
        pieces: 2,
        desc: '最大生命 +14%，护甲值 +28，吸血 +3%',
        modifiers: [
          { stat: 'maxHp', kind: 'pct', value: 0.14 },
          { stat: 'armor', kind: 'flat', value: 28 },
          { stat: 'lifesteal', kind: 'flat', value: 0.03 },
        ],
      },
      {
        pieces: 4,
        desc: '激活【爆裂追击】：暴击与击杀持续引爆炼金星爆',
        mechanicId: 'mech_explosive_burst',
      },
    ],
  },
  set_chronos: {
    id: 'set_chronos',
    name: '钟楼时律套装',
    themeColor: '#facc15',
    bonuses: [
      {
        pieces: 2,
        desc: '攻击速度 +12%，暴击伤害 +24%',
        modifiers: [
          { stat: 'attackSpeed', kind: 'pct', value: 0.12 },
          { stat: 'critMult', kind: 'flat', value: 0.24 },
        ],
      },
      {
        pieces: 4,
        desc: '激活【时律残影折跃】：每次翻滚齐射追踪星弹并获护盾',
        mechanicId: 'mech_dash_echo',
      },
    ],
  },
};

export const ITEM_TEMPLATES: ItemTemplate[] = [
  // ==================== WEAPONS (4 Archetypes x 4 Gentle Hardcore Tiers: 16 -> 25 -> 38 -> 56) ====================
  // Tier 1 (Lv.1-6)
  {
    id: 'wpn_pen_t1',
    name: '见习光绘钢笔剑',
    slot: 'weapon',
    weaponArchetype: 'pen_blade',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_pen_blade',
    tier: 1,
    reqLevel: 1,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 16 },
      { stat: 'critChance', kind: 'flat', value: 0.04 },
    ],
    defaultLegendaryTrait: 'mech_crit_nova',
    desc: '近中程宽弧星辉剑气，清杂与近战破防手感兼备。',
  },
  {
    id: 'wpn_cube_t1',
    name: '基础演算魔方枪',
    slot: 'weapon',
    weaponArchetype: 'cube_gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_cube_gun',
    tier: 1,
    reqLevel: 1,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 12 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.12 },
    ],
    defaultLegendaryTrait: 'mech_multishot',
    desc: '轻巧高频连射魔导弹，适合攻速暴击流派。',
  },
  {
    id: 'wpn_cannon_t1',
    name: '实训炼金爆裂炮',
    slot: 'weapon',
    weaponArchetype: 'alch_cannon',
    iconKey: 'icon_wpn_cannon',
    spriteKey: 'wpn_alch_cannon',
    tier: 1,
    reqLevel: 1,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 24 },
      { stat: 'attackSpeed', kind: 'pct', value: -0.16 },
    ],
    defaultLegendaryTrait: 'mech_explosive_burst',
    desc: '发射爆裂炼金炮弹，命中即引发范围冲击伤害。',
  },
  {
    id: 'wpn_staff_t1',
    name: '星辉见习教鞭',
    slot: 'weapon',
    weaponArchetype: 'star_staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_star_staff',
    tier: 1,
    reqLevel: 1,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 15 },
      { stat: 'critMult', kind: 'flat', value: 0.12 },
    ],
    defaultLegendaryTrait: 'mech_chain_lightning',
    desc: '发射自动追踪穿透星球，灵能触发流首选。',
  },

  // Tier 2 (Lv.6-12)
  {
    id: 'wpn_pen_t2',
    name: '秘银墨韵斩舰笔',
    slot: 'weapon',
    weaponArchetype: 'pen_blade',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_pen_blade',
    tier: 2,
    reqLevel: 6,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 25 },
      { stat: 'critChance', kind: 'flat', value: 0.06 },
    ],
    defaultLegendaryTrait: 'mech_soul_orbs',
    desc: '融入古籍魔导核心锻造，挥斩自带湛蓝星焰。',
  },
  {
    id: 'wpn_cube_t2',
    name: '过载脉冲演算枪',
    slot: 'weapon',
    weaponArchetype: 'cube_gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_cube_gun',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 19 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.18 },
    ],
    defaultLegendaryTrait: 'mech_overclock',
    desc: '实验楼线圈魔改后的高速连发枪，倾泻魔弹如暴雨。',
  },
  {
    id: 'wpn_cannon_t2',
    name: '反应釜重型轰鸣炮',
    slot: 'weapon',
    weaponArchetype: 'alch_cannon',
    iconKey: 'icon_wpn_cannon',
    spriteKey: 'wpn_alch_cannon',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 37 },
      { stat: 'maxHp', kind: 'flat', value: 35 },
    ],
    defaultLegendaryTrait: 'mech_explosive_burst',
    desc: '以反应炉芯驱动，每一炮都震撼整座实验室。',
  },
  {
    id: 'wpn_staff_t2',
    name: '古籍星轨权杖',
    slot: 'weapon',
    weaponArchetype: 'star_staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_star_staff',
    tier: 2,
    reqLevel: 6,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 23 },
      { stat: 'critMult', kind: 'flat', value: 0.18 },
    ],
    defaultLegendaryTrait: 'mech_chain_lightning',
    desc: '铭刻星象公式的二阶法杖，大幅增强元素链电威力。',
  },

  // Tier 3 (Lv.12-18)
  {
    id: 'wpn_pen_t3',
    name: '星铸碎空光刃笔',
    slot: 'weapon',
    weaponArchetype: 'pen_blade',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_pen_blade',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 38 },
      { stat: 'critChance', kind: 'flat', value: 0.08 },
      { stat: 'lifesteal', kind: 'flat', value: 0.025 },
    ],
    defaultLegendaryTrait: 'mech_crit_nova',
    desc: '以体育馆星铸精铁重塑剑锋，兼具吸血与暴击爆发。',
  },
  {
    id: 'wpn_cube_t3',
    name: '铁血加特林魔方',
    slot: 'weapon',
    weaponArchetype: 'cube_gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_cube_gun',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 29 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.24 },
      { stat: 'critChance', kind: 'flat', value: 0.05 },
    ],
    defaultLegendaryTrait: 'mech_overclock',
    desc: '高转速六面体连射核心，打造高频连射流派。',
  },
  {
    id: 'wpn_cannon_t3',
    name: '重力坍缩炼金炮',
    slot: 'weapon',
    weaponArchetype: 'alch_cannon',
    iconKey: 'icon_wpn_cannon',
    spriteKey: 'wpn_alch_cannon',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 56 },
      { stat: 'maxHp', kind: 'flat', value: 72 },
    ],
    defaultLegendaryTrait: 'mech_titan_thorns',
    desc: '以重力哑铃核心锻造的重炮，血越厚轰炸越强悍。',
  },
  {
    id: 'wpn_staff_t3',
    name: '星穹雷耀仪轨杖',
    slot: 'weapon',
    weaponArchetype: 'star_staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_star_staff',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 35 },
      { stat: 'critMult', kind: 'flat', value: 0.28 },
    ],
    defaultLegendaryTrait: 'mech_chain_lightning',
    desc: '三阶精工魔导法杖，追踪星球穿透群怪。',
  },

  // Tier 4 Graduation Weapons (Lv.18-24)
  {
    id: 'wpn_pen_t4',
    name: '【毕业神器】时律断章光笔剑',
    slot: 'weapon',
    weaponArchetype: 'pen_blade',
    iconKey: 'icon_wpn_pen',
    spriteKey: 'wpn_pen_blade',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 56 },
      { stat: 'critChance', kind: 'flat', value: 0.1 },
      { stat: 'lifesteal', kind: 'flat', value: 0.035 },
    ],
    defaultLegendaryTrait: 'mech_crit_nova',
    desc: '封印时之钟摆圣核的学院至宝，挥剑即刻撕裂异象时空。',
  },
  {
    id: 'wpn_cube_t4',
    name: '【毕业神器】星界终末连射魔方',
    slot: 'weapon',
    weaponArchetype: 'cube_gun',
    iconKey: 'icon_wpn_cube',
    spriteKey: 'wpn_cube_gun',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 43 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.3 },
      { stat: 'critChance', kind: 'flat', value: 0.07 },
    ],
    defaultLegendaryTrait: 'mech_overclock',
    desc: '无限演算星界弹道的终极魔导枪，直指星渊深层与第 99 号大厦。',
  },
  {
    id: 'wpn_cannon_t4',
    name: '【毕业神器】星陨坍缩终审炮',
    slot: 'weapon',
    weaponArchetype: 'alch_cannon',
    iconKey: 'icon_wpn_cannon',
    spriteKey: 'wpn_alch_cannon',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 82 },
      { stat: 'maxHp', kind: 'flat', value: 115 },
    ],
    defaultLegendaryTrait: 'mech_explosive_burst',
    desc: '以钟楼星砂驱动的四阶重炮，每发皆携毁灭级星陨冲击。',
  },
  {
    id: 'wpn_staff_t4',
    name: '【毕业神器】天体时轨圣杖',
    slot: 'weapon',
    weaponArchetype: 'star_staff',
    iconKey: 'icon_wpn_staff',
    spriteKey: 'wpn_star_staff',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 52 },
      { stat: 'critMult', kind: 'flat', value: 0.36 },
    ],
    defaultLegendaryTrait: 'mech_chain_lightning',
    desc: '钟楼大星盘核心重铸的终极法杖，星轨追踪贯通全场。',
  },

  // ==================== ARMOR & ACCESSORY SLOTS (T1 -> T4, Armor Rating System!) ====================
  // HEAD
  {
    id: 'head_t1',
    name: '见习星纹软帽',
    slot: 'head',
    iconKey: 'icon_head',
    tier: 1,
    reqLevel: 1,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 30 },
      { stat: 'armor', kind: 'flat', value: 14 },
    ],
    desc: '星辉学院新生制式兜帽，提供基础护甲值。',
  },
  {
    id: 'head_t2',
    name: '防爆护目学者帽',
    slot: 'head',
    iconKey: 'icon_head',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 58 },
      { stat: 'armor', kind: 'flat', value: 28 },
      { stat: 'critChance', kind: 'flat', value: 0.03 },
    ],
    desc: '自带黄铜防爆护目镜，实验楼老生标配。',
  },
  {
    id: 'head_t3',
    name: '星铸战术头环',
    slot: 'head',
    iconKey: 'icon_head',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 98 },
      { stat: 'armor', kind: 'flat', value: 48 },
      { stat: 'critMult', kind: 'flat', value: 0.14 },
    ],
    desc: '体育馆特训合金打造的轻量护额。',
  },
  {
    id: 'head_t4',
    name: '时律星冠学士帽',
    slot: 'head',
    iconKey: 'icon_head',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 150 },
      { stat: 'armor', kind: 'flat', value: 74 },
      { stat: 'critChance', kind: 'flat', value: 0.06 },
    ],
    desc: '唯有征服星象钟楼的精英方能佩戴的荣耀桂冠。',
  },

  // BODY
  {
    id: 'body_t1',
    name: '星辉制式学徒袍',
    slot: 'body',
    iconKey: 'icon_body',
    tier: 1,
    reqLevel: 1,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 54 },
      { stat: 'armor', kind: 'flat', value: 22 },
    ],
    desc: '深蓝金边的学院斗篷，内衬符文棉布。',
  },
  {
    id: 'body_t2',
    name: '耐酸炼金实验大衣',
    slot: 'body',
    iconKey: 'icon_body',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 105 },
      { stat: 'armor', kind: 'flat', value: 44 },
    ],
    desc: '厚实炼金涂层风衣，大幅增强生存容错。',
  },
  {
    id: 'body_t3',
    name: '铁血配重训练甲',
    slot: 'body',
    iconKey: 'icon_body',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 175 },
      { stat: 'armor', kind: 'flat', value: 76 },
      { stat: 'damage', kind: 'pct', value: 0.06 },
    ],
    desc: '脱下配重块前是负重修行，穿上就是重装堡垒。',
  },
  {
    id: 'body_t4',
    name: '星象首席星辰法袍',
    slot: 'body',
    iconKey: 'icon_body',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'maxHp', kind: 'flat', value: 270 },
      { stat: 'armor', kind: 'flat', value: 118 },
      { stat: 'damage', kind: 'pct', value: 0.1 },
    ],
    desc: '以高纯星砂织就的毕业战袍，流光护体。',
  },

  // HANDS
  {
    id: 'hands_t1',
    name: '书库防墨护腕',
    slot: 'hands',
    iconKey: 'icon_hands',
    tier: 1,
    reqLevel: 1,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 5 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.04 },
    ],
    desc: '防止抄写符文沾墨的实用护手，顺手提高出手速率。',
  },
  {
    id: 'hands_t2',
    name: '黄铜导流炼金手套',
    slot: 'hands',
    iconKey: 'icon_hands',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 11 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.07 },
      { stat: 'critChance', kind: 'flat', value: 0.03 },
    ],
    desc: '内嵌铜丝魔导回路，显著加速施法与装填。',
  },
  {
    id: 'hands_t3',
    name: '体测铁拳助力护手',
    slot: 'hands',
    iconKey: 'icon_hands',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 20 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.1 },
      { stat: 'critMult', kind: 'flat', value: 0.14 },
    ],
    desc: '重型构装体零件改造，爆发伤害跃升。',
  },
  {
    id: 'hands_t4',
    name: '时律星刻握持手套',
    slot: 'hands',
    iconKey: 'icon_hands',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 32 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.13 },
      { stat: 'critChance', kind: 'flat', value: 0.06 },
    ],
    desc: '指尖铭刻星轨加速阵，快如残影。',
  },

  // FEET
  {
    id: 'feet_t1',
    name: '青石跑课轻便靴',
    slot: 'feet',
    iconKey: 'icon_feet',
    tier: 1,
    reqLevel: 1,
    baseStats: [
      { stat: 'moveSpeed', kind: 'flat', value: 16 },
      { stat: 'maxHp', kind: 'flat', value: 22 },
    ],
    desc: '赶早八从不迟到的秘密武器。',
  },
  {
    id: 'feet_t2',
    name: '绝缘疾行实验靴',
    slot: 'feet',
    iconKey: 'icon_feet',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'moveSpeed', kind: 'flat', value: 24 },
      { stat: 'dashCd', kind: 'flat', value: -0.1 },
      { stat: 'maxHp', kind: 'flat', value: 45 },
    ],
    desc: '厚橡胶底无惧漏电线圈，翻滚更灵巧。',
  },
  {
    id: 'feet_t3',
    name: '弹簧体测冲刺靴',
    slot: 'feet',
    iconKey: 'icon_feet',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'moveSpeed', kind: 'flat', value: 34 },
      { stat: 'dashCd', kind: 'flat', value: -0.18 },
      { stat: 'maxHp', kind: 'flat', value: 78 },
    ],
    desc: '体育馆满分跑鞋，自带魔导缓冲弹簧。',
  },
  {
    id: 'feet_t4',
    name: '星轨瞬步毕业靴',
    slot: 'feet',
    iconKey: 'icon_feet',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'moveSpeed', kind: 'flat', value: 46 },
      { stat: 'dashCd', kind: 'flat', value: -0.26 },
      { stat: 'maxHp', kind: 'flat', value: 120 },
    ],
    desc: '踏步间留有星尘微光，大幅压缩闪避真空期。',
  },

  // ACCESSORY
  {
    id: 'acc_t1',
    name: '书库借阅铜徽章',
    slot: 'accessory',
    iconKey: 'icon_accessory',
    tier: 1,
    reqLevel: 1,
    setId: 'set_librarian',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 5 },
      { stat: 'lifesteal', kind: 'flat', value: 0.015 },
    ],
    defaultLegendaryTrait: 'mech_soul_orbs',
    desc: '隐约散发魔力余温的学院徽记。',
  },
  {
    id: 'acc_t2',
    name: '嗜血炼金怀表',
    slot: 'accessory',
    iconKey: 'icon_accessory',
    tier: 2,
    reqLevel: 6,
    setId: 'set_alchemist',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 11 },
      { stat: 'lifesteal', kind: 'flat', value: 0.025 },
      { stat: 'critChance', kind: 'flat', value: 0.035 },
    ],
    defaultLegendaryTrait: 'mech_soul_orbs',
    desc: '以炼金水晶驱动的怀表，提供稳定战斗续航。',
  },
  {
    id: 'acc_t3',
    name: '铁血全勤奖章',
    slot: 'accessory',
    iconKey: 'icon_accessory',
    tier: 3,
    reqLevel: 12,
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 20 },
      { stat: 'maxHp', kind: 'flat', value: 78 },
      { stat: 'lifesteal', kind: 'flat', value: 0.035 },
    ],
    defaultLegendaryTrait: 'mech_titan_thorns',
    desc: '全勤见习生荣誉勋章，攻守兼备。',
  },
  {
    id: 'acc_t4',
    name: '终审星盘圣徽',
    slot: 'accessory',
    iconKey: 'icon_accessory',
    tier: 4,
    reqLevel: 18,
    setId: 'set_chronos',
    baseStats: [
      { stat: 'damage', kind: 'flat', value: 32 },
      { stat: 'critChance', kind: 'flat', value: 0.06 },
      { stat: 'lifesteal', kind: 'flat', value: 0.045 },
    ],
    defaultLegendaryTrait: 'mech_dash_echo',
    desc: '凝聚星象钟楼精华的毕业圣徽。',
  },
];

export const AFFIX_POOL: Array<{
  stat: StatKey;
  kind: 'flat' | 'pct';
  label: string;
  baseMin: number;
  baseMax: number;
  scalePerTier: number;
}> = [
  { stat: 'damage', kind: 'flat', label: '攻击力', baseMin: 2, baseMax: 5, scalePerTier: 1.55 },
  { stat: 'damage', kind: 'pct', label: '攻击加成', baseMin: 0.03, baseMax: 0.065, scalePerTier: 1.15 },
  { stat: 'maxHp', kind: 'flat', label: '最大生命', baseMin: 14, baseMax: 28, scalePerTier: 1.6 },
  { stat: 'attackSpeed', kind: 'pct', label: '攻击速度', baseMin: 0.03, baseMax: 0.065, scalePerTier: 1.14 },
  { stat: 'critChance', kind: 'flat', label: '暴击率', baseMin: 0.015, baseMax: 0.035, scalePerTier: 1.16 },
  { stat: 'critMult', kind: 'flat', label: '暴击伤害', baseMin: 0.05, baseMax: 0.12, scalePerTier: 1.18 },
  { stat: 'armor', kind: 'flat', label: '护甲值', baseMin: 8, baseMax: 16, scalePerTier: 1.55 },
  { stat: 'lifesteal', kind: 'flat', label: '生命偷取', baseMin: 0.008, baseMax: 0.018, scalePerTier: 1.15 },
  { stat: 'moveSpeed', kind: 'flat', label: '移动速度', baseMin: 6, baseMax: 14, scalePerTier: 1.14 },
];

export function getItemTemplate(id: string): ItemTemplate {
  return ITEM_TEMPLATES.find((t) => t.id === id) ?? ITEM_TEMPLATES[0];
}
