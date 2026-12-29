import React, { useState } from 'react';
import { getItemTemplate, getTierLabel, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getMaterialDef } from '../../content/registry/actRegistry';
import {
  checkCanAdvanceItem,
  getAdvanceRequirement,
  hasWeaponLine,
  STARTER_WEAPON_OFFERS,
} from '../../content/shop/gearShop';
import { formatItemSummaryStats } from '../../sim/rpg/buildCalculator';
import { createItemInstance } from '../../sim/rpg/itemFactory';
import { ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

/**
 * Baron the Advancement & Weapon Line Merchant (装备商 · 巴伦):
 * - NO random shelf, NO random gear drops/sales!
 * - Tab 1: Full +20 Equipment Advancement (+5 blueprints + 200 credits -> T2 +0, strictly stronger, inherits gems!)
 * - Tab 2: Purchase the other two T1 starter weapon lines (150 credits each, independent 3-line growth)
 */
export const GearShopModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const [tab, setTab] = useState<'advance' | 'weapons'>('advance');

  const allGear: Array<{ item: ItemInstance; equipped: boolean }> = [
    ...Object.values(p.equipped)
      .filter((x): x is ItemInstance => Boolean(x))
      .map((item) => ({ item, equipped: true })),
    ...p.inventory.map((item) => ({ item, equipped: false })),
  ];

  const [selectedUid, setSelectedUid] = useState<string>(allGear[0]?.item.uid ?? '');
  const activeItem = allGear.find((g) => g.item.uid === selectedUid)?.item ?? allGear[0]?.item ?? null;

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_armory" size="md" />
            <span>换装行 · 装备商 巴伦</span>
            <span className="mh-sub">
              <span className="mh-chip">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                <b className="num-font">{p.credits}</b>
                <span>币</span>
              </span>
              <span className="mh-chip">
                <span>图纸</span>
                <span>
                  武<b className="num-font">{p.materials.blueprint_weapon_t1 ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  防<b className="num-font">{p.materials.blueprint_armor_t1 ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  饰<b className="num-font">{p.materials.blueprint_accessory_t1 ?? 0}</b>
                </span>
              </span>
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'advance' ? 'on' : ''}`} onClick={() => setTab('advance')}>
              满级进阶换装 (+20 → 二阶)
            </button>
            <button className={`tab-pill ${tab === 'weapons' ? 'on' : ''}`} onClick={() => setTab('weapons')}>
              初级武器补购 (三线独立)
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        {/* TAB 1: FULL +20 EQUIPMENT ADVANCEMENT */}
        {tab === 'advance' && (
          <div className="modal-cols">
            <div className="modal-pane left-pane">
              <div className="sec-label">选择要进阶换装的装备（满 +20 + 5 张图纸 + 200 币）</div>
              <div className="gear-list">
                {allGear.map(({ item, equipped }) => {
                  const tpl = getItemTemplate(item.templateId);
                  const rMeta = RARITY_META[item.rarity];
                  const check = checkCanAdvanceItem(p, item);
                  const isSel = activeItem?.uid === item.uid;
                  return (
                    <button
                      key={item.uid}
                      className={`gear-row-btn r-card-${item.rarity} ${isSel ? 'selected' : ''}`}
                      onClick={() => setSelectedUid(item.uid)}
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
                        <small>
                          {SLOT_LABELS[item.slot]} · {check.ok ? '可进阶二阶！' : `+${item.enhanceLevel}/20`}
                        </small>
                      </div>
                      <span className="gr-enh num-font">+{item.enhanceLevel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-pane right-pane">
              {activeItem ? (
                (() => {
                  const req = getAdvanceRequirement(activeItem);
                  const check = checkCanAdvanceItem(p, activeItem);
                  const curTpl = getItemTemplate(activeItem.templateId);
                  const nextTpl = req.nextTemplateId ? getItemTemplate(req.nextTemplateId) : null;
                  const nextPreview = nextTpl ? createItemInstance(nextTpl.id) : null;
                  const bpDef = getMaterialDef(req.blueprintId);
                  const haveBp = p.materials[req.blueprintId] ?? 0;

                  return (
                    <div className="forge-stage">
                      <div className="fs-header">
                        <div className={`forge-icon-aura rarity-${activeItem.rarity}`}>
                          <img src={renderer.assets.getIconUrl(curTpl.iconKey)} alt="" className="item-px-icon xl" />
                        </div>
                        <div>
                          <div className="fs-name">
                            {activeItem.name} <b className="num-font">+{activeItem.enhanceLevel}</b>
                            {nextTpl ? ` ⟶ ${nextTpl.name} +0` : '（已是二阶装备）'}
                          </div>
                          <div className="fs-sub">
                            武器与装备共八章八阶（每章一阶）；进阶后强化清零，二阶基础双属性均高于一阶 +20，原镶嵌宝石完整继承！
                          </div>
                        </div>
                      </div>

                      <div className="advance-compare-grid">
                        <div className="ac-box">
                          <div className="ac-title">
                            当前：{activeItem.name} +{activeItem.enhanceLevel}
                          </div>
                          <div className="idc-stats">
                            {formatItemSummaryStats(activeItem).map((s, i) => (
                              <span key={i} className={s.isBase ? 'base-st' : 'affix-st'}>
                                {s.label} {s.valueText}
                              </span>
                            ))}
                          </div>
                        </div>

                        {nextPreview && (
                          <div className="ac-box next">
                            <div className="ac-title">进阶后：{nextPreview.name} +0（二阶）</div>
                            <div className="idc-stats">
                              {formatItemSummaryStats(nextPreview).map((s, i) => (
                                <span key={i} className="base-st">
                                  {s.label} {s.valueText}
                                </span>
                              ))}
                              <span className="affix-st">完整继承原孔位宝石（每件 1 孔共 6 孔）</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {nextTpl ? (
                        <>
                          <div className="cost-strip">
                            <span
                              className={`inline-pair ${activeItem.enhanceLevel >= req.requiresEnhanceLevel ? 'ok-c' : 'bad-c'}`}
                            >
                              <PxIcon bridge={bridge} name="icon_ui_anvil" size="xs" />
                              强化等级：+{activeItem.enhanceLevel} / +{req.requiresEnhanceLevel}
                            </span>
                            <span className={`inline-pair ${haveBp >= req.blueprintCost ? 'ok-c' : 'bad-c'}`}>
                              <PxIcon bridge={bridge} name="icon_ui_scroll" size="xs" />
                              {bpDef?.name ?? req.blueprintId}：{haveBp} / {req.blueprintCost} 张
                            </span>
                            <span className={`inline-pair ${p.credits >= req.creditsCost ? 'ok-c' : 'bad-c'}`}>
                              <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                              学分币：{p.credits} / {req.creditsCost}
                            </span>
                          </div>

                          <div className="rule-note">
                            进阶图纸由第一章第 8 层大 Boss【未完结古籍魔导书】掉落（武器 5 张 / 防具每件 5 张共 20 张 / 饰品 5 张）。
                          </div>

                          <button
                            className="act-btn primary big-forge sheen-btn"
                            disabled={!check.ok}
                            onClick={() => bridge.advanceGearItem(activeItem.uid)}
                          >
                            <span className="btn-sheen" />
                            <PxIcon bridge={bridge} name="icon_ui_crown" size="sm" />
                            <span>{check.ok ? `消耗图纸与学分币进阶【${nextTpl.name}】` : check.reason}</span>
                          </button>
                        </>
                      ) : (
                        <div className="empty-hint">该装备已完成第一章进阶至二阶（全八章八阶，三至八阶随后续章节开放）。</div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="empty-hint">暂无可进阶装备</div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: BUY OTHER 2 T1 STARTER WEAPON LINES */}
        {tab === 'weapons' && (
          <div className="modal-single-scroll">
            <div className="rule-note" style={{ marginBottom: 12 }}>
              巴伦不再随机贩卖散装成品；此处仅提供开局未选的另外两种一阶初级武器，供体验剑 / 枪 / 法杖三线独立成长。
            </div>
            <div className="starter-weapon-grid">
              {STARTER_WEAPON_OFFERS.map((offer) => {
                const tpl = getItemTemplate(offer.templateId);
                const owned = hasWeaponLine(p, offer.archetype);
                const afford = p.credits >= offer.creditsCost;
                return (
                  <div key={offer.archetype} className={`starter-weapon-card ${owned ? 'owned' : ''}`}>
                    <div className="swc-wpn-head">
                      <div className="rc-icon-well">
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt={offer.name} className="item-px-icon lg" />
                      </div>
                      <div>
                        <div className="swc-wpn-name">{offer.name}</div>
                        <div className="swc-wpn-sub">{offer.summary}</div>
                      </div>
                    </div>
                    <div className="swc-wpn-trait">{offer.mechanicTag}</div>
                    <p className="swc-wpn-desc">{tpl.desc}</p>
                    {owned ? (
                      <div className="lock-hint">
                        <PxIcon bridge={bridge} name="icon_ui_check" size="xs" />
                        <span>已拥有该武器线（可在角色行囊随时切换）</span>
                      </div>
                    ) : (
                      <div className="btn-row">
                        <button
                          className="act-btn"
                          disabled={!afford}
                          onClick={() => bridge.buyStarterWeapon(offer.archetype, false)}
                        >
                          <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                          <span>购入行囊 ({offer.creditsCost}币)</span>
                        </button>
                        <button
                          className="act-btn primary"
                          disabled={!afford}
                          onClick={() => bridge.buyStarterWeapon(offer.archetype, true)}
                        >
                          <span>购买并装备</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
