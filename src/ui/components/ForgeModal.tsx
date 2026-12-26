import React, { useState } from 'react';
import { getAllMaterials } from '../../content/registry/actRegistry';
import { CRAFT_RECIPES, ENHANCE_TABLE, GEM_SPECS } from '../../content/crafting/crafting';
import { getItemTemplate, MECHANIC_RUNES, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { canCraftRecipe, getHighestClearedChapter, getReforgeCost } from '../../sim/rpg/blacksmith';
import { formatItemSummaryStats, MAX_ACTIVE_MECHANICS } from '../../sim/rpg/buildCalculator';
import { formatStatValue } from '../../sim/rpg/itemFactory';
import { GemColor, ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

type ForgeTab = 'craft' | 'enhance' | 'reforge' | 'socket';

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
  const [lockedAffixIdx, setLockedAffixIdx] = useState<number | null>(null);
  const [forgePulseKey, setForgePulseKey] = useState<number>(0);

  const selectedGear = allGear.find((g) => g.item.uid === targetUid)?.item ?? allGear[0]?.item ?? null;
  const maxCleared = getHighestClearedChapter(p);
  const allMaterials = getAllMaterials();

  const gemBuckets: Array<{ color: GemColor; tier: number; count: number }> = [];
  for (const color of ['red', 'yellow', 'green', 'purple'] as GemColor[]) {
    for (let tier = 1; tier <= 4; tier++) {
      const count = p.gems.filter((g) => g.kind === 'gem' && g.gemColor === color && g.tier === tier).length;
      if (count > 0) gemBuckets.push({ color, tier, count });
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_anvil" size="md" />
            <span>炼金工坊 · 主管霍克</span>
            <span className="mh-sub">
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                <b className="num-font">{p.credits}</b> 学分币
              </span>
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                强化石 <b className="num-font">×{p.materials.enhance_stone ?? 0}</b>
              </span>
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'enhance' ? 'on' : ''}`} onClick={() => setTab('enhance')}>
              稳健强化(+15)
            </button>
            <button className={`tab-pill ${tab === 'craft' ? 'on' : ''}`} onClick={() => setTab('craft')}>
              图纸打造
            </button>
            <button
              className={`tab-pill ${tab === 'reforge' ? 'on' : ''}`}
              onClick={() => {
                setTab('reforge');
                setLockedAffixIdx(null);
              }}
            >
              词条洗练
            </button>
            <button className={`tab-pill ${tab === 'socket' ? 'on' : ''}`} onClick={() => setTab('socket')}>
              宝石符文 ({p.gems.length})
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        {/* TAB 1: STEADY PITY ENHANCEMENT */}
        {tab === 'enhance' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">选择要强化的装备（绝不碎装 · 绝不掉级）</div>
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
                          {equipped ? '[穿戴中] ' : ''}
                          {item.name}
                        </span>
                        <small>{SLOT_LABELS[item.slot]}</small>
                      </div>
                      <span className="gr-enh">+{item.enhanceLevel}</span>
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
                  const rule = ENHANCE_TABLE[selectedGear.enhanceLevel];
                  const statsNow = formatItemSummaryStats(selectedGear);
                  const guaranteed = selectedGear.enhancePity >= 100;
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
                            {rule ? ` → +${rule.nextLevel}` : ' (满级)'}
                          </div>
                          <div className="fs-sub">每级强化稳定提升基础主属性 +5%，失败绝不降级碎装。</div>
                        </div>
                      </div>

                      <div className="idc-stats">
                        {statsNow.map((s, i) => (
                          <span key={i} className={s.isBase ? 'base-st' : 'affix-st'}>
                            {s.label} {s.valueText}
                          </span>
                        ))}
                      </div>

                      {rule ? (
                        <>
                          <div className="pity-box">
                            <div className="row-between">
                              <span>
                                成功概率：
                                <b className="gold-txt num-font">
                                  {guaranteed ? '100%（保底必成）' : `${Math.round(rule.successRate * 100)}%`}
                                </b>
                              </span>
                              <span>
                                祝福保底：<b className="num-font">{selectedGear.enhancePity}%</b> / 100%
                              </span>
                            </div>
                            <div className="pity-track">
                              <div className="pity-fill" style={{ width: `${selectedGear.enhancePity}%` }} />
                            </div>
                          </div>

                          <div className="cost-strip">
                            <span className={`inline-pair ${p.credits >= rule.creditsCost ? 'ok-c' : 'bad-c'}`}>
                              <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                              学分币：{p.credits} / {rule.creditsCost}
                            </span>
                            <span
                              className={`inline-pair ${(p.materials.enhance_stone ?? 0) >= rule.stoneCost ? 'ok-c' : 'bad-c'}`}
                            >
                              <PxIcon bridge={bridge} name="icon_enhance_stone" size="xs" />
                              星辉强化石：{p.materials.enhance_stone ?? 0} / {rule.stoneCost}
                            </span>
                          </div>

                          <button
                            className="act-btn primary big-forge sheen-btn"
                            onClick={() => {
                              setForgePulseKey((k) => k + 1);
                              bridge.enhanceItem(selectedGear.uid);
                            }}
                          >
                            <span className="btn-sheen" />
                            <PxIcon bridge={bridge} name="icon_ui_anvil" size="sm" />
                            <span>稳健强化至 +{rule.nextLevel}</span>
                          </button>
                        </>
                      ) : (
                        <div className="empty-hint">该装备已达到最高强化等级 +15！</div>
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

        {/* TAB 2: TARGETED BLUEPRINT CRAFTING */}
        {tab === 'craft' && (
          <div className="modal-single-scroll">
            <div className="mat-wallet-bar">
              {Object.values(allMaterials).map((m) => (
                <span key={m.id} className="mat-chip">
                  <img src={renderer.assets.getIconUrl(m.iconKey)} alt="" className="mini-px" />
                  {m.name}: <b className="num-font">{p.materials[m.id] ?? 0}</b>
                </span>
              ))}
            </div>
            <div className="recipe-grid">
              {CRAFT_RECIPES.map((rcp) => {
                const tpl = getItemTemplate(rcp.templateId);
                const rMeta = RARITY_META[rcp.targetRarity];
                const check = canCraftRecipe(p, rcp.id);
                const locked = maxCleared < rcp.unlockChapterCleared;
                return (
                  <div key={rcp.id} className={`recipe-card r-card-${rcp.targetRarity} ${locked ? 'locked' : ''}`}>
                    <div className="rc-top">
                      <div className={`rc-icon-well r-border-${rcp.targetRarity}`}>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon" />
                      </div>
                      <div>
                        <div className={`rc-name r-ink-${rcp.targetRarity}`}>
                          <span className={`rarity-badge r-badge-${rcp.targetRarity}`}>{rMeta.name}</span> {tpl.name}
                        </div>
                        <div className="rc-desc">{rcp.desc}</div>
                      </div>
                    </div>
                    <div className="rc-mats">
                      <span className={`inline-pair ${p.credits >= rcp.creditsCost ? 'ok-c' : 'bad-c'}`}>
                        <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                        {rcp.creditsCost}
                      </span>
                      {Object.entries(rcp.materials).map(([mid, qty]) => {
                        const have = p.materials[mid] ?? 0;
                        return (
                          <span key={mid} className={have >= qty ? 'ok-c' : 'bad-c'}>
                            {allMaterials[mid]?.name ?? mid} {have}/{qty}
                          </span>
                        );
                      })}
                    </div>
                    <button
                      className={`act-btn ${check.ok ? 'primary' : ''}`}
                      disabled={!check.ok}
                      onClick={() => bridge.craftRecipe(rcp.id)}
                    >
                      {locked ? (
                        <>
                          <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />
                          <span>通关第 {rcp.unlockChapterCleared} 章解锁</span>
                        </>
                      ) : check.ok ? (
                        <>
                          <PxIcon bridge={bridge} name="icon_ui_anvil" size="xs" />
                          <span>立即打造</span>
                        </>
                      ) : (
                        check.reason
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2.5: AFFIX REFORGING (WITH OPTIONAL 1-AFFIX LOCK) */}
        {tab === 'reforge' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">选择带词条的装备（精良以上可洗练）</div>
              <div className="gear-list">
                {allGear.filter((g) => g.item.affixes.length > 0).length === 0 ? (
                  <div className="empty-hint">暂无带词条的装备，先打造或购买精良以上装备吧！</div>
                ) : (
                  allGear
                    .filter((g) => g.item.affixes.length > 0)
                    .map(({ item, equipped }) => {
                      const tpl = getItemTemplate(item.templateId);
                      const rMeta = RARITY_META[item.rarity];
                      const isSel = selectedGear?.uid === item.uid;
                      return (
                        <button
                          key={item.uid}
                          className={`gear-row-btn r-card-${item.rarity} ${isSel ? 'selected' : ''}`}
                          onClick={() => {
                            setTargetUid(item.uid);
                            setLockedAffixIdx(null);
                          }}
                        >
                          <div className={`rc-icon-well r-border-${item.rarity}`}>
                            <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon sm" />
                          </div>
                          <div className="gr-info">
                            <span style={{ color: isSel ? rMeta.color : rMeta.inkColor }}>
                              <span className={`rarity-badge r-badge-${item.rarity}`}>{rMeta.name}</span>{' '}
                              {equipped ? '[穿戴] ' : ''}
                              {item.name}
                            </span>
                            <small>{item.affixes.length} 条随机词条</small>
                          </div>
                        </button>
                      );
                    })
                )}
              </div>
            </div>

            <div className="modal-pane right-pane">
              {selectedGear && selectedGear.affixes.length > 0 ? (
                (() => {
                  const hasLock =
                    lockedAffixIdx !== null &&
                    lockedAffixIdx >= 0 &&
                    lockedAffixIdx < selectedGear.affixes.length &&
                    selectedGear.affixes.length > 1;
                  const cost = getReforgeCost(selectedGear, hasLock);
                  const matDef = allMaterials[cost.materialId];
                  const haveMat = p.materials[cost.materialId] ?? 0;
                  const canAfford = p.credits >= cost.credits && haveMat >= cost.materialQty;
                  return (
                    <div className="forge-stage">
                      <div className="sec-label">
                        【{selectedGear.name}】随机词条重铸（可锁定 1 条极品词条，消耗翻倍）
                      </div>
                      <div className="reforge-affix-list">
                        {selectedGear.affixes.map((af, idx) => {
                          const isLocked = hasLock && lockedAffixIdx === idx;
                          return (
                            <div key={idx} className={`reforge-affix-row ${isLocked ? 'locked' : ''}`}>
                              <span className="ra-text">
                                词条 #{idx + 1}：<b>{af.label}</b>{' '}
                                <span className="num-font">{formatStatValue(af.stat, af.kind, af.value)}</span>
                              </span>
                              {selectedGear.affixes.length > 1 && (
                                <button
                                  className={`mini-btn ${isLocked ? 'accent' : ''}`}
                                  onClick={() => setLockedAffixIdx(isLocked ? null : idx)}
                                >
                                  <PxIcon
                                    bridge={bridge}
                                    name={isLocked ? 'icon_ui_lock' : 'icon_ui_unlock'}
                                    size="xs"
                                  />
                                  <span>{isLocked ? '已锁定' : '锁定'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="cost-strip">
                        <span className={`inline-pair ${p.credits >= cost.credits ? 'ok-c' : 'bad-c'}`}>
                          <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                          学分币：{p.credits} / {cost.credits}
                        </span>
                        <span className={`inline-pair ${haveMat >= cost.materialQty ? 'ok-c' : 'bad-c'}`}>
                          <img src={renderer.assets.getIconUrl(matDef?.iconKey ?? 'icon_mat_paper')} alt="" className="mini-px" />
                          {matDef?.name ?? cost.materialId}：{haveMat} / {cost.materialQty}
                        </span>
                      </div>

                      <button
                        className="act-btn primary big-forge sheen-btn"
                        disabled={!canAfford}
                        onClick={() => bridge.reforgeItem(selectedGear.uid, hasLock ? lockedAffixIdx : null)}
                      >
                        <span className="btn-sheen" />
                        <PxIcon bridge={bridge} name="icon_ui_anvil" size="sm" />
                        <span>{hasLock ? '锁定洗练其余词条' : '重铸全部随机词条'}</span>
                      </button>
                    </div>
                  );
                })()
              ) : (
                <div className="empty-hint">请先在左侧选择一件拥有随机词条的装备</div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SOCKETING + MECHANISM RUNES + 3-TO-1 GEM MERGE */}
        {tab === 'socket' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">
                带孔装备（稀有1孔 / 史诗&传说2孔 · 核心机制上限 {MAX_ACTIVE_MECHANICS} 枚）
              </div>
              <div className="gear-list">
                {allGear.filter((g) => g.item.socketCount > 0).length === 0 ? (
                  <div className="empty-hint">
                    当前暂无带孔装备。打通副本或去「图纸打造」制作一件蓝色稀有装备即可获得孔位！
                  </div>
                ) : (
                  allGear
                    .filter((g) => g.item.socketCount > 0)
                    .map(({ item, equipped }) => {
                      const tpl = getItemTemplate(item.templateId);
                      const rMeta = RARITY_META[item.rarity];
                      const isSel = selectedGear?.uid === item.uid;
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
                              {equipped ? '[穿戴] ' : ''}
                              {item.name}
                            </span>
                            <small>
                              已嵌 {item.sockets.filter(Boolean).length}/{item.socketCount} 孔
                            </small>
                          </div>
                        </button>
                      );
                    })
                )}
              </div>

              {gemBuckets.length > 0 && (
                <>
                  <div className="sec-label">宝石 3 合 1 升阶</div>
                  <div className="merge-list">
                    {gemBuckets.map((gb) => {
                      const spec = GEM_SPECS[gb.color];
                      const canMerge = gb.count >= 3;
                      return (
                        <div key={`${gb.color}_${gb.tier}`} className="merge-row">
                          <span className="inline-pair" style={{ color: spec.hex }}>
                            <PxIcon bridge={bridge} name={spec.iconKey} size="xs" />
                            Lv.{gb.tier} {spec.name} ×{gb.count}
                          </span>
                          <button
                            className={`mini-btn ${canMerge ? 'accent' : ''}`}
                            disabled={!canMerge}
                            onClick={() => bridge.mergeGems(gb.color, gb.tier)}
                          >
                            3合1 → Lv.{gb.tier + 1} ({gb.tier * 80}币)
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="modal-pane right-pane">
              {selectedGear && selectedGear.socketCount > 0 ? (
                <>
                  <div className="sec-label">
                    【{selectedGear.name}】孔位管理（点击孔位选中，支持无损拆卸）
                  </div>
                  <div className="socket-slots-row">
                    {selectedGear.sockets.map((g, idx) => (
                      <div
                        key={idx}
                        className={`socket-box ${selectedSocketIdx === idx ? 'selected' : ''}`}
                        onClick={() => setSelectedSocketIdx(idx)}
                      >
                        <div className="sb-title">孔位 #{idx + 1}</div>
                        {g ? (
                          <>
                            <div className="sb-val">
                              {g.kind === 'rune' && g.runeId ? (
                                <>
                                  <PxIcon bridge={bridge} name="icon_rune" size="xs" />
                                  {MECHANIC_RUNES[g.runeId].name}
                                </>
                              ) : (
                                <>
                                  <PxIcon bridge={bridge} name={GEM_SPECS[g.gemColor ?? 'red'].iconKey} size="xs" />
                                  Lv.{g.tier} {GEM_SPECS[g.gemColor ?? 'red'].name}
                                </>
                              )}
                            </div>
                            <button
                              className="mini-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                bridge.unsocketGem(selectedGear.uid, idx);
                              }}
                            >
                              无损拆下
                            </button>
                          </>
                        ) : (
                          <div className="sb-empty">空孔（点下方宝石镶嵌）</div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="empty-hint">请先在左侧选择一件带孔装备</div>
              )}

              <div className="sec-label">我的宝石与机制符文库（点击即可嵌入选定孔位）</div>
              <div className="gem-grid">
                {p.gems.length === 0 ? (
                  <div className="empty-hint">暂无闲置宝石或符文石。推进主线、刷精英/Boss 或在补给站均可获取！</div>
                ) : (
                  p.gems.map((g) => {
                    const isRune = g.kind === 'rune' && g.runeId;
                    const rDef = isRune ? MECHANIC_RUNES[g.runeId!] : null;
                    const gSpec = !isRune ? GEM_SPECS[g.gemColor ?? 'red'] : null;
                    const iconKey = isRune ? 'icon_rune' : gSpec!.iconKey;
                    const val = gSpec ? gSpec.tierValues[Math.max(0, (g.tier ?? 1) - 1)] : 0;
                    const valTxt = gSpec
                      ? gSpec.kind === 'pct' || gSpec.stat === 'lifesteal'
                        ? `+${Math.round(val * 100)}%`
                        : `+${val}`
                      : '';
                    return (
                      <button
                        key={g.uid}
                        className={`gem-card ${isRune ? 'is-rune' : ''}`}
                        disabled={!selectedGear || selectedGear.socketCount <= 0}
                        onClick={() =>
                          selectedGear &&
                          selectedGear.socketCount > 0 &&
                          bridge.socketGem(selectedGear.uid, selectedSocketIdx, g.uid)
                        }
                      >
                        <img src={renderer.assets.getIconUrl(iconKey)} alt="" className="item-px-icon sm" />
                        <div className="gc-body">
                          <b style={{ color: isRune ? rDef!.color : gSpec!.hex }}>
                            {isRune ? rDef!.name : `Lv.${g.tier} ${gSpec!.name}`}
                          </b>
                          <small>{isRune ? rDef!.desc : `${gSpec!.statLabel} ${valTxt}`}</small>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
