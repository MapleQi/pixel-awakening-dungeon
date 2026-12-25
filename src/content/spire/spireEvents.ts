import { SeededRNG } from '../../sim/core/rng';
import { SpireBlessingDef, SpireChoiceCard, SpireEventDef, SpireEventType } from '../../sim/rpg/types';

export const SPIRE_MAX_LAYERS = 5;

export const SPIRE_EVENTS: Record<SpireEventType, SpireEventDef> = {
  swarm: {
    type: 'swarm',
    name: '异象狂潮',
    tag: '稳健速刷',
    riskLevel: 'steady',
    accentColor: 0x66c7e8,
    iconKey: 'icon_ui_sword',
    desc: '2 波高密度章节异象连续压境，清场节奏干脆，稳定产出经验与强化石。',
    riskBonus: 0.25,
    wavesTotal: 2,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    eliteCount: 1,
    bonusEquipChance: 0.12,
  },
  elite_bounty: {
    type: 'elite_bounty',
    name: '赤金精英悬赏',
    tag: '高危 · 赏金狂飙',
    riskLevel: 'high',
    accentColor: 0xe63946,
    iconKey: 'icon_ui_crown',
    desc: '迎战强化精英小队（生命+28% / 攻击+20%），肃清即开启黄金秘匣并狂爆学分币、强化石与宝石！',
    riskBonus: 0.5,
    wavesTotal: 1,
    enemyHpMult: 1.28,
    enemyDmgMult: 1.2,
    eliteCount: 3,
    bonusEquipChance: 0.42,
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
    eliteCount: 0,
    bonusEquipChance: 0.24,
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
    bonusEquipChance: 0.32,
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
    bonusEquipChance: 0.1,
  },
  boss_trial: {
    type: 'boss_trial',
    name: '终审首领决战',
    tag: '第 5 层 · 守关首领',
    riskLevel: 'boss',
    accentColor: 0xc9383c,
    iconKey: 'icon_ui_crown',
    desc: '直面本章守关大 Boss！击败必掉海量学分币、首领核心、强化石与机制符文/高阶宝石并结算本章通关！',
    riskBonus: 0.6,
    wavesTotal: 1,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    eliteCount: 0,
    bonusEquipChance: 0.6,
  },
};

export const SPIRE_BLESSINGS: SpireBlessingDef[] = [
  {
    id: 'bless_overcharge',
    name: '星辉过载',
    iconKey: 'icon_ui_sword',
    shortDesc: '本局攻击力 +26%，暴击率 +8%',
    modifiers: [
      { stat: 'damage', kind: 'pct', value: 0.26 },
      { stat: 'critChance', kind: 'flat', value: 0.08 },
    ],
  },
  {
    id: 'bless_siphon',
    name: '噬魂虹吸',
    iconKey: 'icon_gem_purple',
    shortDesc: '本局生命偷取 +7%，立即回复 35% 生命',
    modifiers: [{ stat: 'lifesteal', kind: 'flat', value: 0.07 }],
    instantHealPct: 0.35,
  },
  {
    id: 'bless_tempo',
    name: '极速连咏',
    iconKey: 'icon_gem_yellow',
    shortDesc: '本局攻击速度 +24%，移速 +10%',
    modifiers: [
      { stat: 'attackSpeed', kind: 'pct', value: 0.24 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.1 },
    ],
  },
  {
    id: 'bless_aegis',
    name: '星辰壁垒',
    iconKey: 'icon_body',
    shortDesc: '本局最大生命 +26%，立即获得 40% 护盾',
    modifiers: [{ stat: 'maxHp', kind: 'pct', value: 0.26 }],
    instantShieldPct: 0.4,
  },
  {
    id: 'bless_executioner',
    name: '裂隙斩杀',
    iconKey: 'icon_gem_red',
    shortDesc: '本局暴击伤害 +45%，暴击率 +10%',
    modifiers: [
      { stat: 'critMult', kind: 'flat', value: 0.45 },
      { stat: 'critChance', kind: 'flat', value: 0.1 },
    ],
  },
  {
    id: 'bless_windwalker',
    name: '折跃幻步',
    iconKey: 'icon_ui_dash',
    shortDesc: '本局翻滚冷却 -35%，移动速度 +16%',
    modifiers: [
      { stat: 'dashCd', kind: 'pct', value: -0.35 },
      { stat: 'moveSpeed', kind: 'pct', value: 0.16 },
    ],
  },
  {
    id: 'bless_greed',
    name: '炼金贪欲',
    iconKey: 'icon_credits',
    shortDesc: '战利品倍率额外 +0.35×，攻击力 +14%',
    modifiers: [{ stat: 'damage', kind: 'pct', value: 0.14 }],
    extraRiskBonus: 0.35,
  },
  {
    id: 'bless_fortress',
    name: '护甲共鸣',
    iconKey: 'icon_gem_green',
    shortDesc: '本局护甲 +14%，最大生命 +18%，回复 30% 生命',
    modifiers: [
      { stat: 'armor', kind: 'flat', value: 0.14 },
      { stat: 'maxHp', kind: 'pct', value: 0.18 },
    ],
    instantHealPct: 0.3,
  },
];

export function getSpireBlessing(id: string): SpireBlessingDef | undefined {
  return SPIRE_BLESSINGS.find((b) => b.id === id);
}

/**
 * Rolls 3 distinct risk-vs-reward next-layer cards for Layers 2..4,
 * or 2 Boss Showdown contracts for the final Layer 5!
 */
export function rollSpireChoices(
  nextLayer: number,
  maxLayers: number,
  activeBlessingIds: ReadonlySet<string>,
  rng: SeededRNG
): SpireChoiceCard[] {
  const freshPool = SPIRE_BLESSINGS.filter((b) => !activeBlessingIds.has(b.id));
  const blessingPool = freshPool.length >= 3 ? [...freshPool] : [...SPIRE_BLESSINGS];
  const pickBlessing = (): SpireBlessingDef => {
    const idx = rng.int(0, blessingPool.length - 1);
    return blessingPool.splice(idx, 1)[0] ?? SPIRE_BLESSINGS[0];
  };

  if (nextLayer >= maxLayers) {
    const baseBoss = SPIRE_EVENTS.boss_trial;
    const b1 = pickBlessing();
    const b2 = pickBlessing();
    return [
      {
        id: `L${nextLayer}_boss_std`,
        nextLayer,
        event: baseBoss,
        blessing: b1,
        titleOverride: '稳健决战 · 迎战守关首领',
        descOverride: '以常规首领强度迎战本章 Boss，稳妥拿下首领核心与通关记录。',
        riskBonus: baseBoss.riskBonus + (b1.extraRiskBonus ?? 0),
        bossOverdrive: false,
      },
      {
        id: `L${nextLayer}_boss_overdrive`,
        nextLayer,
        event: baseBoss,
        blessing: b2,
        titleOverride: '赤金狂暴契约 · 赌徒终审',
        descOverride: '首领生命与攻击额外 +22%，但击败必多掉 1 枚首领核心与高阶宝石/符文且赏金倍率再 +0.45×！',
        riskBonus: baseBoss.riskBonus + 0.45 + (b2.extraRiskBonus ?? 0),
        bossOverdrive: true,
      },
    ];
  }

  // Layers 2..4: Guaranteed high-contrast 3-way choice!
  // Slot 1: Safe/Tactical (swarm or sanctum_pact)
  // Slot 2: High-Risk Gambler (elite_bounty or overload_survival)
  // Slot 3: Wild/Golden (treasure_rush or the other high-risk/tactical option)
  const slot1Type: SpireEventType = nextLayer === 2 ? 'swarm' : rng.chance(0.55) ? 'sanctum_pact' : 'swarm';
  const slot2Type: SpireEventType = rng.chance(0.58) ? 'elite_bounty' : 'overload_survival';
  const slot3Candidates: SpireEventType[] = ['treasure_rush', 'overload_survival', 'elite_bounty', 'sanctum_pact'].filter(
    (t) => t !== slot1Type && t !== slot2Type
  ) as SpireEventType[];
  const slot3Type: SpireEventType =
    slot3Candidates.includes('treasure_rush') && rng.chance(0.68)
      ? 'treasure_rush'
      : rng.pick(slot3Candidates);

  return [slot1Type, slot2Type, slot3Type].map((evType, i) => {
    const ev = SPIRE_EVENTS[evType];
    const blessing = pickBlessing();
    return {
      id: `L${nextLayer}_${evType}_${i}`,
      nextLayer,
      event: ev,
      blessing,
      riskBonus: ev.riskBonus + (blessing.extraRiskBonus ?? 0),
      bossOverdrive: false,
    };
  });
}
