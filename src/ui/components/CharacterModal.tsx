import { ART_NAMES, swordTier } from '../../content/weapons/swordArts';
import React, { useRef, useState } from 'react';
import { formatGemAllBonuses, GEM_SPECS, MAX_ENHANCE_LEVEL } from '../../content/crafting/crafting';
import { BASE_HERO } from '../../content/hero';
import { ALL_EQUIP_SLOTS, getItemTemplate, getTierLabel, RARITY_META, SLOT_LABELS } from '../../content/items/items';
import { getAllMaterials } from '../../content/registry/actRegistry';
import {
  FIXED_SKILL_LIST,
  isFixedSkillUnlocked,
  isUltimateSkillUnlocked,
  ULTIMATE_SKILL_LIST,
} from '../../content/skills/skills';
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
  { key: 'log', name: '逻辑 LOG', desc: '攻击 +0.03% · 暴伤 +0.01%' },
  { key: 'foc', name: '专注 FOC', desc: '攻速 +0.015% · 暴击 +0.008% · 移速 +0.04' },
  { key: 'vit', name: '体力 VIT', desc: '生命 +0.1 · 防御 +0.015' },
  { key: 'ins', name: '灵感 INS', desc: '攻击 +0.01% · 暴伤 +0.035%' },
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
  const asBonusPct = Math.round((b.stats.attackSpeed - 1) * 100);
  const msBonusPct = Math.round((b.stats.moveSpeed / BASE_HERO.baseStats.moveSpeed - 1) * 100);

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_bag" size="md" />
            <span>见习生档案与六部位装备</span>
            <span className="mh-sub">
              <span className="mh-chip">
                <b className="num-font">Lv.{p.level}</b>
                <span className="num-font">
                  ({p.xp}/{xpRequiredForNextLevel(p.level)} XP)
                </span>
              </span>
              <span className="mh-chip">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                <span>战力</span>
                <b className="num-font">{b.combatPower}</b>
              </span>
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="modal-cols">
          {/* LEFT PAGE: 6-Slot Paperdoll + MC Skin + Attributes + Progressive Skills */}
          <div className="modal-pane left-pane">
            <div className="sec-label row-between">
              <span>当前穿戴（六部位全双属性 · 共 6 宝石孔）</span>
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

            <div className="sec-label">剑特技 · 仅在大厅切换</div>
            <div className="sword-art-grid">
              {ART_NAMES.map((name,i) => {
                const locked = i >= 2 || swordTier(p) < i + 1;
                const art = i === 1 ? 'dual' : 'flame';
                return <button key={name} className={'mini-btn ' + (!locked && p.swordArt === art ? 'accent' : '')}
                  disabled={locked || sim.state !== 'town' || art === p.swordArt}
                  onClick={() => bridge.equipArt(art)}>
                  {locked && <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />}
                  {name} {locked ? '· 未解锁' : p.swordArt === art ? '· 已装备' : '· 装备'}
                </button>;
              })}
            </div>
            <div className="rule-note">火焰附加 · 120° / 2.4 米，每秒点燃 25% 攻击，持续 3 秒。双刃剑舞 · 90° / 2 米，每击 70% 攻击，出手速度 +60%。进阶二阶剑解锁。</div>
            <div className="sec-label">固定技能 · 章节伤害 ×2.2 与冷却制大招</div>
            <div className="skill-loadout-box">
              <div className="skill-prog-list">
                {FIXED_SKILL_LIST.map((sk) => {
                  const unlocked = isFixedSkillUnlocked(p, sk.id);
                  return (
                    <div key={sk.id} className={`skill-prog-row ${unlocked ? 'unlocked' : 'locked'}`} title={sk.desc}>
                      <PxIcon bridge={bridge} name={unlocked ? sk.iconKey : 'icon_ui_lock'} size="xs" />
                      <div className="spr-body">
                        <div className="spr-top">
                          <b>
                            [{sk.keyLabel}] {sk.name}
                          </b>
                          <span className="num-font">CD {sk.cooldown}s</span>
                        </div>
                        <small>{unlocked ? sk.tag : `锁 · ${sk.unlockHint}`}</small>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="skill-row-group" style={{ marginTop: 6 }}>
                {ULTIMATE_SKILL_LIST.map((u) => {
                  const unlocked = isUltimateSkillUnlocked(p, u.id);
                  const active = unlocked && (p.activeUltimateId ?? 'astral_judgment') === u.id;
                  return (
                    <button
                      key={u.id}
                      className={`skill-pick-btn ult ${active ? 'on' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => bridge.setActiveUltimate(u.id)}
                      title={unlocked ? u.desc : `未解锁：${u.unlockHint}`}
                    >
                      <PxIcon bridge={bridge} name={unlocked ? u.iconKey : 'icon_ui_lock'} size="xs" />
                      <span>
                        {u.name}
                        {!unlocked ? '（未解锁）' : active ? ' [已装]' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sec-label">实战汇总属性（百分比封顶生效）</div>
            <div className="stat-chips">
              <span>攻击 {b.stats.damage.toFixed(1)}</span>
              <span>生命 {Math.round(b.stats.maxHp)}</span>
              <span>
                攻速 {(wpnDef.attacksPerSec * b.stats.attackSpeed * (b.weaponArchetype === 'sword' && p.swordArt === 'dual' ? 1.6 : 1)).toFixed(2)}/秒 (装备 +{asBonusPct}%/上限50%)
              </span>
              <span>
                暴击 {Math.round(b.stats.critChance * 100)}% (上限80%)
              </span>
              <span>暴伤 {Math.round(b.stats.critMult * 100)}%</span>
              <span>
                防御 {Math.round(b.stats.armor)} ({Math.round(b.armorDrPreview * 100)}%)
              </span>
              <span>
                移速 {Math.round(b.stats.moveSpeed)} (+{msBonusPct}%/上限50%)
              </span>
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
                        {getTierLabel(selectedItem.tier)}
                      </span>{' '}
                      {selectedItem.name} +{selectedItem.enhanceLevel}/{MAX_ENHANCE_LEVEL}
                    </div>
                    <div className="idc-meta">
                      {SLOT_LABELS[selectedItem.slot]} · 全八章八阶 · 1 宝石孔位（强化双属性齐涨）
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
                  {selectedItem.sockets.slice(0, 1).map((g, idx) => {
                    const spec = g ? GEM_SPECS[g.gemColor] : null;
                    return (
                      <span key={idx} className="sock-chip">
                        {g && spec
                          ? `宝石孔: Lv.${g.tier} ${spec.name}（${formatGemAllBonuses(g.gemColor, g.tier)}）`
                          : `宝石孔: 空（可找霍克镶嵌）`}
                      </span>
                    );
                  })}
                </div>

                <div className="rc-desc">{getItemTemplate(selectedItem.templateId).desc}</div>

                <div className="btn-row">
                  {!isSelectedEquipped && sim.sceneMode === 'town' && (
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
                          <span>找巴伦进阶</span>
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
                可在大厅【装备商 · 巴伦】处购入另外两种一阶初级武器，随时在此一键切换。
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
              分阶强化材料 · 强化碎片 · 进阶图纸库存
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
