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
    subtitle: '近战扇形 · 火焰点燃',
    iconKey: 'icon_wpn_pen',
    stats: ['每刀伤害：30', '攻击速度：1.2 次/秒', '攻击范围：扇形近战'],
    trait: '火焰附加：命中点燃敌人，每秒 5 点伤害，持续 3 秒',
    desc: '近身劈砍成群纸页小鬼手感扎实，火焰持续灼烧大幅提高清场效率。',
  },
  {
    id: 'gun',
    title: '见习魔导手铳',
    subtitle: '高频连射 · 弹匣换弹',
    iconKey: 'icon_wpn_cube',
    stats: ['每发伤害：12', '攻击速度：3.0 发/秒', '特性：单体不穿透'],
    trait: '弹匣 12 发 · 换弹 1.2 秒（换弹可移动走位、不可射击，按 R 手动换弹）',
    desc: '中远距离灵活拉扯点杀墨水喷吐者与 Boss，走位空间充裕。',
  },
  {
    id: 'staff',
    title: '见习爆裂法杖',
    subtitle: '范围爆炸 · 蓝量管理',
    iconKey: 'icon_wpn_staff',
    stats: ['每发伤害：55', '攻击速度：0.65 次/秒', '特性：命中范围爆炸'],
    trait: '每发耗蓝 20 · 蓝量上限 100 · 每秒自动回复 10 点蓝量',
    desc: '一发轰杀密集怪群的高爆利器，注意控蓝节奏与书架走位。',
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
            <span className="mh-sub">三条武器线各自独立强化进阶</span>
          </div>
        </div>

        <div className="modal-single-scroll">
          <div className="rule-note" style={{ marginBottom: 12 }}>
            选定初始武器后，学院将同时配发全套一阶防具与饰品（头盔 / 胸甲 / 护腿 / 靴子 / 饰品，初始生命 200）。
            另外两把初级武器随时可在大厅【换装商 · 巴伦】处用学分币购买，三系武器独立成长！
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
