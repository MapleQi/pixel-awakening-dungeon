import React, { useMemo, useState } from 'react';
import { getItemTemplate, ITEM_SETS, MECHANIC_RUNES, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { GEAR_CATALOG, getGearRefreshCost } from '../../content/shop/gearShop';
import { getHighestClearedChapter } from '../../sim/rpg/blacksmith';
import { previewEquipDelta } from '../../sim/rpg/buildCalculator';
import { formatStatValue } from '../../sim/rpg/itemFactory';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const STAT_SHORT: Record<string, string> = {
  damage: '攻击',
  maxHp: '生命',
  attackSpeed: '攻速',
  critChance: '暴击率',
  critMult: '暴伤',
  moveSpeed: '移速',
  armor: '护甲',
  lifesteal: '吸血',
  dashCd: '闪避冷却',
};

function fmtBaseStat(stat: string, kind: 'flat' | 'pct', val: number): string {
  const lbl = STAT_SHORT[stat] ?? stat;
  const isPct = kind === 'pct' || stat === 'critChance' || stat === 'critMult' || stat === 'lifesteal';
  if (isPct) return `${lbl} ${val >= 0 ? '+' : ''}${Math.round(val * 100)}%`;
  return `${lbl} ${val >= 0 ? '+' : ''}${Math.round(val)}`;
}

/**
 * Dedicated Gear Merchant Grimoire (`装备商 · 巴伦 — 兵器与防具行`).
 * Two clear acquisition tabs:
 *   1. 奇珍精选 (6 pre-rolled real-affix items w/ live CP delta preview + credit refresh!)
 *   2. 制式军械库 (Permanent T1..T4 catalog across all 4 weapon archetypes & armor slots)
 */
export const GearShopModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const maxCh = getHighestClearedChapter(p);
  const [tab, setTab] = useState<'featured' | 'catalog'>('featured');
  const [catFilter, setCatFilter] = useState<'all' | 'weapon' | 'armor'>('all');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [selectedOfferId, setSelectedOfferId] = useState<string>(GEAR_CATALOG[0].id);

  const featured = bridge.getFeaturedGearStock();
  const refreshCost = getGearRefreshCost(p);

  const activeFeatured = useMemo(() => {
    const found = featured.find((f) => f.item.uid === selectedUid && !f.sold);
    if (found) return found;
    return featured.find((f) => !f.sold) ?? featured[0] ?? null;
  }, [featured, selectedUid]);

  const filteredCatalog = useMemo(() => {
    return GEAR_CATALOG.filter((o) => {
      const tpl = getItemTemplate(o.templateId);
      if (catFilter === 'weapon') return tpl.slot === 'weapon';
      if (catFilter === 'armor') return tpl.slot !== 'weapon';
      return true;
    });
  }, [catFilter]);

  const activeCatalog = useMemo(() => {
    return filteredCatalog.find((o) => o.id === selectedOfferId) ?? filteredCatalog[0] ?? null;
  }, [filteredCatalog, selectedOfferId]);

  const featuredPreview = activeFeatured ? previewEquipDelta(p, activeFeatured.item) : null;

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_armory" size="md" />
            <span>兵器与防具行 · 装备商 巴伦</span>
            <span className="mh-sub">
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                学分币 <b className="num-font">{p.credits}</b>
              </span>
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'featured' ? 'on' : ''}`} onClick={() => setTab('featured')}>
              奇珍精选 ({featured.filter((f) => !f.sold).length}/6)
            </button>
            <button className={`tab-pill ${tab === 'catalog' ? 'on' : ''}`} onClick={() => setTab('catalog')}>
              制式军械库
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="modal-cols">
          {tab === 'featured' ? (
            <>
              {/* Left Pane: 6 Inspectable Black-Market Items + Refresh */}
              <div className="modal-pane left-pane">
                <div className="row-between">
                  <div className="sec-label">巴伦今日精选（先看词条再买）</div>
                  <button className="mini-btn" onClick={() => bridge.refreshFeaturedGear()}>
                    <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                    <span>刷新货架 ({refreshCost}币)</span>
                  </button>
                </div>

                <div className="gear-shop-list">
                  {featured.map((entry) => {
                    const it = entry.item;
                    const tpl = getItemTemplate(it.templateId);
                    const rMeta = RARITY_META[it.rarity];
                    const delta = previewEquipDelta(p, it).cpDelta;
                    const isSel = activeFeatured?.item.uid === it.uid;
                    return (
                      <button
                        key={it.uid}
                        className={`gear-offer-card r-card-${it.rarity} ${isSel ? 'selected' : ''} ${entry.sold ? 'sold' : ''}`}
                        onClick={() => setSelectedUid(it.uid)}
                      >
                        <div className={`rc-icon-well r-border-${it.rarity}`}>
                          <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon" />
                        </div>
                        <div className="goc-meta">
                          <div className={`goc-name r-ink-${it.rarity}`}>
                            <span className={`rarity-badge r-badge-${it.rarity}`}>{rMeta.name}</span> {it.name}
                          </div>
                          <div className="goc-sub">
                            {SLOT_LABELS[it.slot]} · Lv.{tpl.reqLevel} · {it.socketCount}孔
                            {!entry.sold && (
                              <span className={`goc-cp ${delta >= 0 ? 'up' : 'down'}`}>
                                {delta >= 0 ? ` ▲+${delta}` : ` ▼${delta}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="goc-price num-font">
                          {entry.sold ? (
                            <span className="sold-badge">已售</span>
                          ) : (
                            <span className="inline-pair">
                              <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                              {entry.creditsCost}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Pane: Full Ledger Comparison Card */}
              <div className="modal-pane right-pane">
                {activeFeatured && featuredPreview ? (
                  (() => {
                    const it = activeFeatured.item;
                    const tpl = getItemTemplate(it.templateId);
                    const rMeta = RARITY_META[it.rarity];
                    const canAfford = p.credits >= activeFeatured.creditsCost;
                    return (
                      <div className={`item-detail-card r-card-${it.rarity}`}>
                        <div className="idc-head">
                          <div className={`idc-icon-well r-border-${it.rarity}`}>
                            <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon lg" />
                          </div>
                          <div className="idc-title-wrap">
                            <div className={`idc-name r-ink-${it.rarity}`}>
                              <span className={`rarity-badge r-badge-${it.rarity}`}>{rMeta.name}</span> {it.name}
                            </div>
                            <div className="idc-meta">
                              {rMeta.name} · {SLOT_LABELS[it.slot]} · 需求 Lv.{tpl.reqLevel} · {it.socketCount} 孔位
                            </div>
                          </div>
                          <span className={`cp-diff-pill ${featuredPreview.cpDelta >= 0 ? 'up' : 'down'}`}>
                            {featuredPreview.cpDelta >= 0
                              ? `+${featuredPreview.cpDelta} 战力`
                              : `${featuredPreview.cpDelta} 战力`}
                          </span>
                        </div>

                        <div className="idc-stats">
                          {tpl.baseStats.map((bs, idx) => {
                            const scaled =
                              bs.stat === 'damage' || bs.stat === 'maxHp' || bs.stat === 'armor'
                                ? bs.value * rMeta.statMult
                                : bs.value * (1 + (rMeta.statMult - 1) * 0.35);
                            return <span key={idx}>{fmtBaseStat(bs.stat, bs.kind, scaled)}</span>;
                          })}
                          {it.affixes.map((af, idx) => (
                            <span key={`af_${idx}`} className="affix-st">
                              {af.label} {formatStatValue(af.stat, af.kind, af.value)}
                            </span>
                          ))}
                        </div>

                        {tpl.setId && ITEM_SETS[tpl.setId] && (
                          <div className="pet-aura">
                            <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                            <span>套装组件：{ITEM_SETS[tpl.setId].name}</span>
                          </div>
                        )}

                        {it.legendaryTrait && MECHANIC_RUNES[it.legendaryTrait] && (
                          <div className="idc-trait">
                            <PxIcon bridge={bridge} name="icon_rune" size="xs" />
                            <span>
                              <b>传说特效【{MECHANIC_RUNES[it.legendaryTrait].name}】</b>：
                              {MECHANIC_RUNES[it.legendaryTrait].desc}
                            </span>
                          </div>
                        )}

                        <div className="rc-desc">{tpl.desc}</div>

                        <div className="rule-note">
                          提示：副本专注产出海量学分币、材料与符文；在巴伦处刷出的【奇珍精选】可直接买到带高阶词条、甚至传说机制的毕业成品！
                        </div>

                        <div className="btn-row">
                          <button
                            className="act-btn"
                            disabled={activeFeatured.sold || !canAfford}
                            onClick={() => bridge.buyFeaturedGearItem(it.uid, false)}
                          >
                            <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                            <span>{activeFeatured.sold ? '已售罄' : `购买入囊 (${activeFeatured.creditsCost}币)`}</span>
                          </button>
                          <button
                            className="act-btn primary"
                            disabled={activeFeatured.sold || !canAfford || p.level < tpl.reqLevel}
                            onClick={() => bridge.buyFeaturedGearItem(it.uid, true)}
                          >
                            <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
                            <span>
                              {p.level < tpl.reqLevel
                                ? `需 Lv.${tpl.reqLevel} 穿戴`
                                : activeFeatured.sold
                                  ? '已购入'
                                  : `购买并穿戴 (${activeFeatured.creditsCost}币)`}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="empty-hint">点击左侧货架查看奇珍装备详情</div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Catalog Tab: Permanent T1..T4 Armory */}
              <div className="modal-pane left-pane">
                <div className="row-between bag-toolbar">
                  <div className="sec-label">学院常驻军械目录</div>
                  <div className="filter-tabs">
                    <button className={`ftab ${catFilter === 'all' ? 'on' : ''}`} onClick={() => setCatFilter('all')}>
                      全部
                    </button>
                    <button
                      className={`ftab ${catFilter === 'weapon' ? 'on' : ''}`}
                      onClick={() => setCatFilter('weapon')}
                    >
                      武器
                    </button>
                    <button
                      className={`ftab ${catFilter === 'armor' ? 'on' : ''}`}
                      onClick={() => setCatFilter('armor')}
                    >
                      防具/徽章
                    </button>
                  </div>
                </div>

                <div className="gear-shop-list">
                  {filteredCatalog.map((offer) => {
                    const tpl = getItemTemplate(offer.templateId);
                    const rMeta = RARITY_META[offer.rarity];
                    const unlocked = maxCh >= offer.unlockChapterCleared;
                    const isSel = activeCatalog?.id === offer.id;
                    return (
                      <button
                        key={offer.id}
                        className={`gear-offer-card r-card-${offer.rarity} ${isSel ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                        onClick={() => setSelectedOfferId(offer.id)}
                      >
                        <div className={`rc-icon-well r-border-${offer.rarity}`}>
                          <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon" />
                        </div>
                        <div className="goc-meta">
                          <div className={`goc-name r-ink-${offer.rarity}`}>
                            {!unlocked && <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />}{' '}
                            <span className={`rarity-badge r-badge-${offer.rarity}`}>{rMeta.name}</span> {tpl.name}
                          </div>
                          <div className="goc-sub">
                            {SLOT_LABELS[tpl.slot]} · T{tpl.tier} · Lv.{tpl.reqLevel} · {rMeta.sockets}孔
                          </div>
                        </div>
                        <div className="goc-price num-font">
                          <span className="inline-pair">
                            <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                            {offer.creditsCost}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="modal-pane right-pane">
                {activeCatalog &&
                  (() => {
                    const tpl = getItemTemplate(activeCatalog.templateId);
                    const rMeta = RARITY_META[activeCatalog.rarity];
                    const unlocked = maxCh >= activeCatalog.unlockChapterCleared;
                    const canAfford = p.credits >= activeCatalog.creditsCost;
                    return (
                      <div className={`item-detail-card r-card-${activeCatalog.rarity}`}>
                        <div className="idc-head">
                          <div className={`idc-icon-well r-border-${activeCatalog.rarity}`}>
                            <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon lg" />
                          </div>
                          <div className="idc-title-wrap">
                            <div className={`idc-name r-ink-${activeCatalog.rarity}`}>
                              <span className={`rarity-badge r-badge-${activeCatalog.rarity}`}>{rMeta.name}</span>{' '}
                              {tpl.name}
                            </div>
                            <div className="idc-meta">
                              {SLOT_LABELS[tpl.slot]} · T{tpl.tier} 阶 · 需求 Lv.{tpl.reqLevel} · 自带 {rMeta.sockets} 孔
                            </div>
                          </div>
                        </div>

                        <div className="idc-stats">
                          {tpl.baseStats.map((bs, idx) => {
                            const scaled =
                              bs.stat === 'damage' || bs.stat === 'maxHp' || bs.stat === 'armor'
                                ? bs.value * rMeta.statMult
                                : bs.value * (1 + (rMeta.statMult - 1) * 0.35);
                            return <span key={idx}>{fmtBaseStat(bs.stat, bs.kind, scaled)}</span>;
                          })}
                          <span className="affix-st">购买时随机生成 {rMeta.affixCount} 条强化词条</span>
                        </div>

                        {tpl.setId && ITEM_SETS[tpl.setId] && (
                          <div className="pet-aura">
                            <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                            <span>套装组件：{ITEM_SETS[tpl.setId].name}</span>
                          </div>
                        )}

                        <div className="rc-desc">{activeCatalog.desc}</div>
                        <div className="rc-desc">{tpl.desc}</div>

                        <div className="btn-row">
                          <button
                            className="act-btn"
                            disabled={!unlocked || !canAfford}
                            onClick={() => bridge.buyCatalogGearItem(activeCatalog.id, false)}
                          >
                            <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                            <span>
                              {!unlocked
                                ? `通关第 ${activeCatalog.unlockChapterCleared} 章解锁`
                                : `购买入囊 (${activeCatalog.creditsCost}币)`}
                            </span>
                          </button>
                          <button
                            className="act-btn primary"
                            disabled={!unlocked || !canAfford || p.level < tpl.reqLevel}
                            onClick={() => bridge.buyCatalogGearItem(activeCatalog.id, true)}
                          >
                            <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
                            <span>
                              {!unlocked
                                ? '未解锁'
                                : p.level < tpl.reqLevel
                                  ? `需 Lv.${tpl.reqLevel} 穿戴`
                                  : `购买并穿戴 (${activeCatalog.creditsCost}币)`}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
