import React, { useState } from 'react';
import { GEM_SPECS, MAX_ENHANCE_LEVEL } from '../../content/crafting/crafting';
import { getItemTemplate, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getEnhanceCostInfo } from '../../sim/rpg/blacksmith';
import { formatItemSummaryStats } from '../../sim/rpg/buildCalculator';
import { GemColor, ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

type ForgeTab = 'enhance' | 'socket';

const GEM_COLOR_ORDER: GemColor[] = ['red', 'yellow', 'green', 'purple'];
const GEM_ROLE_LABELS: Record<GemColor, string> = {
  red: '输出',
  yellow: '攻速',
  green: '生存',
  purple: '防御',
};

function formatGemValue(color: GemColor, tier: number): string {
  const spec = GEM_SPECS[color];
  const val = spec.tierValues[Math.max(0, Math.min(4, tier - 1))];
  return spec.kind === 'pct' ? `+${Math.round(val * 100)}%` : `+${Math.round(val)}`;
}

/**
 * Hawk's Alchemy Forge (霍克):
 * Strictly Enhancement (+1..+20 with +10->+11 & +15->+16 5-shard breakthroughs, 100% success)
 * and Gem Socketing / Synthesis (gems freely swappable, inherited on advancement).
 * Crafting & Random Affix Reforging removed per Chapter 1 Benchmark directive.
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
  const [selectedSocketIdx, setSelectedSocketIdx] = useState<number>(0);
  const [forgePulseKey, setForgePulseKey] = useState<number>(0);

  const selectedGear = allGear.find((g) => g.item.uid === targetUid)?.item ?? allGear[0]?.item ?? null;
  const safeSocketIdx = selectedGear ? Math.min(selectedSocketIdx, Math.max(0, selectedGear.socketCount - 1)) : 0;

  const gemStacks: Array<{ color: GemColor; tier: number; count: number; firstUid: string }> = [];
  for (let tier = 5; tier >= 1; tier--) {
    for (const color of GEM_COLOR_ORDER) {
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
              <span className="mh-chip">
                <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                <span>强化材料</span>
                <b className="num-font">×{p.materials.mat_enhance ?? 0}</b>
              </span>
              <span className="mh-chip">
                <span>碎片</span>
                <span>
                  武<b className="num-font">{p.materials.shard_weapon_t1 ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  防<b className="num-font">{p.materials.shard_armor_t1 ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  饰<b className="num-font">{p.materials.shard_accessory_t1 ?? 0}</b>
                </span>
              </span>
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
              <div className="sec-label">选择强化装备（100% 成功 · +10/+15 需对应碎片突破）</div>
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
                          <span className={`rarity-badge r-badge-${item.rarity}`}>{rMeta.name}</span>{' '}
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
                            {!isMax ? ` → +${cost.nextLevel}` : '（已满级）'}
                          </div>
                          <div className="fs-sub">
                            每级稳定提升 +5% 基础数值；+1~+10 耗 10 币+1 材料，+11~+20 耗 25 币+2 材料。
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

                      {!isMax ? (
                        <>
                          {cost.isBreakthrough && (
                            <div className="breakthrough-alert">
                              <PxIcon bridge={bridge} name="icon_ui_warn" size="sm" />
                              <div>
                                <b>突破节点（+{selectedGear.enhanceLevel} → +{cost.nextLevel}）</b>
                                <div>
                                  需额外消耗 <b>{cost.shardCost}</b> 个【{cost.shardName}】（第 4 层小 Boss 目录管理员掉落）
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
                              className={`inline-pair ${(p.materials.mat_enhance ?? 0) >= cost.materialCost ? 'ok-c' : 'bad-c'}`}
                            >
                              <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                              强化材料：{p.materials.mat_enhance ?? 0} / {cost.materialCost}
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
                            <b>已达一阶强化上限 +{MAX_ENHANCE_LEVEL}！</b>
                            <div>前往【换装商 · 巴伦】消耗 5 张对应进阶图纸 + 200 学分币即可进阶至二阶（保留镶嵌宝石）。</div>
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

        {/* TAB 2: GEM SOCKETING & 3-TO-1 SYNTHESIS */}
        {tab === 'socket' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">选择装备与宝石孔位（随时免费拆换 · 进阶自动继承）</div>
              <div className="gear-list">
                {allGear.map(({ item, equipped }) => {
                  const tpl = getItemTemplate(item.templateId);
                  const rMeta = RARITY_META[item.rarity];
                  const isSel = selectedGear?.uid === item.uid;
                  const filledCount = item.sockets.filter(Boolean).length;
                  return (
                    <button
                      key={item.uid}
                      className={`gear-row-btn r-card-${item.rarity} ${isSel ? 'selected' : ''}`}
                      onClick={() => {
                        setTargetUid(item.uid);
                        setSelectedSocketIdx(0);
                      }}
                    >
                      <div className={`rc-icon-well r-border-${item.rarity}`}>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon sm" />
                      </div>
                      <div className="gr-info">
                        <span style={{ color: isSel ? rMeta.color : rMeta.inkColor }}>
                          <span className={`rarity-badge r-badge-${item.rarity}`}>{rMeta.name}</span>{' '}
                          {equipped ? '[穿] ' : '[备] '}
                          {item.name}
                        </span>
                        <small className="gr-sock-row">
                          <span className="sock-dots" aria-hidden="true">
                            {Array.from({ length: item.socketCount }, (_, sIdx) => {
                              const sg = item.sockets[sIdx];
                              const sSpec = sg ? GEM_SPECS[sg.gemColor] : null;
                              return (
                                <span
                                  key={sIdx}
                                  className={`sdot ${sSpec ? 'filled' : ''}`}
                                  style={
                                    sSpec
                                      ? { background: sSpec.hex, borderColor: '#fff6dc' }
                                      : undefined
                                  }
                                />
                              );
                            })}
                          </span>
                          <span>
                            已镶 {filledCount}/{item.socketCount} 孔
                          </span>
                        </small>
                      </div>
                      <span className="gr-enh num-font">+{item.enhanceLevel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-pane right-pane">
              {selectedGear && (
                <>
                  <div className="socket-bench-head">
                    <div className="sec-label">【{selectedGear.name}】宝石孔位</div>
                    <span className="socket-bonus-pill">
                      {selectedGear.sockets.some(Boolean)
                        ? selectedGear.sockets
                            .filter((x): x is NonNullable<typeof x> => Boolean(x))
                            .map((g) => `${GEM_SPECS[g.gemColor].statLabel} ${formatGemValue(g.gemColor, g.tier)}`)
                            .join(' · ')
                        : '尚未镶嵌宝石'}
                    </span>
                  </div>

                  <div className="socket-slots-row">
                    {Array.from({ length: selectedGear.socketCount }, (_, idx) => {
                      const g = selectedGear.sockets[idx];
                      const spec = g ? GEM_SPECS[g.gemColor] : null;
                      const isSelSlot = safeSocketIdx === idx;
                      return (
                        <div
                          key={idx}
                          className={`socket-box ${isSelSlot ? 'selected' : ''}`}
                          onClick={() => setSelectedSocketIdx(idx)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedSocketIdx(idx);
                            }
                          }}
                        >
                          <div className="sb-head">
                            <span className="sb-title">孔位 #{idx + 1}</span>
                            <span className={`sb-badge ${isSelSlot ? 'active' : ''}`}>
                              {isSelSlot ? '当前目标' : g ? '已镶嵌' : '待镶嵌'}
                            </span>
                          </div>
                          {g && spec ? (
                            <>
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
                                  <span className="gem-stat-pill">
                                    {spec.statLabel} <b className="num-font">{formatGemValue(g.gemColor, g.tier)}</b>
                                  </span>
                                </div>
                              </div>
                              <div className="sb-actions">
                                <button
                                  className="mini-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    bridge.unsocketGem(selectedGear.uid, idx);
                                  }}
                                >
                                  无损拆下
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="sb-content">
                              <div className="gem-icon-well empty">+</div>
                              <div className="sb-info">
                                <div className="sb-gem-name" style={{ color: 'var(--parch-light)' }}>
                                  空宝石孔位
                                </div>
                                <div className="sb-empty">点击下方宝石库卡片即可直接镶入此孔</div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {selectedGear.socketCount < 2 && (
                      <div className="socket-box locked" aria-disabled="true">
                        <div className="sb-head">
                          <span className="sb-title">孔位 #2</span>
                          <span className="sb-badge locked">
                            <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />
                            <span>二阶解锁</span>
                          </span>
                        </div>
                        <div className="sb-content">
                          <div className="gem-icon-well empty">
                            <PxIcon bridge={bridge} name="icon_ui_lock" size="sm" />
                          </div>
                          <div className="sb-info">
                            <div className="sb-empty">强化至 +20 后找【巴伦】进阶二阶自动开启第 2 孔并继承宝石</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sec-label" style={{ marginTop: 10 }}>
                    宝石库（共 {p.gems.length} 颗 · 可在补给店主莉娜处购买 1 级基础宝石）
                  </div>
                  {gemStacks.length === 0 ? (
                    <div className="gem-empty-card">
                      <span>当前宝石库为空，可前往【补给店主 · 莉娜】购买赤炎/翠玉/流光/星渊宝石。</span>
                      <button className="mini-btn accent" onClick={() => bridge.openModal('shop')}>
                        前往购买
                      </button>
                    </div>
                  ) : (
                    <div className="gem-grid">
                      {gemStacks.map((st) => {
                        const spec = GEM_SPECS[st.color];
                        const valStr = formatGemValue(st.color, st.tier);
                        const willReplace = Boolean(selectedGear.sockets[safeSocketIdx]);
                        return (
                          <button
                            key={`${st.color}_${st.tier}`}
                            className="gem-card"
                            style={{ borderLeftColor: spec.hex }}
                            onClick={() => bridge.socketGem(selectedGear.uid, safeSocketIdx, st.firstUid)}
                          >
                            <div className="gem-icon-well" style={{ borderColor: spec.hex }}>
                              <img
                                src={renderer.assets.getIconUrl(spec.iconKey)}
                                alt={spec.name}
                                className="item-px-icon sm"
                              />
                            </div>
                            <div className="gc-body">
                              <div className="gc-head">
                                <span className="gc-title" style={{ color: spec.hex }}>
                                  Lv.{st.tier} {spec.name}
                                </span>
                                <span className="gc-qty">×{st.count}</span>
                              </div>
                              <div className="gc-stat-row">
                                <span className="gem-stat-pill">
                                  {spec.statLabel} <b className="num-font">{valStr}</b>
                                </span>
                                <span className="gc-role">{GEM_ROLE_LABELS[st.color]}</span>
                              </div>
                              <div className="gc-cta">
                                {willReplace
                                  ? `点击替换 孔位 #${safeSocketIdx + 1} · 原宝石退回`
                                  : `点击镶入 孔位 #${safeSocketIdx + 1}`}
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
                        宝石三合一进阶（3 颗同色同级合成更高一阶）
                      </div>
                      <div className="merge-list">
                        {mergeableStacks.map((b) => {
                          const spec = GEM_SPECS[b.color];
                          const mergeCost = b.tier * 60;
                          const canAfford = p.credits >= mergeCost;
                          return (
                            <div key={`${b.color}_${b.tier}`} className="merge-row">
                              <div className="merge-info">
                                <img
                                  src={renderer.assets.getIconUrl(spec.iconKey)}
                                  alt=""
                                  className="mini-px"
                                />
                                <div>
                                  <div style={{ color: spec.hex }}>
                                    3× Lv.{b.tier} {spec.name} → Lv.{b.tier + 1}
                                  </div>
                                  <small>
                                    属性提升：{spec.statLabel} {formatGemValue(b.color, b.tier)} →{' '}
                                    {formatGemValue(b.color, b.tier + 1)}
                                  </small>
                                </div>
                              </div>
                              <button
                                className="mini-btn accent"
                                disabled={!canAfford}
                                onClick={() => bridge.mergeGems(b.color, b.tier)}
                              >
                                合成（{mergeCost}币）
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
