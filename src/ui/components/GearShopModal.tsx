import React, { useState } from 'react';
import { getItemTemplate, getTierLabel, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getMaterialDef } from '../../content/registry/actRegistry';
import {
  checkCanAdvanceItem,
  getAdvanceRequirement,
  hasWeaponLine,
  BASE_GEAR, STARTER_WEAPON_OFFERS,
} from '../../content/shop/gearShop';
import { formatItemSummaryStats } from '../../sim/rpg/buildCalculator';
import { createItemInstance } from '../../sim/rpg/itemFactory';
import { ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

export const GearShopModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const [tab, setTab] = useState<'advance' | 'weapons'>('weapons');

  const allGear: Array<{ item: ItemInstance; equipped: boolean }> = [
    ...Object.values(p.equipped)
      .filter((x): x is ItemInstance => Boolean(x))
      .map((item) => ({ item, equipped: true })),
    ...p.inventory.map((item) => ({ item, equipped: false })),
  ];

  const [selectedUid, setSelectedUid] = useState<string>(allGear[0]?.item.uid ?? '');
  const activeItem = allGear.find((g) => g.item.uid === selectedUid)?.item ?? allGear[0]?.item ?? null;

  const tier = activeItem?.tier ?? 1;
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
              {tier === 3 ? <span className="mh-chip">三阶 +0 · 本期上限</span> : <span className="mh-chip">
                <span>{tier} 阶图纸</span>
                <span>
                  武<b className="num-font">{p.materials['blueprint_weapon_t' + tier] ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  防<b className="num-font">{p.materials['blueprint_armor_t' + tier] ?? 0}</b>
                </span>
                <span className="mh-sep">/</span>
                <span>
                  饰<b className="num-font">{p.materials['blueprint_accessory_t' + tier] ?? 0}</b>
                </span>
              </span>}
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'advance' ? 'on' : ''}`} onClick={() => setTab('advance')}>
              满级进阶
            </button>
            <button className={`tab-pill ${tab === 'weapons' ? 'on' : ''}`} onClick={() => setTab('weapons')}>
              基础装备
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
              <div className="sec-label">选择装备 · 一阶 5 张和 200 币，二阶 6 张和 400 币</div>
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
                          {SLOT_LABELS[item.slot]} · {item.tier === 3 ? '本期上限' : check.ok ? '可进阶' : `+${item.enhanceLevel}/20`}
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
                            {nextTpl ? ` ⟶ ${nextTpl.name} +0` : '（本期上限）'}
                          </div>
                          <div className="fs-sub">
                            进阶后强化清零，继承原有宝石。三阶基础装备本期暂不开放强化。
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
                            <div className="ac-title">进阶后：{nextPreview.name} +0（{getTierLabel(nextPreview.tier)}）</div>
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
                            {tier === 1 ? '旧书库 · 未完结古籍魔导书' : '炼金实验楼 · 母液核心'} 掉落对应图纸，每件消耗 {req.blueprintCost} 张。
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
                        <div className="empty-hint">已达本期进阶上限 · 三阶 +0。</div>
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
              每个部位限购一次，购入后直接穿戴。三条武器线独立成长，可在大厅切换。
            </div>
            <div className="baron-shelf">
              {BASE_GEAR.map(([id,price]) => {
                const tpl = getItemTemplate(id);
                const owned = !!p.equipped[tpl.slot] || p.inventory.some(i => i.slot === tpl.slot);
                return <div className="baron-item" key={id}>
                  <span className="rc-icon-well"><img src={renderer.assets.getIconUrl(tpl.iconKey)} className="item-px-icon" alt="" /></span>
                  <b>{SLOT_LABELS[tpl.slot]}</b>
                  <small>{formatItemSummaryStats(createItemInstance(id)).map(r => r.label + r.valueText).join(' · ')}</small>
                  <button className="mini-btn accent" disabled={owned || p.credits < price}
                    onClick={() => bridge.buyArmor(id)}>{owned ? '已穿戴' : price + ' 币购买'}</button>
                </div>;
              })}
            </div>
            <div className="sec-label">一阶武器 · 每条武器线限购一次</div>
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
