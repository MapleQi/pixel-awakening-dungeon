import React from 'react';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

/**
 * Handcrafted Parchment & Brass Crest "Between-Layers Gambler's Choice" Modal (Option D).
 * After clearing Layers 1..4 of the Astral Trial Spire, the player chooses:
 *   - Push Deeper into 1 of 2-3 high-contrast Spire Event + Run Blessing contracts (higher Loot Mult!), OR
 *   - Cash Out & Safe-Extract 100% of current pouch loot back to Starlight Academy!
 */
export const SpireChoiceModal: React.FC<Props> = ({ bridge }) => {
  const { sim } = bridge;
  const spire = sim.spire;
  const loot = sim.runLoot;
  if (!spire || sim.state !== 'spire_choice' || !loot) return null;

  const isPreBoss = spire.currentLayer + 1 >= spire.maxLayers;
  const hpPct = Math.round((sim.player.hp / Math.max(1, sim.build.stats.maxHp)) * 100);
  const matTotal = Object.values(loot.materialsCollected).reduce((a, b) => a + b, 0);

  return (
    <div className="modal-backdrop">
      <div className="modal-box spire-choice-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name={isPreBoss ? 'icon_ui_crown' : 'icon_ui_portal'} size="md" />
            <span>
              第 {spire.currentLayer} 层试炼肃清 ·{' '}
              {isPreBoss ? '终极抉择：迎战守关首领或见好就收' : `抉择第 ${spire.currentLayer + 1} 层试炼契约`}
            </span>
          </div>
          <div className="spire-head-right">
            <div className="spire-mult-stamp">
              <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
              <span>当前倍率</span>
              <b className="num-font">×{spire.lootMult.toFixed(2)}</b>
            </div>
            <button className="close-btn" onClick={() => bridge.closeSpireChoice()} aria-label="暂时返回场地">
              ✕
            </button>
          </div>
        </div>

        <div className="spire-choice-body">
          {/* Status & Pouch Ribbon */}
          <div className="spire-pouch-ribbon">
            <div className="spr-item">
              <PxIcon bridge={bridge} name="icon_potion" size="xs" />
              <span>
                状态：<b className="num-font">{hpPct}% HP</b> · 活力剂{' '}
                <b className="num-font">×{sim.profile.potions}</b>
              </span>
            </div>
            <div className="spr-item">
              <PxIcon bridge={bridge} name="icon_credits" size="xs" />
              <span>
                袋内已囤：<b className="num-font">+{loot.creditsCollected}</b> 学分币 ·{' '}
                <b className="num-font">{loot.gemsCollected.length}</b> 宝石/符文 ·{' '}
                <b className="num-font">{matTotal}</b> 材料
              </span>
            </div>
            {spire.activeBlessings.length > 0 && (
              <div className="spr-item">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                <span>已持祝福：{spire.activeBlessings.map((b) => b.name).join(' / ')}</span>
              </div>
            )}
          </div>

          {/* 2 or 3 Risk-Reward Choice Plaques */}
          <div className={`spire-cards-grid cols-${spire.pendingChoices.length}`}>
            {spire.pendingChoices.map((card) => {
              const riskCls = card.bossOverdrive ? 'risk-high' : `risk-${card.event.riskLevel}`;
              const nextMult = (spire.lootMult + card.riskBonus).toFixed(2);
              return (
                <div key={card.id} className={`spire-card ${riskCls}`}>
                  <div className="sc-top-row">
                    <span className={`sc-risk-seal ${riskCls}`}>
                      {card.bossOverdrive ? '高危狂暴 · 额外掉装' : card.event.tag}
                    </span>
                    <span className="sc-mult-gain num-font">
                      +{card.riskBonus.toFixed(2)}× → ×{nextMult}
                    </span>
                  </div>

                  <div className="sc-head">
                    <div className="rc-icon-well">
                      <PxIcon bridge={bridge} name={card.event.iconKey} size="md" />
                    </div>
                    <div>
                      <div className="sc-title">{card.titleOverride ?? card.event.name}</div>
                      <div className="sc-layer-sub">
                        第 {card.nextLayer} / {spire.maxLayers} 层试炼
                      </div>
                    </div>
                  </div>

                  <p className="sc-desc">{card.descOverride ?? card.event.desc}</p>

                  {card.mod && (
                    <div className="sc-mod-pill">
                      <PxIcon bridge={bridge} name="icon_ui_warn" size="xs" />
                      <span>
                        <b>随机词缀【{card.mod.name}】</b>：{card.mod.shortDesc}
                      </span>
                    </div>
                  )}

                  {/* Bundled Temporary Run Blessing */}
                  <div className="sc-blessing-well">
                    <div className="sc-bl-head">
                      <PxIcon bridge={bridge} name={card.blessing.iconKey} size="sm" />
                      <span>附赠星辉祝福 · {card.blessing.name}</span>
                    </div>
                    <div className="sc-bl-desc">{card.blessing.shortDesc}</div>
                  </div>

                  <button
                    className={`act-btn sc-pick-btn ${card.event.riskLevel === 'high' || card.event.riskLevel === 'boss' ? 'primary' : ''}`}
                    onClick={() => bridge.chooseSpireLayer(card.id)}
                  >
                    <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
                    <span>
                      {isPreBoss ? '签下契约 · 迎战首领' : `深潜第 ${card.nextLayer} 层`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Gambler's Cash-Out Footer */}
          <div className="spire-extract-footer">
            <div className="sef-copy">
              <b>见好就收？</b>
              <span>
                现在撤离可 <b>100%</b> 带回袋内全部学分、材料与符文回主城买神装；若深潜翻车，经验与宝石保留，但会遗落本趟 30% 未结算学分与普通材料。
              </span>
            </div>
            <button className="act-btn extract-cta" onClick={() => bridge.safeExtract()}>
              <PxIcon bridge={bridge} name="icon_ui_door" size="sm" />
              <span>见好就收 · 安全撤离</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
