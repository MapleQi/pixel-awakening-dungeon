import React, { useRef, useState } from 'react';
import { GEM_SPECS } from '../../content/crafting/crafting';
import { getItemTemplate, ITEM_SETS, MECHANIC_RUNES, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { TACTICAL_SKILL_LIST, ULTIMATE_SKILL_LIST } from '../../content/skills/skills';
import { EquipSlot } from '../../sim/core/types';
import { formatItemSummaryStats, MAX_ACTIVE_MECHANICS, previewEquipDelta } from '../../sim/rpg/buildCalculator';
import { getSalvageValue, statDisplayName } from '../../sim/rpg/itemFactory';
import { xpRequiredForNextLevel } from '../../sim/rpg/progression';
import { AttributeKey, ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const SLOTS: EquipSlot[] = ['weapon', 'head', 'body', 'hands', 'feet', 'accessory'];
const ATTRS: Array<{ key: AttributeKey; name: string; desc: string }> = [
  { key: 'log', name: '逻辑 LOG', desc: '+攻击 / 暴伤' },
  { key: 'foc', name: '专注 FOC', desc: '+攻速 / 暴击 / 移速' },
  { key: 'vit', name: '体力 VIT', desc: '+生命 / 护甲值' },
  { key: 'ins', name: '灵感 INS', desc: '+攻% / 战技伤害 / 吸血' },
];

export const CharacterModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const b = sim.build;
  const [selectedUid, setSelectedUid] = useState<string | null>(p.inventory[0]?.uid ?? p.equipped.weapon?.uid ?? null);
  const [filterSlot, setFilterSlot] = useState<'all' | EquipSlot>('all');
  const skinInputRef = useRef<HTMLInputElement | null>(null);
  const skinPrefs = renderer.mcSkinPrefs;
  const skinSummary = renderer.getSkinSummary();

  const equippedList = SLOTS.map((s) => p.equipped[s]).filter((x): x is ItemInstance => Boolean(x));
  const selectedItem =
    p.inventory.find((i) => i.uid === selectedUid) ??
    equippedList.find((i) => i.uid === selectedUid) ??
    p.inventory[0] ??
    p.equipped.weapon ??
    null;

  const isSelectedEquipped = Boolean(selectedItem && p.equipped[selectedItem.slot]?.uid === selectedItem.uid);
  const delta = selectedItem && !isSelectedEquipped ? previewEquipDelta(p, selectedItem) : null;
  const filteredBag = filterSlot === 'all' ? p.inventory : p.inventory.filter((i) => i.slot === filterSlot);

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_bag" size="md" />
            <span>见习生档案与装备行囊</span>
            <span className="mh-sub">
              <span className="num-font">
                Lv.{p.level} ({p.xp}/{xpRequiredForNextLevel(p.level)} XP)
              </span>
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                综合战力 <b className="num-font">{b.combatPower}</b>
              </span>
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="modal-cols">
          {/* LEFT PAGE: 6-Slot Leather Paperdoll + Free Attribute Points + Live Stats */}
          <div className="modal-pane left-pane">
            <div className="sec-label row-between">
              <span>当前穿戴（六处栏位）</span>
              <span className="outfit-status-pill">
                <PxIcon bridge={bridge} name="icon_ui_crest" size="xs" />
                <span>外观：{b.visualLoadout.outfitLabel}</span>
                {b.visualLoadout.auraTier > 0 && (
                  <b className="num-font">· 光环Lv.{b.visualLoadout.auraTier}</b>
                )}
              </span>
            </div>
            <div className="paperdoll-grid">
              {SLOTS.map((slot) => {
                const it = p.equipped[slot];
                const tpl = it ? getItemTemplate(it.templateId) : null;
                const rCol = it ? RARITY_META[it.rarity].color : '#6a442b';
                const active = it && selectedItem?.uid === it.uid;
                return (
                  <button
                    key={slot}
                    className={`equip-slot-btn ${it ? `rarity-${it.rarity} r-border-${it.rarity}` : ''} ${active ? 'selected' : ''}`}
                    onClick={() => it && setSelectedUid(it.uid)}
                  >
                    <span className="slot-tag">{SLOT_LABELS[slot]}</span>
                    {it && tpl ? (
                      <>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt={it.name} className="item-px-icon" />
                        <span className="slot-name" style={{ color: rCol }}>
                          {it.enhanceLevel > 0 ? `+${it.enhanceLevel} ` : ''}
                          {it.name}
                        </span>
                      </>
                    ) : (
                      <span className="slot-empty">未穿戴</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="sec-label row-between">
              <span>Minecraft 皮肤与外穿护甲</span>
              <span className="num-font" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                {skinSummary.isSlim ? 'Alex 3px' : 'Steve 4px'} · {skinSummary.isLegacy64x32 ? '64×32' : '64×64'}
              </span>
            </div>
            <div className="mc-skin-card">
              <div className="mc-skin-preview">
                <img src={renderer.assets.getIconUrl('student')} alt="3D角色皮肤" />
              </div>
              <div className="mc-skin-controls">
                <div className="mc-skin-btn-row">
                  <button
                    className={`mini-btn ${skinPrefs.preset === 'user_hoodie' ? 'accent' : ''}`}
                    onClick={() => void bridge.setMcSkinPreset('user_hoodie')}
                  >
                    经典卫衣皮肤
                  </button>
                  <button
                    className={`mini-btn ${skinPrefs.preset === 'academy' ? 'accent' : ''}`}
                    onClick={() => void bridge.setMcSkinPreset('academy')}
                  >
                    学院见习皮肤
                  </button>
                  <button
                    className={`mini-btn ${skinPrefs.preset === 'custom' ? 'accent' : ''}`}
                    onClick={() => skinInputRef.current?.click()}
                  >
                    导入 MC 皮肤(.png)
                  </button>
                  <input
                    ref={skinInputRef}
                    type="file"
                    accept="image/png"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void bridge.uploadCustomMcSkin(f);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="mc-skin-btn-row">
                  <button
                    className={`mini-btn ${!skinPrefs.hideOuterArmor ? 'accent' : ''}`}
                    onClick={() => bridge.setHideOuterArmor(!skinPrefs.hideOuterArmor)}
                  >
                    {skinPrefs.hideOuterArmor ? '外穿护甲：隐藏(纯皮肤)' : '外穿护甲：贴身显示'}
                  </button>
                  <button
                    className={`mini-btn ${skinPrefs.showOverlay ? 'accent' : ''}`}
                    onClick={() => bridge.setShowSkinOverlay(!skinPrefs.showOverlay)}
                  >
                    皮肤二层：{skinPrefs.showOverlay ? '开' : '关'}
                  </button>
                </div>
              </div>
            </div>

            <div className="sec-label row-between">
              <span>
                自由属性加点（剩余 <b className="gold-txt num-font">{p.statPoints}</b> 点）
              </span>
              {sim.sceneMode === 'town' && (
                <button className="mini-btn" onClick={() => bridge.respecStats()}>
                  免费洗点
                </button>
              )}
            </div>
            <div className="attr-list">
              {ATTRS.map((a) => (
                <div key={a.key} className="attr-row">
                  <div className="attr-info">
                    <b>{a.name}</b>
                    <small>{a.desc}</small>
                  </div>
                  <span className="attr-val">{p.allocated[a.key]}</span>
                  <div className="attr-btns">
                    <button
                      className="mini-btn accent"
                      disabled={p.statPoints < 1}
                      onClick={() => bridge.allocateStat(a.key, 1)}
                    >
                      +1
                    </button>
                    <button
                      className="mini-btn"
                      disabled={p.statPoints < 5}
                      onClick={() => bridge.allocateStat(a.key, 5)}
                    >
                      +5
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="sec-label">主动战技 [右键/1] 与终极奥义 [R]</div>
            <div className="skill-loadout-box">
              <div className="skill-row-group">
                {TACTICAL_SKILL_LIST.map((sk) => {
                  const active = (p.activeSkillId ?? 'starfall_cleave') === sk.id;
                  return (
                    <button
                      key={sk.id}
                      className={`skill-pick-btn ${active ? 'on' : ''}`}
                      onClick={() => bridge.setActiveSkill(sk.id)}
                      title={sk.desc}
                    >
                      <PxIcon bridge={bridge} name={sk.iconKey} size="xs" />
                      <span>{sk.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="skill-row-group">
                {ULTIMATE_SKILL_LIST.map((u) => {
                  const active = (p.activeUltimateId ?? 'astral_judgment') === u.id;
                  return (
                    <button
                      key={u.id}
                      className={`skill-pick-btn ult ${active ? 'on' : ''}`}
                      onClick={() => bridge.setActiveUltimate(u.id)}
                      title={u.desc}
                    >
                      <PxIcon bridge={bridge} name={u.iconKey} size="xs" />
                      <span>{u.name.split('·')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sec-label">实战汇总属性（V5 抗崩坏曲线）</div>
            <div className="stat-chips">
              <span>攻击 {Math.round(b.stats.damage)}</span>
              <span>生命 {Math.round(b.stats.maxHp)}</span>
              <span>攻速 {b.stats.attackSpeed.toFixed(2)}x</span>
              <span>暴击 {Math.round(b.stats.critChance * 100)}%</span>
              <span>暴伤 {Math.round(b.stats.critMult * 100)}%</span>
              <span title="双曲线递减护甲减伤，硬上限 65%">
                护甲 {Math.round(b.stats.armor)} ({Math.round(b.armorDrPreview * 100)}%)
              </span>
              <span title={`每秒吸血上限为最大生命的 12%（${b.leechCapPerSec}/秒）`}>
                吸血 {Math.round(b.stats.lifesteal * 100)}% ({b.leechCapPerSec}/s)
              </span>
              <span>移速 {Math.round(b.stats.moveSpeed)}</span>
            </div>

            {(b.activeSets.length > 0 || b.activeMechanics.length > 0 || b.overflowMechanics.length > 0) && (
              <div className="active-synergy-box">
                {b.activeSets.map((s) => (
                  <div key={s.setId} className="syn-row">
                    <PxIcon bridge={bridge} name="icon_ui_crest" size="xs" />
                    <span>
                      {s.name} ({s.count}/4) {s.activeTiers.length > 0 ? `已激活 ${s.activeTiers.join('/')}件套` : ''}
                    </span>
                  </div>
                ))}
                <div className="syn-cap-note">
                  核心机制位：{b.activeMechanics.length} / {MAX_ACTIVE_MECHANICS}（每枚均附带构筑代价）
                </div>
                {b.activeMechanics.map((m) => (
                  <div key={m} className="syn-row mech" title={MECHANIC_RUNES[m]?.tradeoffDesc}>
                    <PxIcon bridge={bridge} name="icon_rune" size="xs" />
                    <span>
                      {MECHANIC_RUNES[m]?.name}（{MECHANIC_RUNES[m]?.shortTag}）
                    </span>
                  </div>
                ))}
                {b.overflowMechanics.map((m) => (
                  <div key={m} className="syn-row overflow">
                    <PxIcon bridge={bridge} name="icon_ui_warn" size="xs" />
                    <span>超出 3 核上限未生效：{MECHANIC_RUNES[m]?.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT PAGE: Recessed Leather Bag Grid + Parchment Ledger Compare Card */}
          <div className="modal-pane right-pane">
            <div className="row-between bag-toolbar">
              <div className="filter-tabs">
                <button className={`ftab ${filterSlot === 'all' ? 'on' : ''}`} onClick={() => setFilterSlot('all')}>
                  全部({p.inventory.length})
                </button>
                {SLOTS.map((s) => (
                  <button
                    key={s}
                    className={`ftab ${filterSlot === s ? 'on' : ''}`}
                    onClick={() => setFilterSlot(s)}
                  >
                    {SLOT_LABELS[s]}
                  </button>
                ))}
              </div>
              <button className="mini-btn danger" onClick={() => bridge.salvageTrash('uncommon')}>
                一键分解白绿
              </button>
            </div>

            <div className="bag-grid">
              {filteredBag.length === 0 ? (
                <div className="empty-hint">行囊暂无该类装备，快去副本刷宝或炼金工坊锻造吧！</div>
              ) : (
                filteredBag.map((it) => {
                  const tpl = getItemTemplate(it.templateId);
                  const rCol = RARITY_META[it.rarity].color;
                  return (
                    <button
                      key={it.uid}
                      className={`bag-cell rarity-${it.rarity} r-border-${it.rarity} ${selectedItem?.uid === it.uid ? 'selected' : ''}`}
                      onClick={() => setSelectedUid(it.uid)}
                    >
                      <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt={it.name} className="item-px-icon" />
                      {it.enhanceLevel > 0 && <span className="enh-badge">+{it.enhanceLevel}</span>}
                      {it.locked && (
                        <span className="lock-badge">
                          <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />
                        </span>
                      )}
                      {it.socketCount > 0 && (
                        <span className="sock-dots">
                          {it.sockets.map((g, idx) => (
                            <i key={idx} className={`sdot ${g ? 'filled' : ''}`} />
                          ))}
                        </span>
                      )}
                      <span className="cell-name" style={{ color: rCol }}>
                        {it.name}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Item Detail + CP Diff Ledger Card */}
            {selectedItem && (
              <div className={`item-detail-card r-card-${selectedItem.rarity}`}>
                {(() => {
                  const tpl = getItemTemplate(selectedItem.templateId);
                  const rMeta = RARITY_META[selectedItem.rarity];
                  const statRows = formatItemSummaryStats(selectedItem);
                  const salv = getSalvageValue(selectedItem);
                  const setDef = tpl.setId ? ITEM_SETS[tpl.setId] : null;
                  return (
                    <>
                      <div className="idc-head">
                        <div className={`idc-icon-well r-border-${selectedItem.rarity}`}>
                          <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon lg" />
                        </div>
                        <div className="idc-title-wrap">
                          <div className={`idc-name r-ink-${selectedItem.rarity}`}>
                            <span className={`rarity-badge r-badge-${selectedItem.rarity}`}>{rMeta.name}</span>{' '}
                            {selectedItem.name}
                            {selectedItem.enhanceLevel > 0 ? ` +${selectedItem.enhanceLevel}` : ''}
                          </div>
                          <div className="idc-meta">
                            {SLOT_LABELS[selectedItem.slot]} · 需求 Lv.{tpl.reqLevel}
                            {setDef ? ` · 套装：${setDef.name}` : ''}
                          </div>
                        </div>
                        {delta && (
                          <div className={`cp-diff-pill ${delta.cpDelta >= 0 ? 'up' : 'down'}`}>
                            战力 {delta.cpDelta >= 0 ? `+${delta.cpDelta}` : delta.cpDelta}
                          </div>
                        )}
                      </div>

                      <div className="idc-stats">
                        {statRows.map((sr, i) => (
                          <span key={i} className={sr.isBase ? 'base-st' : 'affix-st'}>
                            {sr.label} {sr.valueText}
                          </span>
                        ))}
                      </div>

                      {selectedItem.legendaryTrait && (
                        <div className="idc-trait">
                          <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                          <span>
                            传说铭文 · {MECHANIC_RUNES[selectedItem.legendaryTrait].name}：
                            {MECHANIC_RUNES[selectedItem.legendaryTrait].desc}
                          </span>
                        </div>
                      )}

                      {selectedItem.socketCount > 0 && (
                        <div className="idc-sockets">
                          <span>孔位：</span>
                          {selectedItem.sockets.map((g, i) => (
                            <span key={i} className="sock-chip">
                              {g ? (
                                g.kind === 'rune' && g.runeId ? (
                                  <>
                                    <PxIcon bridge={bridge} name="icon_rune" size="xs" />
                                    {MECHANIC_RUNES[g.runeId].name}
                                  </>
                                ) : (
                                  <>
                                    <PxIcon bridge={bridge} name={GEM_SPECS[g.gemColor ?? 'red'].iconKey} size="xs" />
                                    Lv.{g.tier} {GEM_SPECS[g.gemColor ?? 'red'].name}
                                  </>
                                )
                              ) : (
                                '○ 空孔'
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {delta && Object.keys(delta.statDiffs).length > 0 && (
                        <div className="idc-diffs">
                          <span>换装对比：</span>
                          {Object.entries(delta.statDiffs).map(([k, v]) => {
                            if (v === undefined) return null;
                            const isPct =
                              k === 'attackSpeed' ||
                              k === 'critChance' ||
                              k === 'critMult' ||
                              k === 'lifesteal';
                            const txt = isPct
                              ? `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`
                              : `${v > 0 ? '+' : ''}${Math.round(v)}`;
                            return (
                              <span key={k} className={v > 0 ? 'diff-up' : 'diff-dn'}>
                                {statDisplayName(k)} {txt}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      <div className="idc-actions">
                        {!isSelectedEquipped ? (
                          <>
                            <button className="act-btn primary" onClick={() => bridge.equipItem(selectedItem.uid)}>
                              穿戴装备
                            </button>
                            <button className="act-btn" onClick={() => bridge.toggleLockItem(selectedItem.uid)}>
                              <PxIcon
                                bridge={bridge}
                                name={selectedItem.locked ? 'icon_ui_unlock' : 'icon_ui_lock'}
                                size="xs"
                              />
                              <span>{selectedItem.locked ? '解锁' : '锁定'}</span>
                            </button>
                            <button
                              className="act-btn danger"
                              disabled={Boolean(selectedItem.locked)}
                              onClick={() => bridge.salvageSingle(selectedItem.uid)}
                            >
                              分解 (+{salv.credits}币/{salv.enhanceStones}石)
                            </button>
                          </>
                        ) : (
                          <button className="act-btn primary" onClick={() => bridge.openModal('forge')}>
                            <PxIcon bridge={bridge} name="icon_ui_anvil" size="sm" />
                            <span>前往工坊强化 / 镶嵌</span>
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
