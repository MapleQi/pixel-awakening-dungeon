import React, { useState } from 'react';
import { WeaponArchetype } from '../../sim/core/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const STARTER_CHOICES: Array<{
  id: WeaponArchetype;
  title: string;
  subtitle: string;
  iconKey: string;
  stats: string[];
  trait: string;
  desc: string;
}> = [
  {
    id: 'sword',
    title: '见习烈焰剑',
    subtitle: '近战大弧斩 · 火焰点燃',
    iconKey: 'icon_wpn_pen',
    stats: ['每刀伤害：20', '攻击速度：1.8 次/秒（附攻速+3%）', '特性：扇形左右交替挥砍'],
    trait: '火焰附加：命中点燃敌人，每秒 5 点伤害，持续 3 秒',
    desc: '左右交替宽弧挥砍伴随剑光拖尾与小前步，清群手感扎实凌厉。',
  },
  {
    id: 'gun',
    title: '见习魔导手铳',
    subtitle: '高频连射 · 无限续枪',
    iconKey: 'icon_wpn_cube',
    stats: ['每发伤害：8', '攻击速度：4.5 发/秒（附攻速+3%）', '特性：单体不穿透 · 无换弹'],
    trait: '高速稳定火力压制：无换弹中断，后坐力与枪口火光反馈干脆',
    desc: '中远距离灵活拉扯点杀墨水喷吐者与 Boss，走位输出行云流水。',
  },
  {
    id: 'staff',
    title: '见习爆裂法杖',
    subtitle: '蓄球轰炸 · 无蓝量限制',
    iconKey: 'icon_wpn_staff',
    stats: ['每发伤害：36', '攻击速度：1.0 次/秒（附攻速+3%）', '特性：命中范围爆炸 · 无耗蓝'],
    trait: '上举法杖凝聚星光球后轰出高爆范围伤害，无耗蓝限制',
    desc: '一发轰杀密集纸页小鬼群的高爆重炮，三把武器基础秒伤均约 36。',
  },
];

export const StarterWeaponModal: React.FC<Props> = ({ bridge }) => {
  const { renderer } = bridge;
  const [selected, setSelected] = useState<WeaponArchetype>('sword');

  return (
    <div className="modal-backdrop">
      <div className="modal-box wide-modal">
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="md" />
            <span>入学授兵仪式 · 开局武器三选一</span>
            <span className="mh-sub">八章八阶 · 三条武器线独立成长</span>
          </div>
        </div>

        <div className="modal-single-scroll">
          <div className="rule-note" style={{ marginBottom: 12 }}>
            选定初始武器后，学院将配发全套一阶双属性防具与饰品（六部位全双属性，初始生命 200，每件 1 宝石孔共 6 孔）。
            另外两把初级武器随时可在大厅【换装商 · 巴伦】处用学分币购买！
          </div>

          <div className="starter-weapon-grid">
            {STARTER_CHOICES.map((choice) => {
              const isSel = selected === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={`starter-weapon-card ${isSel ? 'selected' : ''}`}
                  onClick={() => setSelected(choice.id)}
                >
                  <div className="swc-wpn-head">
                    <div className="rc-icon-well">
                      <img src={renderer.assets.getIconUrl(choice.iconKey)} alt={choice.title} className="item-px-icon lg" />
                    </div>
                    <div>
                      <div className="swc-wpn-name">{choice.title}</div>
                      <div className="swc-wpn-sub">{choice.subtitle}</div>
                    </div>
                  </div>
                  <div className="swc-wpn-stats">
                    {choice.stats.map((s) => (
                      <span key={s} className="num-font">
                        {s}
                      </span>
                    ))}
                  </div>
                  <div className="swc-wpn-trait">{choice.trait}</div>
                  <p className="swc-wpn-desc">{choice.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="btn-row center-btns" style={{ marginTop: 16 }}>
            <button
              className="act-btn primary big-forge sheen-btn"
              onClick={() => bridge.chooseStarterWeapon(selected)}
            >
              <span className="btn-sheen" />
              <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
              <span>
                确认领取【{STARTER_CHOICES.find((c) => c.id === selected)?.title}】并踏入学院广场
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
