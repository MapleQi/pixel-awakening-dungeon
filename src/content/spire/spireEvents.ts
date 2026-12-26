import { SeededRNG } from '../../sim/core/rng';
import {
  SpireBlessingDef,
  SpireChoiceCard,
  SpireEventDef,
  SpireEventType,
  SpireLayerMod,
} from '../../sim/rpg/types';

export const SPIRE_MAX_LAYERS = 5;

export const SPIRE_EVENTS: Record<SpireEventType, SpireEventDef> = {
  swarm: {
    type: 'swarm',
    name: '异象狂潮',
    tag: '稳健速刷',
    riskLevel: 'steady',
    accentColor: 0x66c7e8,
    iconKey: 'icon_ui_sword',
    desc: '2 波高密度章节异象连续压境，清场节奏干脆，稳定产出学分币与强化石。',
    riskBonus: 0.25,
    wavesTotal: 2,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    eliteCount: 1,
    bonusEquipChance: 0,
  },
  elite_bounty: {
    type: 'elite_bounty',
    name: '赤金精英悬赏',
    tag: '高危 · 赏金狂飙',
    riskLevel: 'high',
    accentColor: 0xe63946,
    iconKey: 'icon_ui_crown',
    desc: '迎战强化精英小队（生命+28% / 攻击+20%），肃清即开启黄金秘匣并狂爆学分币与宝石！',
    riskBonus: 0.5,
    wavesTotal: 1,
    enemyHpMult: 1.28,
    enemyDmgMult: 1.2,
    eliteCount: 3,
    bonusEquipChance: 0,
    bonusChest: true,
  },
  treasure_rush: {
    type: 'treasure_rush',
    name: '逃窜宝藏潮',
    tag: '16s 黄金狂欢',
    riskLevel: 'golden',
    accentColor: 0xf1cf7a,
    iconKey: 'icon_credits',
    desc: '16 秒内涌出大批携宝异象！击杀越多学分币与材料越丰厚，结束额外开启秘匣。',
    riskBonus: 0.35,
    timedSec: 16,
    wavesTotal: 99,
    enemyHpMult: 0.82,
    enemyDmgMult: 0.88,
    enemySpeedMult: 1.18,
    eliteCount: 0,
    bonusEquipChance: 0,
    bonusChest: true,
  },
  overload_survival: {
    type: 'overload_survival',
    name: '魔力过载突围',
    tag: '18s 高压生存',
    riskLevel: 'high',
    accentColor: 0xf97316,
    iconKey: 'icon_ui_warn',
    desc: '穹顶周期性降下星辉轰炸圈并持续增援，撑满 18 秒触发全屏净化冲击并爆出大宝箱！',
    riskBonus: 0.45,
    timedSec: 18,
    wavesTotal: 99,
    enemyHpMult: 1.08,
    enemyDmgMult: 1.12,
    eliteCount: 1,
    bonusEquipChance: 0,
    meteorsActive: true,
    bonusChest: true,
  },
  sanctum_pact: {
    type: 'sanctum_pact',
    name: '星辉秘契休整',
    tag: '回血续航',
    riskLevel: 'tactical',
    accentColor: 0x4cb874,
    iconKey: 'icon_potion',
    desc: '进入即回复 35% 生命并获 25% 星辉护盾，仅需肃清 1 波轻装守卫即可稳步深潜。',
    riskBonus: 0.15,
    wavesTotal: 1,
    enemyHpMult: 0.9,
    enemyDmgMult: 0.9,
    eliteCount: 0,
    bonusEquipChance: 0,
  },
  ambush_blitz: {
    type: 'ambush_blitz',
    name: '闪电伏击战',
    tag: '极速突袭',
    riskLevel: 'steady',
    accentColor: 0x38bdf8,
    iconKey: 'icon_ui_dash',
    desc: '1 波高速疾驰的突袭异象四面合围（移速+22%），速战速决且额外掉落双倍强化石！',
    riskBonus: 0.3,
    wavesTotal: 1,
    enemyHpMult: 0.92,
    enemyDmgMult: 1.08,
    enemySpeedMult: 1.22,
    eliteCount: 1,
    bonusEquipChance: 0,
  },
  cursed_greed: {
    type: 'cursed_greed',
    name: '贪婪诅咒试炼',
    tag: '高危赌徒',
    riskLevel: 'high',
    accentColor: 0xa855f7,
    iconKey: 'icon_ui_wax_seal',
    desc: '签订贪婪咒印：本层异象生命+22%、伤害+24%，但战利品倍率暴涨并附赠黄金秘匣！',
    riskBonus: 0.6,
    wavesTotal: 2,
    enemyHpMult: 1.22,
    enemyDmgMult: 1.24,
    eliteCount: 2,
    bonusEquipChance: 0,
    bonusChest: true,
  },
  arcane_duel: {
    type: 'arcane_duel',
    name: '双子首领演武',
    tag: '精英双子',
    riskLevel: 'high',
    accentColor: 0xf43f5e,
    iconKey: 'icon_rune',
    desc: '2 名巨化强化精英头目联手镇守星盘，击败必爆双倍宝石/机制符文与黄金秘匣！',
    riskBonus: 0.48,
    wavesTotal: 1,
    enemyHpMult: 1.42,
    enemyDmgMult: 1.18,
    eliteCount: 2,
    bonusEquipChance: 0,
    bonusChest: true,
  },
  meteor_vault: {
    type: 'meteor_vault',
    name: '星陨宝库',
    tag: '15s 险中求富',
    riskLevel: 'golden',
    accentColor: 0xf59e0b,
    iconKey: 'icon_ui_star',
    desc: '15 秒内一边躲避星陨轰炸圈一边收割携宝怪群，高危与暴富并存！',
    riskBonus: 0.52,
    timedSec: 15,
    wavesTotal: 99,
    enemyHpMult: 0.9,
    enemyDmgMult: 1.05,
    enemySpeedMult: 1.15,
    eliteCount: 1,
    bonusEquipChance: 0,
    meteorsActive: true,
    bonusChest: true,
  },
  boss_trial: {
    type: 'boss_trial',
    name: '终审首领决战',
    tag: '第 5 层 · 守关首领',
    riskLevel: 'boss',
    accentColor: 0xc9383c,
    iconKey: 'icon_ui_crown',
    desc: '直面本章守关大 Boss！击败必掉海量学分币、首领核心、强化石与机制符文并开启凯旋传送门！',
    riskBonus: 0.6,
    wavesTotal: 1,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    eliteCount: 0,
    bonusEquipChance: 0,
  },
};

export const NON_BOSS_EVENT_POOL: SpireEventType[] = [
  'swarm',
  'elite_bounty',
  'treasure_rush',
  'overload_survival',
  'sanctum_pact',
  'ambush_blitz',
  'cursed_greed',
  'arcane_duel',
  'meteor_vault',
];

export const SPIRE_LAYER_MODS: SpireLayerMod[] = [
  {
    id: 'mod_swift',
    name: '疾风异象',
    shortDesc: '敌移速+15% · 倍率+0.12×',
    riskBonus: 0.12,
    enemySpeedMult: 1.15,
  },
  {
    id: 'mod_bountiful',
    name: '富饶星脉',
    shortDesc: '本层学分币产出 +40%',
    riskBonus: 0.08,
    creditBonusPct: 0.4,
  },
  {
    id: 'mod_fortified',
    name: '重甲硬化',
    shortDesc: '敌生命+18% · 额外强化石+2',
    riskBonus: 0.15,
    enemyHpMult: 1.18,
    extraStones: 2,
  },
  {
    id: 'mod_gem_vein',
    name: '灵能晶簇',
    shortDesc: '宝石与机制符文掉率大幅提升',
    riskBonus: 0.1,
    extraGemChance: 0.35,
  },
  {
    id: 'mod_fervor',
    name: '狂热追猎',
    shortDesc: '精英数量+1 · 倍率+0.20×',
    riskBonus: 0.2,
    extraElites: 1,
    enemyDmgMult: 1.1,
  },
  {
    id: 'mod_starfall',
    name: '星陨余波',
    shortDesc: '附带天降轰炸圈 · 倍率+0.22×',
    riskBonus: 0.22,
    meteorsActive: true,
  },
];

export const SPIRE_BLESSINGS: SpireBlessingDef[] = [
  {
    id: 'bless_overcharge',
    name: '星辉过载',
    iconKey: 'icon_ui_sword',
    shortDesc: '本局攻击力 +14%，暴击率 +5%',
    modifiers: [
      { stat: 'damage', kind: 'pct', value: 0.14 },
      { stat: 'critChance', kind: 'flat', value: 0.05 },
    ],
  },
  {
    id: 'bless_siphon',
    name: '噬魂虹吸',
    iconKey: 'icon_gem_purple',
    shortDesc: '本局生命偷取 +3%，立即回复 28% 生命',
    modifiers: [{ stat: 'lifesteal', kind: 'flat', value: 0.03 }],
    instantHealPct: 0.28,
  },
  {
    id: 'bless_tempo',
    name: '极速连咏',
    iconKey: 'icon_gem_yellow',
    shortDesc: '本局攻击速度 +13%，移速 +8%',
    modifiers: [
      { stat: 'attackSpeed', kind: 'pct', value: 0.13 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.08 },
    ],
  },
  {
    id: 'bless_aegis',
    name: '星辰壁垒',
    iconKey: 'icon_body',
    shortDesc: '本局最大生命 +15%，立即获得 28% 护盾',
    modifiers: [{ stat: 'maxHp', kind: 'pct', value: 0.15 }],
    instantShieldPct: 0.28,
  },
  {
    id: 'bless_executioner',
    name: '裂隙斩杀',
    iconKey: 'icon_gem_red',
    shortDesc: '本局暴击伤害 +24%，暴击率 +6%',
    modifiers: [
      { stat: 'critMult', kind: 'flat', value: 0.24 },
      { stat: 'critChance', kind: 'flat', value: 0.06 },
    ],
  },
  {
    id: 'bless_windwalker',
    name: '折跃幻步',
    iconKey: 'icon_ui_dash',
    shortDesc: '本局翻滚冷却 -22%，移动速度 +12%',
    modifiers: [
      { stat: 'dashCd', kind: 'pct', value: -0.22 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.12 },
    ],
  },
  {
    id: 'bless_greed',
    name: '炼金贪欲',
    iconKey: 'icon_credits',
    shortDesc: '战利品倍率额外 +0.22×，攻击力 +8%',
    modifiers: [{ stat: 'damage', kind: 'pct', value: 0.08 }],
    extraRiskBonus: 0.22,
  },
  {
    id: 'bless_fortress',
    name: '护甲共鸣',
    iconKey: 'icon_gem_green',
    shortDesc: '本局护甲值 +45，最大生命 +12%，回复 24% 生命',
    modifiers: [
      { stat: 'armor', kind: 'flat', value: 45 },
      { stat: 'maxHp', kind: 'pct', value: 0.12 },
    ],
    instantHealPct: 0.24,
  },
  {
    id: 'bless_titan_vitality',
    name: '巨神血脉',
    iconKey: 'icon_potion',
    shortDesc: '本局最大生命 +22%，立即回复 35% 生命',
    modifiers: [{ stat: 'maxHp', kind: 'pct', value: 0.22 }],
    instantHealPct: 0.35,
  },
  {
    id: 'bless_arcane_storm',
    name: '星渊风暴',
    iconKey: 'icon_rune',
    shortDesc: '本局攻击力 +10%，攻速 +10%',
    modifiers: [
      { stat: 'damage', kind: 'pct', value: 0.1 },
      { stat: 'attackSpeed', kind: 'pct', value: 0.1 },
    ],
  },
  {
    id: 'bless_swift_hunter',
    name: '疾影追猎',
    iconKey: 'icon_feet',
    shortDesc: '本局暴击率 +9%，移动速度 +12%',
    modifiers: [
      { stat: 'critChance', kind: 'flat', value: 0.09 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.12 },
    ],
  },
  {
    id: 'bless_golden_touch',
    name: '点金秘术',
    iconKey: 'icon_enhance_stone',
    shortDesc: '战利品倍率 +0.18×，护甲值 +35，护盾 +20%',
    modifiers: [{ stat: 'armor', kind: 'flat', value: 35 }],
    instantShieldPct: 0.2,
    extraRiskBonus: 0.18,
  },
];

export interface AbyssAffixDef {
  id: string;
  name: string;
  desc: string;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  meteors?: boolean;
}

export const ABYSS_AFFIXES: AbyssAffixDef[] = [
  { id: 'abyss_fury', name: '深渊狂怒', desc: '全敌伤害额外 +15%，移速 +8%', hpMult: 1.0, dmgMult: 1.15, speedMult: 1.08 },
  { id: 'abyss_bulwark', name: '深渊壁垒', desc: '全敌生命额外 +22%，Boss 韧性上限提升', hpMult: 1.22, dmgMult: 1.0, speedMult: 1.0 },
  { id: 'abyss_starfall', name: '星陨灾厄', desc: '全层周期性天降星陨轰炸圈，需持续走位', hpMult: 1.08, dmgMult: 1.08, speedMult: 1.0, meteors: true },
  { id: 'abyss_haste', name: '疾速潮汐', desc: '全敌移速 +16%，压迫感拉满', hpMult: 1.05, dmgMult: 1.06, speedMult: 1.16 },
];

export function getAbyssScaling(abyssTier: number): {
  chapterIndex: number;
  hpMult: number;
  dmgMult: number;
  rewardMult: number;
  affix: AbyssAffixDef;
} {
  const t = Math.max(1, Math.floor(abyssTier));
  const chapterIndex = ((t - 1) % 4) + 1;
  const affix = ABYSS_AFFIXES[(t - 1) % ABYSS_AFFIXES.length];
  return {
    chapterIndex,
    hpMult: Math.pow(1.18, t - 1) * affix.hpMult,
    dmgMult: Math.pow(1.1, t - 1) * affix.dmgMult,
    rewardMult: 1 + (t - 1) * 0.22,
    affix,
  };
}

export function getSpireBlessing(id: string): SpireBlessingDef | undefined {
  return SPIRE_BLESSINGS.find((b) => b.id === id);
}

function shuffleInPlace<T>(arr: T[], rng: SeededRNG): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Truly randomized 3-card Spire choice generator:
 * Shuffles across 9 distinct non-boss events (avoiding repeating the exact previous event),
 * optionally pairs random dynamic layer modifiers (55% chance), and assigns unique random Run Blessings!
 */
export function rollSpireChoices(
  nextLayer: number,
  maxLayers: number,
  activeBlessingIds: ReadonlySet<string>,
  prevEventType: SpireEventType | null,
  rng: SeededRNG
): SpireChoiceCard[] {
  const freshPool = SPIRE_BLESSINGS.filter((b) => !activeBlessingIds.has(b.id));
  const blessingPool = shuffleInPlace(freshPool.length >= 3 ? [...freshPool] : [...SPIRE_BLESSINGS], rng);
  const pickBlessing = (): SpireBlessingDef => blessingPool.pop() ?? SPIRE_BLESSINGS[0];

  if (nextLayer >= maxLayers) {
    const baseBoss = SPIRE_EVENTS.boss_trial;
    const bossVariants: Array<{
      id: string;
      title: string;
      desc: string;
      extraRisk: number;
      overdrive: boolean;
      mod?: SpireLayerMod;
    }> = [
      {
        id: `L${nextLayer}_boss_std`,
        title: '稳健决战 · 迎战守关首领',
        desc: '以常规首领强度迎战本章 Boss，稳妥拿下首领核心与通关记录。',
        extraRisk: 0,
        overdrive: false,
      },
      {
        id: `L${nextLayer}_boss_overdrive`,
        title: '赤金狂暴契约 · 赌徒终审',
        desc: '首领生命与攻击额外 +22%，但击败必多掉 1 枚首领核心与高阶宝石/符文且赏金倍率再 +0.45×！',
        extraRisk: 0.45,
        overdrive: true,
      },
      {
        id: `L${nextLayer}_boss_starfall`,
        title: '星陨过载终审 · 巅峰试炼',
        desc: '首领战期间天降星陨轰炸圈，且首领小幅强化，击败额外收获双倍赏金倍率（+0.55×）与额外核心！',
        extraRisk: 0.55,
        overdrive: true,
        mod: SPIRE_LAYER_MODS.find((m) => m.id === 'mod_starfall'),
      },
    ];
    // Always keep standard option + 1 randomly rolled high-risk Boss Contract!
    const highRiskPick = rng.chance(0.5) ? bossVariants[1] : bossVariants[2];
    return [bossVariants[0], highRiskPick].map((v) => {
      const bl = pickBlessing();
      return {
        id: v.id,
        nextLayer,
        event: baseBoss,
        mod: v.mod,
        blessing: bl,
        titleOverride: v.title,
        descOverride: v.desc,
        riskBonus: Math.round((baseBoss.riskBonus + v.extraRisk + (bl.extraRiskBonus ?? 0)) * 100) / 100,
        bossOverdrive: v.overdrive,
      };
    });
  }

  // Layers 2..4: True Fisher-Yates shuffle across all 9 distinct non-boss events (no fixed slots!)
  const candidates = shuffleInPlace(
    NON_BOSS_EVENT_POOL.filter((t) => t !== prevEventType),
    rng
  );
  const pickedEvents = candidates.slice(0, 3);
  const modPool = shuffleInPlace([...SPIRE_LAYER_MODS], rng);

  return pickedEvents.map((evType, i) => {
    const ev = SPIRE_EVENTS[evType];
    const blessing = pickBlessing();
    // 60% chance each card rolls a distinct random layer modifier (avoiding duplicate meteors on timed meteor events)
    let mod: SpireLayerMod | undefined;
    if (rng.chance(0.6) && modPool.length > 0) {
      const idx = modPool.findIndex((m) => !(m.meteorsActive && ev.meteorsActive));
      if (idx >= 0) mod = modPool.splice(idx, 1)[0];
    }
    const riskBonus =
      Math.round((ev.riskBonus + (mod?.riskBonus ?? 0) + (blessing.extraRiskBonus ?? 0)) * 100) / 100;
    return {
      id: `L${nextLayer}_${evType}_${i}_${rng.int(100, 999)}`,
      nextLayer,
      event: ev,
      mod,
      blessing,
      riskBonus,
      bossOverdrive: false,
    };
  });
}
