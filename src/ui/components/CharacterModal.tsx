import React, { useRef, useState } from 'react';
import { GEM_SPECS, MAX_ENHANCE_LEVEL } from '../../content/crafting/crafting';
import { ALL_EQUIP_SLOTS, getItemTemplate, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getAllMaterials } from '../../content/registry/actRegistry';
import { TACTICAL_SKILL_LIST, ULTIMATE_SKILL_LIST } from '../../content/skills/skills';
import { resolveWeaponAttackDef } from '../../content/weapons/attackDefs';
import { formatItemSummaryStats, previewEquipDelta } from '../../sim/rpg/buildCalculator';
import { xpRequiredForNextLevel } from '../../sim/rpg/progression';
import { AttributeKey, ItemInstance } from '../../sim/rpg/types';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const ATTRS: Array<{ key: AttributeKey; name: string; desc: string }> = [
  { key: 'log', name: '逻辑 LOG', desc: '+攻% / 暴伤' },
  { key: 'foc', name: '专注 FOC', desc: '+攻速 / 暴击 / 移速' },
  { key: 'vit', name: '体力 VIT', desc: '+生命 / 护甲值' },
  { key: 'ins', name: '灵感 INS', desc: '+攻% / 闪避冷却' },
];

export const CharacterModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const b = sim.build;
  const allMaterials = getAllMaterials();
  const [selectedUid, setSelectedUid] = useState<string | null>(p.equipped.weapon?.uid ?? p.inventory[0]?.uid ?? null);
  const skinInputRef = useRef<HTMLInputElement | null>(null);
  const skinPrefs = renderer.mcSkinPrefs;
  const skinSummary = renderer.getSkinSummary();

  const equippedList = ALL_EQUIP_SLOTS.map((s) => p.equipped[s]).filter((x): x is ItemInstance => Boolean(x));
  const selectedItem =
    equippedList.find((i) => i.uid === selectedUid) ??
    p.inventory.find((i) => i.uid === selectedUid) ??
    p.equipped.weapon ??
    null;

  const isSelectedEquipped = Boolean(selectedItem && p.equipped[selectedItem.slot]?.uid === selectedItem.uid);
  const delta = selectedItem && !isSelectedEquipped ? previewEquipDelta(p, selectedItem) : null;
  const wpnDef = resolveWeaponAttackDef(b.weaponArchetype);

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_bag" size="md" />
            <span>见习生档案与六部位装备</span>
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
          {/* LEFT PAGE: 6-Slot Paperdoll + MC Skin + Attributes + Skills */}
          <div className="modal-pane left-pane">
            <div className="sec-label row-between">
              <span>当前穿戴（六部位：武/头/胸/腿/靴/饰）</span>
              <span className="outfit-status-pill">
                <PxIcon bridge={bridge} name="icon_ui_crest" size="xs" />
                <span>{b.visualLoadout.outfitLabel}</span>
              </span>
            </div>
            <div className="paperdoll-grid">
              {ALL_EQUIP_SLOTS.map((slot) => {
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
                          +{it.enhanceLevel} {it.name}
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

            <div className="sec-label">主动战技 [Shift/1/右键] 与终极奥义 [T]</div>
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

            <div className="sec-label">实战汇总属性</div>
            <div className="stat-chips">
              <span>攻击 {Math.round(b.stats.damage)}</span>
              <span>生命 {Math.round(b.stats.maxHp)}</span>
              <span>攻速 {(wpnDef.attacksPerSec * b.stats.attackSpeed).toFixed(2)}/秒</span>
              <span>暴击 {Math.round(b.stats.critChance * 100)}%</span>
              <span>暴伤 {Math.round(b.stats.critMult * 100)}%</span>
              <span>
                护甲 {Math.round(b.stats.armor)} ({Math.round(b.armorDrPreview * 100)}%)
              </span>
              <span>移速 {Math.round(b.stats.moveSpeed)}</span>
            </div>
          </div>

          {/* RIGHT PAGE: Selected Equipment Details + Alternate Owned Weapon Lines + Material/Shard/Blueprint Pouch */}
          <div className="modal-pane right-pane">
            {selectedItem && (
              <div className={`item-detail-card r-card-${selectedItem.rarity}`}>
                <div className="idc-head">
                  <div className={`idc-icon-well r-border-${selectedItem.rarity}`}>
                    <img
                      src={renderer.assets.getIconUrl(getItemTemplate(selectedItem.templateId).iconKey)}
                      alt=""
                      className="item-px-icon lg"
                    />
                  </div>
                  <div className="idc-title-wrap">
                    <div className={`idc-name r-ink-${selectedItem.rarity}`}>
                      <span className={`rarity-badge r-badge-${selectedItem.rarity}`}>
                        {RARITY_META[selectedItem.rarity].name}
                      </span>{' '}
                      {selectedItem.name} +{selectedItem.enhanceLevel}/{MAX_ENHANCE_LEVEL}
                    </div>
                    <div className="idc-meta">
                      {SLOT_LABELS[selectedItem.slot]} · {selectedItem.socketCount} 宝石孔位（无随机词条）
                    </div>
                  </div>
                  {delta && (
                    <span className={`cp-diff-pill ${delta.cpDelta >= 0 ? 'up' : 'down'}`}>
                      {delta.cpDelta >= 0 ? `+${delta.cpDelta} 战力` : `${delta.cpDelta} 战力`}
                    </span>
                  )}
                </div>

                <div className="idc-stats">
                  {formatItemSummaryStats(selectedItem).map((s, idx) => (
                    <span key={idx} className={s.isBase ? 'base-st' : 'affix-st'}>
                      {s.label} {s.valueText}
                    </span>
                  ))}
                </div>

                <div className="idc-sockets">
                  {selectedItem.sockets.map((g, idx) => {
                    const spec = g ? GEM_SPECS[g.gemColor] : null;
                    return (
                      <span key={idx} className="sock-chip">
                        {g && spec ? `孔${idx + 1}: Lv.${g.tier} ${spec.name}` : `孔${idx + 1}: 空`}
                      </span>
                    );
                  })}
                </div>

                <div className="rc-desc">{getItemTemplate(selectedItem.templateId).desc}</div>

                <div className="btn-row">
                  {!isSelectedEquipped && (
                    <button className="act-btn primary" onClick={() => bridge.equipItem(selectedItem.uid)}>
                      <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
                      <span>切换装备</span>
                    </button>
                  )}
                  {sim.sceneMode === 'town' && (
                    <>
                      <button className="act-btn" onClick={() => bridge.openModal('forge')}>
                        <PxIcon bridge={bridge} name="icon_ui_anvil" size="xs" />
                        <span>找霍克强化/镶嵌</span>
                      </button>
                      {selectedItem.enhanceLevel >= MAX_ENHANCE_LEVEL && (
                        <button className="act-btn primary" onClick={() => bridge.openModal('gear_shop')}>
                          <PxIcon bridge={bridge} name="icon_ui_crown" size="xs" />
                          <span>找巴伦进阶二阶</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="sec-label" style={{ marginTop: 12 }}>
              备用武器线（{p.inventory.length} 件 · 剑/枪/法杖独立成长）
            </div>
            {p.inventory.length === 0 ? (
              <div className="empty-hint">
                可在大厅【换装商 · 巴伦】处购入另外两种一阶初级武器，随时在此一键切换。
              </div>
            ) : (
              <div className="gear-list" style={{ maxHeight: 150 }}>
                {p.inventory.map((it) => {
                  const tpl = getItemTemplate(it.templateId);
                  const isSel = selectedItem?.uid === it.uid;
                  return (
                    <button
                      key={it.uid}
                      className={`gear-row-btn r-card-${it.rarity} ${isSel ? 'selected' : ''}`}
                      onClick={() => setSelectedUid(it.uid)}
                    >
                      <div className={`rc-icon-well r-border-${it.rarity}`}>
                        <img src={renderer.assets.getIconUrl(tpl.iconKey)} alt="" className="item-px-icon sm" />
                      </div>
                      <div className="gr-info">
                        <span>
                          {it.name} +{it.enhanceLevel}
                        </span>
                        <small>{SLOT_LABELS[it.slot]} · 点击查看并切换</small>
                      </div>
                      <span className="mini-btn accent">切武器</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="sec-label" style={{ marginTop: 12 }}>
              第一章强化材料 · 强化碎片 · 进阶图纸库存
            </div>
            <div className="mat-wallet-bar">
              {Object.values(allMaterials).map((m) => (
                <span key={m.id} className="mat-chip" title={m.desc}>
                  <img src={renderer.assets.getIconUrl(m.iconKey)} alt="" className="mini-px" />
                  {m.name}: <b className="num-font">{p.materials[m.id] ?? 0}</b>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
