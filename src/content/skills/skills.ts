import { ActiveSkillDef, TacticalSkillId, UltimateSkillDef, UltimateSkillId } from '../../sim/rpg/types';

export const TACTICAL_SKILLS: Record<TacticalSkillId, ActiveSkillDef> = {
  starfall_cleave: {
    id: 'starfall_cleave',
    name: '星辉裂空斩',
    tag: '破韧重斩 · 打断',
    iconKey: 'icon_ui_sword',
    accentColor: 0x66c7e8,
    cooldown: 5.5,
    wardBreak: 40,
    desc: '挥出 185px 巨幅星辉月牙重斩，造成 260% 攻击力伤害并击退敌人；对 Boss 造成高额破韧值（40），击破韧性可直接打断 Boss 大招并使其易伤 3.5 秒！',
  },
  singularity_well: {
    id: 'singularity_well',
    name: '重力奇点阵',
    tag: '黑洞聚怪 · 减速',
    iconKey: 'icon_rune',
    accentColor: 0xa855f7,
    cooldown: 7.5,
    wardBreak: 32,
    desc: '在瞄准处展开持续 3.2 秒的黑洞奇点，持续牵引聚怪、减速 40% 并每 0.4 秒爆发 58% 攻击力范围星渊伤害与破韧，清群与连招神技！',
  },
  aegis_pulse: {
    id: 'aegis_pulse',
    name: '星盾反震',
    tag: '清弹护盾 · 反打',
    iconKey: 'icon_body',
    accentColor: 0xf1cf7a,
    cooldown: 8.0,
    wardBreak: 24,
    desc: '立刻获得 28% 最大生命星辉护盾，彻底震碎周身 225px 内所有敌方弹幕，并震退近身敌人造成 155% 攻击力范围冲击！',
  },
};

export const ULTIMATE_SKILLS: Record<UltimateSkillId, UltimateSkillDef> = {
  astral_judgment: {
    id: 'astral_judgment',
    name: '星穹审判 · 轨道星陨',
    tag: '轨道轰炸 · 破韧奥义',
    iconKey: 'icon_ui_star',
    accentColor: 0xf6dc8d,
    chargeMax: 100,
    wardBreak: 85,
    desc: '施放瞬间短暂无敌并召唤 7 道星穹光柱锁定敌群与 Boss 依次轰击，每道造成 225% 攻击力范围伤害并大幅削减 Boss 韧性！',
  },
  chronos_domain: {
    id: 'chronos_domain',
    name: '时律超载 · 领域展开',
    tag: '弹幕减速 · 极速爆发',
    iconKey: 'icon_ui_crown',
    accentColor: 0x66c7e8,
    chargeMax: 100,
    wardBreak: 30,
    desc: '以自身为中心展开 6 秒金色星盘时间领域：领域内敌方移速与弹幕减速 50%，自身获得 +30% 攻速、+18% 暴击率与双倍主动技冷却恢复！',
  },
};

export const TACTICAL_SKILL_LIST: ActiveSkillDef[] = Object.values(TACTICAL_SKILLS);
export const ULTIMATE_SKILL_LIST: UltimateSkillDef[] = Object.values(ULTIMATE_SKILLS);

export function getTacticalSkill(id?: TacticalSkillId | null): ActiveSkillDef {
  return (id && TACTICAL_SKILLS[id]) || TACTICAL_SKILLS.starfall_cleave;
}

export function getUltimateSkill(id?: UltimateSkillId | null): UltimateSkillDef {
  return (id && ULTIMATE_SKILLS[id]) || ULTIMATE_SKILLS.astral_judgment;
}
