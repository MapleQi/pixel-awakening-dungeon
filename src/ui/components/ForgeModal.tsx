import React, { useState } from 'react';
import {
  formatGemAllBonuses,
  formatGemBonusText,
  GEM_COLOR_LIST,
  GEM_SPECS,
  MAX_ENHANCE_LEVEL,
} from '../../content/crafting/crafting';
import { getChapterDefForAct } from '../../content/registry/actRegistry';
import { getItemTemplate, getTierLabel, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getEnhanceCostInfo } from '../../sim/rpg/blacksmith';
import { formatItemSummaryStats } from '../../sim/rpg/buildCalculator';
import { GemColor, ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

type ForgeTab = 'enhance' | 'socket';

/**
 * Hawk's Alchemy Forge (霍克):
 * - Deterministic Enhancement (+1..+20, +5%/lvl scaling BOTH dual stats, +10->11 & +15->16 tier-specific breakthroughs)
 * - Dual-Stat Gem Socketing (3 colors: red/blue/green, 1 socket per piece = 6 total, freely swappable, inherited on advancement)
 * - 3-to-1 Gem Synthesis (Lv.1 -> Lv.5)
 */
export const ForgeModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const [tab, setTab] = useState<ForgeTab>('enhance');

  const allGear: Array<{ item: ItemInstance; equipped: boolean }> = [
    ...Object.values(p.equipped)
      .filter((x): x is ItemInstance => Boolean(x))
      .map((item) => ({ item, equipped: true })),
    ...p.inventory.map((item) => ({ item, equipped: false })),
  ];

  const [targetUid, setTargetUid] = useState<string>(allGear[0]?.item.uid ?? '');
  const [forgePulseKey, setForgePulseKey] = useState<number>(0);

  const selectedGear = allGear.find((g) => g.item.uid === targetUid)?.item ?? allGear[0]?.item ?? null;
  const tier = selectedGear?.tier ?? 1;
  const totalEquippedSocketed = Object.values(p.equipped).filter((it) => Boolean(it?.sockets[0])).length;

  const gemStacks: Array<{ color: GemColor; tier: number; count: number; firstUid: string }> = [];
  for (let tier = 5; tier >= 1; tier--) {
    for (const color of GEM_COLOR_LIST) {
      const matching = p.gems.filter((g) => g.kind === 'gem' && g.gemColor === color && g.tier === tier);
      if (matching.length > 0) {
        gemStacks.push({ color, tier, count: matching.length, firstUid: matching[0].uid });
      }
    }
  }
  const mergeableStacks = gemStacks.filter((b) => b.count >= 3 && b.tier < 5);

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_anvil" size="md" />
            <span>炼金工坊 · 主管霍克</span>
            <span className="mh-sub">
              <span className="mh-chip">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                <b className="num-font">{p.credits}</b>
                <span>币</span>
              </span>
              {tier === 3 ? <span className="mh-chip">三阶 +0 · 本期上限</span> : <>
              <span className="mh-chip">
                <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                <span>强化材料</span>
                <b className="num-font">×{p.materials[tier === 2 ? 'mat_alchemy' : 'mat_enhance'] ?? 0}</b>
              </span>
              <span className="mh-chip">
                <span>{tier} 阶碎片</span>
                <span>
                  武<b className="num-font">{p.materials['shard_weapon_t' + tier] ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  防<b className="num-font">{p.materials['shard_armor_t' + tier] ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  饰<b className="num-font">{p.materials['shard_accessory_t' + tier] ?? 0}</b>
                </span>
              </span>
              </>}
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'enhance' ? 'on' : ''}`} onClick={() => setTab('enhance')}>
              装备强化 (+{MAX_ENHANCE_LEVEL})
            </button>
            <button className={`tab-pill ${tab === 'socket' ? 'on' : ''}`} onClick={() => setTab('socket')}>
              宝石镶嵌 ({p.gems.length})
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        {/* TAB 1: DETERMINISTIC +1..+20 ENHANCEMENT & SHARD BREAKTHROUGH */}
        {tab === 'enhance' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">选择强化装备（100% 成功 · 双属性同步成长 · +10/+15 碎片突破）</div>
              <div className="gear-list">
                {allGear.map(({ item, equipped }) => {
                  const tpl = getItemTemplate(item.templateId);
                  const rMeta = RARITY_META[item.rarity];
                  const isSel = selectedGear?.uid === item.uid;
                  return (
                    <button
                      key={item.uid}
                      className={`gear-row-btn r-card-${item.rarity} ${isSel ? 'selected' : ''}`}
                      onClick={() => setTargetUid(item.uid)}
                    >
                      <div className={`rc-icon-well r-border-${item.rarity}`}>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon sm" />
                      </div>
                      <div className="gr-info">
                        <span style={{ color: isSel ? rMeta.color : rMeta.inkColor }}>
                          <span className={`rarity-badge r-badge-${item.rarity}`}>{getTierLabel(item.tier)}</span>{' '}
                          {equipped ? '[穿戴中] ' : '[备用线] '}
                          {item.name}
                        </span>
                        <small>{SLOT_LABELS[item.slot]}</small>
                      </div>
                      <span className="gr-enh num-font">
                        +{item.enhanceLevel}/{MAX_ENHANCE_LEVEL}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-pane right-pane">
              {selectedGear ? (
                (() => {
                  const tpl = getItemTemplate(selectedGear.templateId);
                  const rMeta = RARITY_META[selectedGear.rarity];
                  const cost = getEnhanceCostInfo(p, selectedGear);
                  const statsNow = formatItemSummaryStats(selectedGear);
                  const isMax = selectedGear.enhanceLevel >= MAX_ENHANCE_LEVEL;
                  const haveShard = cost.shardId ? (p.materials[cost.shardId] ?? 0) : 0;

                  return (
                    <div className="forge-stage">
                      <div className="fs-header">
                        <div
                          key={forgePulseKey}
                          className={`forge-icon-aura rarity-${selectedGear.rarity} ${forgePulseKey > 0 ? 'forge-flash' : ''}`}
                        >
                          <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon xl" />
                        </div>
                        <div>
                          <div className="fs-name" style={{ color: rMeta.inkColor }}>
                            {selectedGear.name} <b className="num-font">+{selectedGear.enhanceLevel}</b>
                            {tpl.tier === 3 ? '（本期上限）' : !isMax ? ` → +${cost.nextLevel}` : '（已满级）'}
                          </div>
                          <div className="fs-sub">
                            {tpl.tier === 3 ? '可继承并更换宝石' : '双属性每级 +5% · 前十级 ' + (10*tier) + ' 币和 1 材料，后十级 ' + (25*tier) + ' 币和 2 材料'}
                          </div>
                        </div>
                      </div>

                      <div className="idc-stats">
                        {statsNow.map((s, i) => (
                          <span key={i} className={s.isBase ? 'base-st' : 'affix-st'}>
                            {s.label} {s.valueText}
                          </span>
                        ))}
                      </div>

                      {tpl.tier === 3 ? <div className="fs-sub">{cost.reason}，仍可免费拆换宝石。</div> : !isMax ? (
                        <>
                          {cost.isBreakthrough && (
                            <div className="breakthrough-alert">
                              <PxIcon bridge={bridge} name="icon_ui_warn" size="sm" />
                              <div>
                                <b>突破节点（+{selectedGear.enhanceLevel} → +{cost.nextLevel}）</b>
                                <div>
                                  需额外消耗 <b>{cost.shardCost}</b> 个【{cost.shardName}】（{getChapterDefForAct(p.act, tier).name}第 4 层 · {getChapterDefForAct(p.act, tier).miniBossName}掉落）
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="cost-strip">
                            <span className={`inline-pair ${p.credits >= cost.creditsCost ? 'ok-c' : 'bad-c'}`}>
                              <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                              学分币：{p.credits} / {cost.creditsCost}
                            </span>
                            <span
                              className={`inline-pair ${(p.materials[cost.materialId] ?? 0) >= cost.materialCost ? 'ok-c' : 'bad-c'}`}
                            >
                              <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                              {tier === 2 ? '炼金' : '星辉'}强化材料：{p.materials[cost.materialId] ?? 0} / {cost.materialCost}
                            </span>
                            {cost.shardId && (
                              <span className={`inline-pair ${haveShard >= cost.shardCost ? 'ok-c' : 'bad-c'}`}>
                                <PxIcon bridge={bridge} name="icon_core_ch1" size="xs" />
                                {cost.shardName}：{haveShard} / {cost.shardCost}
                              </span>
                            )}
                          </div>

                          <button
                            className="act-btn primary big-forge sheen-btn"
                            disabled={!cost.canEnhance}
                            onClick={() => {
                              setForgePulseKey((k) => k + 1);
                              bridge.enhanceItem(selectedGear.uid);
                            }}
                          >
                            <span className="btn-sheen" />
                            <PxIcon bridge={bridge} name="icon_ui_anvil" size="sm" />
                            <span>
                              {cost.canEnhance
                                ? cost.isBreakthrough
                                  ? `消耗碎片突破至 +${cost.nextLevel}（100% 成功）`
                                  : `强化至 +${cost.nextLevel}（100% 成功）`
                                : cost.reason}
                            </span>
                          </button>
                        </>
                      ) : (
                        <div className="breakthrough-alert ready">
                          <PxIcon bridge={bridge} name="icon_ui_crown" size="sm" />
                          <div>
                            <b>已达本阶强化上限 +{MAX_ENHANCE_LEVEL}！</b>
                            <div>前往【装备商 · 巴伦】消耗 {tier === 1 ? 5 : 6} 张对应图纸和 {200*tier} 学分币进阶（保留镶嵌宝石）。</div>
                          </div>
                          <button className="mini-btn accent" onClick={() => bridge.openModal('gear_shop')}>
                            前往进阶
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="empty-hint">暂无可强化装备</div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DUAL-STAT GEM SOCKETING (1 SOCKET/GEAR = 6 TOTAL) & 3-TO-1 SYNTHESIS */}
        {tab === 'socket' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label row-between">
                <span>选择装备（每件 1 孔 · 随时拆换 · 进阶继承）</span>
                <span className="num-font">已镶 {totalEquippedSocketed}/6 孔</span>
              </div>
              <div className="gear-list">
                {allGear.map(({ item, equipped }) => {
                  const tpl = getItemTemplate(item.templateId);
                  const rMeta = RARITY_META[item.rarity];
                  const isSel = selectedGear?.uid === item.uid;
                  const sockGem = item.sockets[0] ?? null;
                  const sockSpec = sockGem ? GEM_SPECS[sockGem.gemColor] : null;
                  return (
                    <button
                      key={item.uid}
                      className={`gear-row-btn r-card-${item.rarity} ${isSel ? 'selected' : ''}`}
                      onClick={() => setTargetUid(item.uid)}
                    >
                      <div className={`rc-icon-well r-border-${item.rarity}`}>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon sm" />
                      </div>
                      <div className="gr-info">
                        <span style={{ color: isSel ? rMeta.color : rMeta.inkColor }}>
                          <span className={`rarity-badge r-badge-${item.rarity}`}>{getTierLabel(item.tier)}</span>{' '}
                          {equipped ? '[穿] ' : '[备] '}
                          {item.name}
                        </span>
                        <small className="gr-sock-row">
                          <span className="sock-dots" aria-hidden="true">
                            <span
                              className={`sdot ${sockSpec ? 'filled' : ''}`}
                              style={sockSpec ? { background: sockSpec.hex, borderColor: '#fff6dc' } : undefined}
                            />
                          </span>
                          <span>{sockGem && sockSpec ? `Lv.${sockGem.tier} ${sockSpec.name}` : '空孔位 (0/1)'}</span>
                        </small>
                      </div>
                      <span className="gr-enh num-font">+{item.enhanceLevel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-pane right-pane">
              {selectedGear && (() => {
                const g = selectedGear.sockets[0] ?? null;
                const spec = g ? GEM_SPECS[g.gemColor] : null;
                return (
                  <>
                    <div className="socket-bench-head">
                      <div className="sec-label">【{selectedGear.name}】专属宝石孔位</div>
                      <span className="socket-bonus-pill">
                        {g && spec ? formatGemAllBonuses(g.gemColor, g.tier) : '尚未镶嵌宝石'}
                      </span>
                    </div>

                    <div className="socket-slots-row single-socket">
                      <div className="socket-box selected">
                        <div className="sb-head">
                          <span className="sb-title">宝石孔位（每件装备 1 孔 · 全身共 6 孔）</span>
                          <span className="sb-badge active">{g ? '已镶嵌' : '待镶嵌'}</span>
                        </div>
                        {g && spec ? (
                          <div className="sb-single-body">
                            <div className="sb-content">
                              <div className="gem-icon-well" style={{ borderColor: spec.hex }}>
                                <img
                                  src={renderer.assets.getIconUrl(spec.iconKey)}
                                  alt={spec.name}
                                  className="item-px-icon sm"
                                />
                              </div>
                              <div className="sb-info">
                                <div className="sb-gem-name" style={{ color: spec.hex }}>
                                  Lv.{g.tier} {spec.name}
                                </div>
                                <div className="gc-stat-row">
                                  {spec.bonuses.map((bn) => (
                                    <span key={bn.stat} className="gem-stat-pill">
                                      {formatGemBonusText(bn, g.tier)}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <button
                              className="mini-btn"
                              onClick={() => bridge.unsocketGem(selectedGear.uid, 0)}
                            >
                              无损拆下
                            </button>
                          </div>
                        ) : (
                          <div className="sb-content">
                            <div className="gem-icon-well empty">+</div>
                            <div className="sb-info">
                              <div className="sb-gem-name" style={{ color: 'var(--parch-light)' }}>
                                空宝石孔位
                              </div>
                              <div className="sb-empty">
                                点击下方宝石库卡片即可免费镶入（随时无损拆换，装备进阶自动继承）
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sec-label" style={{ marginTop: 10 }}>
                      宝石库（共 {p.gems.length} 颗 · 两章怪物概率掉落 · Boss 高概率掉落）
                    </div>
                    {gemStacks.length === 0 ? (
                      <div className="gem-empty-card">
                        <span>
                          当前宝石库为空。三色双属性宝石（红=攻+暴伤 / 蓝=血+防 / 绿=暴击+移速）仅在副本击杀小怪与
                          Boss 掉落！
                        </span>
                      </div>
                    ) : (
                      <div className="gem-grid">
                        {gemStacks.map((st) => {
                          const gSpec = GEM_SPECS[st.color];
                          const willReplace = Boolean(g);
                          return (
                            <button
                              key={`${st.color}_${st.tier}`}
                              className="gem-card"
                              style={{ borderLeftColor: gSpec.hex }}
                              onClick={() => bridge.socketGem(selectedGear.uid, 0, st.firstUid)}
                            >
                              <div className="gem-icon-well" style={{ borderColor: gSpec.hex }}>
                                <img
                                  src={renderer.assets.getIconUrl(gSpec.iconKey)}
                                  alt={gSpec.name}
                                  className="item-px-icon sm"
                                />
                              </div>
                              <div className="gc-body">
                                <div className="gc-head">
                                  <span className="gc-title" style={{ color: gSpec.hex }}>
                                    Lv.{st.tier} {gSpec.name}
                                  </span>
                                  <span className="gc-qty">×{st.count}</span>
                                </div>
                                <div className="gc-stat-row">
                                  {gSpec.bonuses.map((bn) => (
                                    <span key={bn.stat} className="gem-stat-pill">
                                      {formatGemBonusText(bn, st.tier)}
                                    </span>
                                  ))}
                                  <span className="gc-role">{gSpec.roleTag}</span>
                                </div>
                                <div className="gc-cta">
                                  {willReplace ? '点击替换当前宝石 · 原宝石退回' : '点击免费镶入此装备'}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {mergeableStacks.length > 0 && (
                      <>
                        <div className="sec-label" style={{ marginTop: 10 }}>
                          宝石三合一合成（3 颗同色同级合成高一级，最高 Lv.5）
                        </div>
                        <div className="merge-list">
                          {mergeableStacks.map((b) => {
                            const gSpec = GEM_SPECS[b.color];
                            return (
                              <div key={`${b.color}_${b.tier}`} className="merge-row">
                                <div className="merge-info">
                                  <img src={renderer.assets.getIconUrl(gSpec.iconKey)} alt="" className="mini-px" />
                                  <div>
                                    <div style={{ color: gSpec.hex }}>
                                      3× Lv.{b.tier} {gSpec.name} → Lv.{b.tier + 1}
                                    </div>
                                    <small>
                                      {formatGemAllBonuses(b.color, b.tier)} → {formatGemAllBonuses(b.color, b.tier + 1)}
                                    </small>
                                  </div>
                                </div>
                                <button
                                  className="mini-btn accent"
                                  onClick={() => bridge.mergeGems(b.color, b.tier)}
                                >
                                  三合一
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
