import { LAB_FLOORS } from '../../content/dungeon/ch2Floors';
import React, { useState } from 'react';
import { GEM_SPECS, supplyOffers, POTION_LIMIT } from '../../content/crafting/crafting';
import { CH1_FLOORS, CH1_START_FLOORS } from '../../content/dungeon/ch1Floors';
import { PETS } from '../../content/pets';
import { getMainQuest, MAIN_QUESTS } from '../../content/quests/quests';
import { getActDef, getAllMaterials, getChaptersForAct } from '../../content/registry/actRegistry';
import { TITLES } from '../../content/titles';
import { isMainQuestReadyToClaim } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

// ==================== 1. ACADEMY SUPPLY SHOP (LINA: POTIONS & BASIC GEMS ONLY) ====================
export const ShopModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_shop" size="md" />
            <span>学院补给站 · 店主莉娜</span>
            <span className="mh-sub">
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                <b className="num-font">{p.credits}</b> 学分币
              </span>
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_potion" size="xs" />
                治疗药水 <b className="num-font">×{p.potions}</b>
              </span>
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="modal-single-scroll">
          <div className="rule-note" style={{ marginBottom: 12 }}>
            莉娜只出售治疗药水。第一章通关前每瓶 40 学分币，通关后每瓶 80 学分币。
          </div>
          <div className="recipe-grid">
            {supplyOffers(p.ch1MaxClearedFloor >= 8).map((o) => {
              const afford = p.credits >= o.creditsCost && p.potions < POTION_LIMIT;
              return (
                <div key={o.id} className="recipe-card">
                  <div className="rc-top">
                    <div className="rc-icon-well">
                      <img src={renderer.assets.getIconUrl(o.iconKey)} alt="" className="item-px-icon" />
                    </div>
                    <div>
                      <div className="rc-name">{o.name}</div>
                      <div className="rc-desc">{o.desc}</div>
                    </div>
                  </div>
                  <button
                    className={`act-btn ${afford ? 'primary' : ''}`}
                    disabled={!afford}
                    onClick={() => bridge.buyOffer(o.id)}
                  >
                    <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                    <span>{p.potions >= POTION_LIMIT ? '已达携带上限' : o.creditsCost + ' 学分币购买'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== 2. QUEST & STORY DIALOGUE (MENTOR ERWIN) ====================
export const QuestModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const activeQ = getMainQuest(p.activeMainQuestId);
  const ready = isMainQuestReadyToClaim(p);
  const allDone = p.completedQuests.length >= MAIN_QUESTS.length;
  const lines = activeQ ? (ready ? activeQ.completeDialogue : activeQ.introDialogue) : [];

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_scroll" size="md" />
            <span>导师艾尔文 · 学院主线卷宗</span>
            <span className="mh-sub">
              已完成 <b className="num-font">{p.completedQuests.length} / {MAIN_QUESTS.length}</b>
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="modal-cols">
          <div className="modal-pane left-pane">
            {!allDone && activeQ ? (
              <div className="quest-hero-card">
                <div className="qh-badge">
                  <PxIcon bridge={bridge} name={ready ? 'icon_ui_wax_seal' : 'icon_ui_scroll'} size="xs" />
                  <span>{ready ? '目标已达成，可盖印领奖！' : '进行中的主线委托'}</span>
                </div>
                <h3>{activeQ.title}</h3>
                <p className="qh-sum">{activeQ.summary}</p>
                <div className="dialogue-stack">
                  {lines.map((ln, idx) => (
                    <div key={idx} className="dlg-row">
                      <img src={renderer.assets.getIconUrl(ln.avatarKey)} alt="" className="pixel-avatar sm" />
                      <div>
                        <div className="dlg-speaker">{ln.speaker}</div>
                        <div className="dlg-txt">{ln.text}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="reward-preview">
                  <span>委托报酬：</span>
                  <span className="inline-pair">
                    <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                    {activeQ.rewards.credits} 币
                  </span>
                  <span>· +{activeQ.rewards.xp} XP</span>
                  {activeQ.rewards.petId && (
                    <span className="inline-pair">
                      · <PxIcon bridge={bridge} name="icon_ui_paw" size="xs" /> 橘座校猫跟班
                    </span>
                  )}
                  {activeQ.rewards.titleId && (
                    <span className="inline-pair">
                      · <PxIcon bridge={bridge} name="icon_ui_trophy" size="xs" /> 专属称号
                    </span>
                  )}
                </div>
                {ready ? (
                  <button className="act-btn primary big-forge" onClick={() => bridge.claimMainQuest()}>
                    <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="sm" />
                    <span>盖印交付并领取报酬</span>
                  </button>
                ) : (
                  <button className="act-btn primary" onClick={() => bridge.openModal('portal')}>
                    <PxIcon bridge={bridge} name="icon_ui_portal" size="sm" />
                    <span>前往章节入口</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="quest-hero-card grad">
                <div className="qh-badge">
                  <PxIcon bridge={bridge} name="icon_ui_crest" size="sm" />
                  <span>两章主线均已完成！</span>
                </div>
                <h3>旧书库与炼金实验楼</h3>
                <p className="qh-sum">
                  两章均可从已解锁的第 4 或第 8 层再次出发，收集对应阶的材料、碎片和图纸。
                </p>
              </div>
            )}
          </div>

          <div className="modal-pane right-pane">
            <div className="sec-label">循环外勤悬赏（仅产出少量学分币）</div>
            {([1,2] as const).map(chapter => {
              const kills = chapter === 1 ? p.bountyKills : p.labBountyKills;
              return <div key={chapter} className="bounty-card">
                <div className="bc-title">
                  <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
                  <span>{chapter === 1 ? '旧书库' : '炼金实验楼'} · 清剿异象</span>
                </div>
                <div className="bc-desc">每击败 30 只怪物可领取 {60*chapter} 学分币和 50 经验。</div>
                <div className="pity-track"><div className="pity-fill" style={{ width: Math.min(100,kills/30*100)+'%' }} /></div>
                <div className="row-between">
                  <b className="num-font">{kills} / 30</b>
                  <button className="mini-btn accent" disabled={kills < 30} onClick={() => bridge.claimBounty(chapter)}>领取报酬</button>
                </div>
              </div>;
            })}

            <div className="sec-label">主线进度</div>
            <div className="quest-timeline">
              {MAIN_QUESTS.map((q) => {
                const done = p.completedQuests.includes(q.id);
                const cur = q.id === p.activeMainQuestId && !done;
                return (
                  <div key={q.id} className={`qt-item ${done ? 'done' : cur ? 'cur' : ''}`}>
                    {done ? (
                      <PxIcon bridge={bridge} name="icon_ui_check" size="xs" />
                    ) : cur ? (
                      <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="xs" />
                    ) : (
                      <span className="num-font">○</span>
                    )}
                    <span>{q.title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PortalModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const [chapter, setChapter] = useState(p.enteredCh2 ? 2 : 1);
  const lab = chapter === 2;
  const unlockedStarts = lab ? p.ch2UnlockedStartFloors : p.ch1UnlockedStartFloors;
  const best = lab ? p.ch2MaxClearedFloor : p.ch1MaxClearedFloor;
  const [selectedStart, setSelectedStart] = useState<number>(unlockedStarts[unlockedStarts.length-1]);
  const floors = lab ? LAB_FLOORS : CH1_FLOORS;
  const actDef = getActDef(p.act);
  const chapters = getChaptersForAct(p.act);
  const current = chapters[chapter-1];

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_portal" size="md" />
            <span>章节入口阵 · {actDef.name}</span>
            <span className="mh-sub">
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                最高通关 <b className="num-font">第 {best} / 8 层</b>
              </span>
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_potion" size="xs" />
                治疗药水 <b className="num-font">×{p.potions}</b>
              </span>
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="modal-cols">
          <div className="modal-pane left-pane">
            <div className="sec-label">选择章节 · 第一幕</div>
            <div className="chapter-index">
              {chapters.slice(0,2).map(c => {
                const locked = c.index === 2 && p.ch1MaxClearedFloor < 8;
                return <button key={c.id} disabled={locked}
                  className={'chapter-btn ' + (locked ? 'locked' : c.index === chapter ? 'selected' : '')}
                  onClick={() => { setChapter(c.index); setSelectedStart(1); }}>
                  <div className="rc-icon-well">
                    <PxIcon bridge={bridge} name={locked ? 'icon_ui_lock' : c.index === 1 ? 'icon_ui_scroll' : 'icon_potion'} size="md" />
                  </div>
                  <div className="ch-meta"><b>{c.name}</b><small>{locked ? '击败古籍魔导书后开放' : c.subtitle}</small></div>
                  <span className="ch-clear-badge num-font">{locked ? '锁定' : (c.index === 1 ? p.ch1MaxClearedFloor : p.ch2MaxClearedFloor) + '/8层'}</span>
                </button>;
              })}
            </div>
            <div className="sealed-chapters">{[3,4,5,6,7,8].map(n =>
              <button key={n} disabled className="mini-btn">第 {n} 章 · 未开放</button>)}</div>
            <div className="sec-label" style={{ marginTop: 12 }}>楼层一览</div>
            <div className="floor-guide-list">
              {floors.map((fl) => (
                <div key={fl.floor} className={`fgl-row ${fl.floor <= best ? 'cleared' : ''}`}>
                  <b className="num-font">F{fl.floor}</b>
                  <span>{fl.name.split('·')[1]?.trim() ?? fl.name}</span>
                  <small>
                    {fl.isMiniBossFloor
                      ? '小Boss·碎片·撤离/存档点'
                      : fl.isBossFloor
                        ? '大Boss·图纸·撤离/存档点'
                        : '走廊推进'}
                  </small>
                </div>
              ))}
            </div>
          </div>

          <div className="modal-pane right-pane">
            <div className="portal-detail">
              <div className="pd-top">
                <div className="forge-icon-aura">
                  <PxIcon bridge={bridge} name={lab ? 'icon_potion' : 'icon_ui_scroll'} size="lg" />
                </div>
                <div>
                  <h3>{current.name}</h3>
                  <div className="pd-boss inline-pair">
                    <PxIcon bridge={bridge} name="icon_ui_crown" size="xs" />
                    <span>第 4 层：{current.miniBossName} ｜ 第 8 层：{current.bossName}</span>
                  </div>
                  <div className="pd-quote">{current.bossIntroLine}</div>
                </div>
              </div>

              <div className="sec-label">选择出发起点层（第 1 层默认 · 第 4 / 8 层通关解锁）</div>
              <div className="start-floor-grid">
                {CH1_START_FLOORS.map((sf) => {
                  const unlocked = unlockedStarts.includes(sf);
                  const active = selectedStart === sf;
                  return (
                    <button
                      key={sf}
                      className={`start-floor-btn ${active ? 'on' : ''} ${!unlocked ? 'locked' : ''}`}
                      disabled={!unlocked}
                      onClick={() => setSelectedStart(sf)}
                    >
                      <div className="sfb-top">
                        {!unlocked && <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />}
                        <b className="num-font">第 {sf} 层起点</b>
                      </div>
                      <small>{floors[sf-1].name.split('·')[1]}{unlocked ? '' : ' · 通关解锁'}</small>
                    </button>
                  );
                })}
              </div>

              <div className="drop-info-box">
                <b>存档点与撤离规则</b>
                <ul>
                  <li>{current.dropSummary}。直达首领掉落与正常推进相同。</li>
                  <li>存档点与撤离点设在【第 4 层】与【第 8 层】：打通后可安全撤离带走 100% 收获，回大厅后可直达第 4 层或第 8 层。</li>
                  <li>途中阵亡将损失本趟一半（50%）收获（含学分币、材料、碎片图纸与掉落宝石）。</li>
                </ul>
              </div>

              <button
                className="act-btn primary big-forge sheen-btn"
                onClick={() => bridge.startOldLibrary(selectedStart, chapter)}
              >
                <span className="btn-sheen" />
                <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
                <span>从第 {selectedStart} 层进入{lab ? '炼金实验楼' : '旧书库'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== 4. PETS & ACHIEVEMENT TITLES ====================
export const PetsTitlesModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const [tab, setTab] = useState<'pets' | 'titles'>('pets');

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name={tab === 'pets' ? 'icon_ui_paw' : 'icon_ui_trophy'} size="md" />
            <span>随行宠物与荣誉称号</span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'pets' ? 'on' : ''}`} onClick={() => setTab('pets')}>
              宠物跟班 ({p.unlockedPets.length}/{PETS.length})
            </button>
            <button className={`tab-pill ${tab === 'titles' ? 'on' : ''}`} onClick={() => setTab('titles')}>
              头顶称号 ({p.unlockedTitles.length}/{TITLES.length})
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="modal-single-scroll">
          {tab === 'pets' ? (
            <div className="recipe-grid">
              {PETS.map((pet) => {
                const owned = p.unlockedPets.includes(pet.id);
                const active = p.activePetId === pet.id;
                return (
                  <div key={pet.id} className={`recipe-card ${active ? 'selected-card' : ''}`}>
                    <div className="rc-top">
                      <div className="rc-icon-well">
                        <img src={renderer.assets.getIconUrl(pet.spriteKey)} alt="" className="item-px-icon lg" />
                      </div>
                      <div>
                        <div className="rc-name">{pet.name}</div>
                        <div className="rc-desc">{pet.desc}</div>
                      </div>
                    </div>
                    {owned ? (
                      <button
                        className={`act-btn ${active ? '' : 'primary'}`}
                        disabled={active}
                        onClick={() => bridge.setActivePet(pet.id)}
                      >
                        {active ? (
                          <>
                            <PxIcon bridge={bridge} name="icon_ui_check" size="xs" />
                            <span>当前随行中</span>
                          </>
                        ) : (
                          '切换出战'
                        )}
                      </button>
                    ) : pet.shopCost ? (
                      <button className="act-btn primary" onClick={() => bridge.adoptPet(pet.id)}>
                        <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                        <span>
                          {pet.shopCost} 币领养 ({pet.unlockHint})
                        </span>
                      </button>
                    ) : (
                      <div className="lock-hint">
                        <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />
                        <span>{pet.unlockHint}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="recipe-grid">
              {TITLES.map((t) => {
                const owned = p.unlockedTitles.includes(t.id);
                const active = p.activeTitleId === t.id;
                return (
                  <div key={t.id} className={`recipe-card ${!owned ? 'locked' : active ? 'selected-card' : ''}`}>
                    <div className="row-between">
                      <span
                        className="sock-chip"
                        style={{ color: t.color, fontSize: 12, fontWeight: 900, padding: '3px 8px' }}
                      >
                        【{t.name}】
                      </span>
                      <PxIcon bridge={bridge} name={owned ? 'icon_ui_check' : 'icon_ui_lock'} size="xs" />
                    </div>
                    <div className="rc-desc">{t.desc}</div>
                    <div className="pet-aura">解锁条件：{t.conditionDesc}</div>
                    {owned && (
                      <button
                        className={`act-btn ${active ? '' : 'primary'}`}
                        disabled={active}
                        onClick={() => bridge.setActiveTitle(t.id)}
                      >
                        {active ? '头顶佩戴中' : '佩戴展示'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== 5. SEALED SOUTH GATE (LOCKED IN CHAPTER 1 BENCHMARK) ====================
export const TowerPreviewModal: React.FC<Props> = ({ bridge }) => {
  const { renderer } = bridge;
  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box narrow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_tower" size="md" />
            <span>封印之门 · 后续章节</span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="modal-single-scroll center-card">
          <div className="forge-icon-aura">
            <img src={renderer.assets.getIconUrl('portal_tower')} alt="" className="item-px-icon xl" />
          </div>
          <h3 className="inline-pair">
            <PxIcon bridge={bridge} name="icon_ui_lock" size="md" />
            <span>暂未开放</span>
          </h3>
          <p>
            第三至第八章尚未开放。前往北方入口可选择旧书库和炼金实验楼。
          </p>
          <button className="act-btn primary" onClick={() => bridge.closeModal()}>
            返回学院广场
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 6. SAVE BACKUP / IMPORT / SETTINGS ====================
export const SaveSettingsModal: React.FC<Props> = ({ bridge }) => {
  const { save } = bridge;
  const [importTxt, setImportTxt] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const copyCode = () => {
    const code = save.exportCode();
    void navigator.clipboard?.writeText(code).then(
      () => bridge.showToast('存档码已复制到剪贴板！换设备直接粘贴导入即可。', true),
      () => bridge.showToast('复制失败，请使用下方下载 JSON 文件备份。', false)
    );
  };

  const downloadJson = () => {
    const blob = new Blob([save.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `starlight_v7_${save.profile.ch1MaxClearedFloor}_${save.profile.ch2MaxClearedFloor}.json`;
    a.click();
    URL.revokeObjectURL(url);
    bridge.showToast('已下载本地 JSON 存档备份！', true);
  };

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box narrow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_gear" size="md" />
            <span>卷宗存档与系统设置</span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="modal-single-scroll settings-body">
          <div className="sec-label">声音与音量调节（BGM / 音效）</div>
          <div className="audio-slider-box">
            <div className="vol-row">
              <span className="vol-lbl inline-pair">
                <PxIcon bridge={bridge} name={bridge.audio.bgmEnabled ? 'icon_ui_music' : 'icon_ui_mute'} size="xs" />
                <span>背景音乐</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={bridge.audio.bgmEnabled ? Math.round(bridge.audio.bgmVolume * 100) : 0}
                onChange={(e) => bridge.setBgmVolume(Number(e.target.value) / 100)}
                className="parch-range"
              />
              <span className="vol-pct num-font">
                {bridge.audio.bgmEnabled ? `${Math.round(bridge.audio.bgmVolume * 100)}%` : '静音'}
              </span>
            </div>
            <div className="vol-row">
              <span className="vol-lbl inline-pair">
                <PxIcon bridge={bridge} name={bridge.audio.muted ? 'icon_ui_mute' : 'icon_ui_sword'} size="xs" />
                <span>战斗音效</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={bridge.audio.muted ? 0 : Math.round(bridge.audio.sfxVolume * 100)}
                onChange={(e) => bridge.setSfxVolume(Number(e.target.value) / 100)}
                className="parch-range"
              />
              <span className="vol-pct num-font">
                {bridge.audio.muted ? '静音' : `${Math.round(bridge.audio.sfxVolume * 100)}%`}
              </span>
              <button
                className="mini-btn"
                onClick={() => {
                  bridge.audio.init();
                  bridge.audio.play('loot_rare');
                }}
              >
                试听
              </button>
            </div>
          </div>

          <div className="sec-label">镜头与 3D 清晰度</div>
          <div className="audio-slider-box">
            <div className="vol-row">
              <span className="vol-lbl inline-pair">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                <span>视野大小</span>
              </span>
              <input
                type="range"
                min={70}
                max={130}
                step={5}
                value={Math.round(bridge.renderer.cameraViewSize * 100)}
                onChange={(e) => bridge.setCameraViewSize(Number(e.target.value) / 100)}
                className="parch-range"
              />
              <span className="vol-pct num-font">{Math.round(bridge.renderer.cameraViewSize * 100)}%</span>
              <button className="mini-btn" onClick={() => bridge.setCameraViewSize(1.0)}>
                默认
              </button>
            </div>
            <div className="vol-row" style={{ marginTop: 6 }}>
              <span className="vol-lbl inline-pair">
                <PxIcon bridge={bridge} name="icon_ui_gear" size="xs" />
                <span>3D 清晰度</span>
              </span>
              <div className="view-preset-row" style={{ flex: 1, marginTop: 0 }}>
                {(
                  [
                    { label: '1.0× 流畅', val: 1.0 },
                    { label: '1.25× 推荐', val: 1.25 },
                    { label: '1.5× 锐利', val: 1.5 },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    className={`mini-btn ${Math.abs(bridge.renderer.renderDpr - opt.val) < 0.05 ? 'accent' : ''}`}
                    onClick={() => bridge.setRenderDpr(opt.val)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="sec-label">跨设备存档备份（v7 存档）</div>
          <div className="btn-row">
            <button className="act-btn primary" onClick={copyCode}>
              <PxIcon bridge={bridge} name="icon_ui_scroll" size="xs" />
              <span>复制存档码</span>
            </button>
            <button className="act-btn" onClick={downloadJson}>
              <PxIcon bridge={bridge} name="icon_ui_save" size="xs" />
              <span>下载 JSON 备份</span>
            </button>
          </div>
          <textarea
            className="save-textarea"
            rows={3}
            placeholder="粘贴 SLAC7: 存档码或 JSON 内容后点击导入..."
            value={importTxt}
            onChange={(e) => setImportTxt(e.target.value)}
          />
          <button
            className="act-btn primary"
            disabled={!importTxt.trim()}
            onClick={() => bridge.importSaveText(importTxt)}
          >
            导入存档并覆盖当前进度
          </button>

          <div className="sec-label">操作与显示</div>
          <div className="btn-row">
            <button className="act-btn" onClick={() => bridge.toggleTouchPreview()}>
              <PxIcon bridge={bridge} name="icon_ui_portal" size="xs" />
              <span>虚拟横屏手柄：{bridge.forceTouchPreview ? '已强制开启' : '自动检测'}</span>
            </button>
            <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="xs" />
              <span>切换全屏横屏</span>
            </button>
          </div>

          {bridge.input.isDesktopEdge && (
            <details className="drop-info-box edge-gesture-help">
              <summary>Edge 右键划动误触返回或关页？</summary>
              <p>副本中按住右键会临时锁定指针，松开即可恢复。也可以按 1 或 Shift 释放星辉冲击。</p>
              <p>若仍触发浏览器手势，在 Edge 地址栏打开下方设置页，找到“禁用这些站点的鼠标手势”，点“添加站点”，填入本游戏网址。</p>
              <label>设置页<input readOnly onFocus={e => e.currentTarget.select()} value="edge://settings/mouseGesture" /></label>
              <label>游戏网址<input readOnly onFocus={e => e.currentTarget.select()} value={location.origin + location.pathname} /></label>
            </details>
          )}

          <div className="sec-label">危险区域</div>
          {!confirmReset ? (
            <button className="act-btn danger" onClick={() => setConfirmReset(true)}>
              <PxIcon bridge={bridge} name="icon_ui_warn" size="xs" />
              <span>重置档案（重选初始武器从第 1 层重来）</span>
            </button>
          ) : (
            <div className="btn-row">
              <button className="act-btn danger" onClick={() => bridge.resetSaveHard()}>
                确认彻底重置！
              </button>
              <button className="act-btn" onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </div>
          )}

          <div className="mat-summary-tiny">
            累计击杀：{save.profile.stats.totalKills} · 小Boss击杀：{save.profile.stats.miniBossKills} · 大Boss击杀：
            {save.profile.stats.bossKills} · 进阶次数：{save.profile.stats.advancesDone}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== 7. DUNGEON SETTLEMENT OVERLAY (50% LOSS ON DEATH) ====================
export const SettlementOverlay: React.FC<Props> = ({ bridge }) => {
  const st = bridge.settlement;
  if (!st) return null;
  const { outcome, loot } = st;
  const allMaterials = getAllMaterials();
  const isWin = outcome === 'victory';
  const isExtract = outcome === 'extracted';

  return (
    <div className="modal-backdrop">
      <div className="modal-box narrow-modal settlement-box">
        <div className={`settle-banner ${outcome}`}>
          <PxIcon
            bridge={bridge}
            name={isWin ? 'icon_ui_trophy' : isExtract ? 'icon_ui_door' : 'icon_ui_warn'}
            size="md"
          />
          <span>
            {isWin
              ? (loot.chapterIndex === 2 ? '第二章通关！母液核心已击破' : '第一章通关！炼金实验楼已开放')
              : isExtract
                ? '安全撤离成功！100% 收获已带回'
                : '重伤撤退 · 损失本趟一半（50%）收获'}
          </span>
        </div>

        <div className="modal-single-scroll settle-body">
          {outcome === 'defeat' && loot.fatalHit && (
            <div className="settle-spire-bar">
              <b>致命一击 · {loot.fatalHit.source}</b>
              <span className="num-font">受到 {loot.fatalHit.damage} 点伤害</span>
            </div>
          )}
          <div className="settle-spire-bar">
            <span>
              本趟路径：<b className="num-font">第 {loot.startFloor} 层 → 第 {loot.reachedFloor} 层</b>
            </span>
            <span>
              本趟打通层数：<b className="num-font">{loot.floorsCleared} 层</b>
            </span>
          </div>

          {loot.newlyUnlockedStartFloors.length > 0 && (
            <div className="breakthrough-alert ready" style={{ marginBottom: 10 }}>
              <PxIcon bridge={bridge} name="icon_ui_star" size="sm" />
              <div>
                <b>解锁全新起点层！</b>
                <div>
                  下次可直接从{' '}
                  {loot.newlyUnlockedStartFloors.map((f) => `第 ${f} 层`).join('、')} 出发！
                </div>
              </div>
            </div>
          )}

          <div className="settle-grid">
            <div className="sg-card">
              <small>击败怪物</small>
              <b className="num-font">{loot.kills}</b>
            </div>
            <div className="sg-card">
              <small>获得经验</small>
              <b className="num-font">
                +{loot.xpGained} XP {loot.levelsGained > 0 ? `(升${loot.levelsGained}级!)` : ''}
              </b>
            </div>
            <div className="sg-card">
              <small>入账学分币</small>
              <b className="gold-txt num-font">+{loot.creditsCollected - loot.lostCredits}</b>
              {loot.lostCredits > 0 && <em className="loss-tag">死亡遗失 -{loot.lostCredits}</em>}
            </div>
            <div className="sg-card">
              <small>首领斩获</small>
              <b className="num-font">
                {loot.bossDefeated ? '大Boss已破' : loot.miniBossDefeated ? '小Boss已破' : '常规推进'}
              </b>
            </div>
          </div>

          {Object.keys(loot.materialsCollected).length > 0 && (
            <div className="settle-mats">
              <b>材料 / 碎片 / 图纸结算：</b>
              {Object.entries(loot.materialsCollected).map(([mid, qty]) => {
                const lost = loot.lostMaterials[mid] ?? 0;
                return (
                  <span key={mid} className="mat-chip">
                    {allMaterials[mid]?.name ?? mid} +{qty - lost}
                    {lost > 0 ? <em className="loss-tag"> (-{lost})</em> : null}
                  </span>
                );
              })}
            </div>
          )}

          {loot.gemsCollected.length > 0 && (
            <div className="settle-mats">
              <b>掉落宝石结算：</b>
              {loot.gemsCollected.slice(0, loot.gemsCollected.length - loot.lostGems.length).map((g, idx) => (
                <span key={`kept_${idx}`} className="mat-chip" style={{ borderColor: GEM_SPECS[g.color].hex }}>
                  Lv.{g.tier} {GEM_SPECS[g.color].name}
                </span>
              ))}
              {loot.lostGems.length > 0 && (
                <em className="loss-tag">死亡遗失 {loot.lostGems.length} 颗宝石</em>
              )}
            </div>
          )}

          {outcome === 'defeat' && (
            <div className="rule-note">
              阵亡将损失本趟收获的一半（50%）学分币、材料、碎片图纸与宝石。建议先找霍克强化镶嵌、在第 4 / 8 层存档撤离点见好就收！
            </div>
          )}

          <div className="btn-row center-btns">
            <button className="act-btn primary" onClick={() => bridge.enterAcademyTown()}>
              <PxIcon bridge={bridge} name="icon_ui_crest" size="sm" />
              <span>返回学院整备强化</span>
            </button>
            <button className="act-btn" onClick={() => bridge.startOldLibrary(loot.startFloor, loot.chapterIndex)}>
              <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
              <span>从第 {loot.startFloor} 层再探</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
