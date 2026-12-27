import React, { useState } from 'react';
import { getActDef, getAllMaterials, getChaptersForAct } from '../../content/registry/actRegistry';
import { SHOP_OFFERS } from '../../content/crafting/crafting';
import { PETS } from '../../content/pets';
import { getMainQuest, MAIN_QUESTS } from '../../content/quests/quests';
import { getAbyssScaling } from '../../content/spire/spireEvents';
import { TITLES } from '../../content/titles';
import { Difficulty } from '../../sim/core/types';
import { getHighestClearedChapter } from '../../sim/rpg/blacksmith';
import { isChapterCleared, isMainQuestReadyToClaim } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

// ==================== 1. ACADEMY SUPPLY SHOP ====================
export const ShopModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const maxCh = getHighestClearedChapter(p);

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
                活力剂 <b className="num-font">×{p.potions}</b>
              </span>
            </span>
          </div>
          <div className="mh-actions">
            <button className="mini-btn danger" onClick={() => bridge.salvageTrash('uncommon')}>
              一键分解白绿装
            </button>
            <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
              ✕
            </button>
          </div>
        </div>
        <div className="modal-single-scroll">
          <div className="recipe-grid">
            {SHOP_OFFERS.map((o) => {
              const locked = maxCh < o.unlockChapterCleared;
              const afford = p.credits >= o.creditsCost;
              return (
                <div key={o.id} className={`recipe-card ${locked ? 'locked' : ''}`}>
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
                    className={`act-btn ${!locked && afford ? 'primary' : ''}`}
                    disabled={locked || !afford}
                    onClick={() => bridge.buyOffer(o.id)}
                  >
                    {locked ? (
                      <>
                        <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />
                        <span>通关第 {o.unlockChapterCleared} 章开放</span>
                      </>
                    ) : (
                      <>
                        <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                        <span>{o.creditsCost} 学分币购买</span>
                      </>
                    )}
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

// ==================== 2. QUEST & STORY DIALOGUE ====================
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
            <span>导师艾尔文 · 主线卷宗与悬赏</span>
            <span className="mh-sub">
              已完成主线 <b className="num-font">{p.completedQuests.length} / {MAIN_QUESTS.length}</b>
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
                  {activeQ.rewards.runeId && (
                    <span className="inline-pair">
                      · <PxIcon bridge={bridge} name="icon_rune" size="xs" /> 机制符文石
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
                    <span>盖印交付主线并领取报酬</span>
                  </button>
                ) : (
                  <button className="act-btn primary" onClick={() => bridge.openModal('portal')}>
                    <PxIcon bridge={bridge} name="icon_ui_portal" size="sm" />
                    <span>前往试炼传送阵推进主线</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="quest-hero-card grad">
                <div className="qh-badge">
                  <PxIcon bridge={bridge} name="icon_ui_crest" size="sm" />
                  <span>第一幕已圆满毕业！</span>
                </div>
                <h3>【星辉荣誉毕业生】</h3>
                <p className="qh-sum">
                  你已征服星辉魔导学院全部四大章节，获得【第 99 号异象大厦】推荐函！可前往广场东侧封印门查看第二幕前瞻，或继续挑战噩梦难度凑齐毕业传说神装。
                </p>
                <button className="act-btn primary" onClick={() => bridge.openModal('tower_preview')}>
                  <PxIcon bridge={bridge} name="icon_ui_tower" size="sm" />
                  <span>查看第二幕 · 第 99 号异象大厦</span>
                </button>
              </div>
            )}
          </div>

          <div className="modal-pane right-pane">
            <div className="sec-label">循环外勤悬赏（硬核攒币与强化石好帮手）</div>
            <div className="bounty-card">
              <div className="bc-title">
                <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
                <span>清剿校园异象构装体</span>
              </div>
              <div className="bc-desc">累计在任意试炼击败 30 只异象怪物即可反复领取学分币与强化石！</div>
              <div className="pity-track">
                <div className="pity-fill" style={{ width: `${Math.min(100, (p.bountyKills / 30) * 100)}%` }} />
              </div>
              <div className="row-between">
                <span>
                  悬赏进度：<b className="num-font">{p.bountyKills} / 30</b>
                </span>
                <button
                  className={`mini-btn ${p.bountyKills >= 30 ? 'accent' : ''}`}
                  disabled={p.bountyKills < 30}
                  onClick={() => bridge.claimBounty()}
                >
                  领取悬赏报酬
                </button>
              </div>
            </div>

            <div className="sec-label">第一幕主线卷宗总览</div>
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

// ==================== 3. TRIAL PORTAL (CHAPTER & DIFFICULTY SELECTOR) ====================
export const PortalModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const p = sim.profile;
  const cp = sim.build.combatPower;
  const [mode, setMode] = useState<'chapters' | 'abyss'>('chapters');
  const [selectedCh, setSelectedCh] = useState<number>(Math.min(4, getHighestClearedChapter(p) + 1));
  const [diff, setDiff] = useState<Difficulty>('normal');
  const maxAbyssSelectable = Math.max(1, (p.abyssBestTier ?? 0) + 1);
  const [abyssTier, setAbyssTier] = useState<number>(maxAbyssSelectable);

  const actDef = getActDef(p.act);
  const chapters = getChaptersForAct(p.act);
  const ch = chapters.find((c) => c.index === selectedCh) ?? chapters[0];
  const chUnlocked = ch.unlockReqChapter === 0 || isChapterCleared(p, ch.unlockReqChapter);
  const diffUnlocked =
    diff === 'normal' ||
    (diff === 'elite' && isChapterCleared(p, ch.index, 'normal')) ||
    (diff === 'nightmare' && isChapterCleared(p, ch.index, 'elite'));

  const recCp = ch.recCp[diff];
  const cpStatus =
    cp >= recCp * 1.05
      ? { text: '战力充裕，可稳健清剿刷宝', cls: 'ok-c', warn: false }
      : cp >= recCp * 0.78
        ? { text: '略有挑战，善用主动战技破韧与翻滚！', cls: 'warn-c', warn: false }
        : { text: '越级预警！建议先刷低阶本打造并洗练词条', cls: 'bad-c', warn: true };

  const abyssScale = getAbyssScaling(abyssTier);
  const abyssCh = chapters.find((c) => c.index === abyssScale.chapterIndex) ?? chapters[0];

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_portal" size="md" />
            <span>试炼传送阵 · {actDef.name}</span>
            <span className="mh-sub">
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                战力 <b className="num-font">{cp}</b>
              </span>
              <span className="inline-pair">
                <PxIcon bridge={bridge} name="icon_potion" size="xs" />
                活力剂 <b className="num-font">×{p.potions}</b>
              </span>
            </span>
          </div>
          <div className="tab-strip">
            <button className={`tab-pill ${mode === 'chapters' ? 'on' : ''}`} onClick={() => setMode('chapters')}>
              学院章节 (1~4章)
            </button>
            <button className={`tab-pill ${mode === 'abyss' ? 'on' : ''}`} onClick={() => setMode('abyss')}>
              无尽星渊 {p.graduated ? `(最高 ${p.abyssBestTier ?? 0} 阶)` : '(毕业解锁)'}
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()} aria-label="关闭">
            ✕
          </button>
        </div>

        {mode === 'abyss' ? (
          <div className="modal-single-scroll center-card">
            <div className="forge-icon-aura">
              <img src={renderer.assets.getIconUrl(abyssCh.bossId)} alt="" className="item-px-icon xl" />
            </div>
            <h3>
              星渊无尽深潜 · 第 <span className="num-font">{abyssTier}</span> 阶
            </h3>
            {!p.graduated ? (
              <div className="act2-teaser">
                <b>毕业终局冲层挑战（未解锁）：</b>
                <p>
                  击败第四章【星象钟楼终审厅】的终审时之钟魔、获得【星辉荣誉毕业生】后，即可解锁无限攀升的【星渊无尽深潜】！每阶叠加动态词缀、轮换强化首领，产出海量高纯星砂、高阶宝石与机制符文！
                </p>
              </div>
            ) : (
              <>
                <div className="abyss-tier-row">
                  <button
                    className="mini-btn"
                    disabled={abyssTier <= 1}
                    onClick={() => setAbyssTier((v) => Math.max(1, v - 1))}
                  >
                    − 降阶
                  </button>
                  <span className="abyss-tier-badge num-font">
                    第 {abyssTier} 阶 / 最高可挑战 {maxAbyssSelectable} 阶
                  </span>
                  <button
                    className="mini-btn accent"
                    disabled={abyssTier >= maxAbyssSelectable}
                    onClick={() => setAbyssTier((v) => Math.min(maxAbyssSelectable, v + 1))}
                  >
                    + 升阶
                  </button>
                </div>
                <div className="act2-teaser abyss-affix-box">
                  <div>
                    <b>本阶轮换场地与首领：</b>
                    {abyssCh.name} · 守关首领【{abyssCh.bossName}】
                  </div>
                  <div>
                    <b>深渊词缀【{abyssScale.affix.name}】：</b>
                    {abyssScale.affix.desc}
                  </div>
                  <div className="num-font">
                    怪物生命倍率 ×{abyssScale.hpMult.toFixed(2)} · 伤害倍率 ×{abyssScale.dmgMult.toFixed(2)} · 战利品收益 ×
                    {abyssScale.rewardMult.toFixed(2)}
                  </div>
                </div>
                <button
                  className="act-btn primary big-forge sheen-btn"
                  onClick={() => bridge.startAbyssRun(abyssTier)}
                >
                  <span className="btn-sheen" />
                  <PxIcon bridge={bridge} name="icon_ui_crown" size="sm" />
                  <span>踏入星渊第 {abyssTier} 阶</span>
                </button>
              </>
            )}
          </div>
        ) : (
        <div className="modal-cols">
          <div className="modal-pane left-pane">
            <div className="sec-label">选择试炼章节</div>
            <div className="gear-list">
              {chapters.map((c) => {
                const unlocked = c.unlockReqChapter === 0 || isChapterCleared(p, c.unlockReqChapter);
                const clearedDiffs = p.clearedChapters[c.id] ?? [];
                return (
                  <button
                    key={c.id}
                    className={`chapter-btn ${selectedCh === c.index ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                    onClick={() => {
                      setSelectedCh(c.index);
                      setDiff('normal');
                    }}
                  >
                    <div className="rc-icon-well">
                      <img src={renderer.assets.getIconUrl(c.bossId)} alt="" className="item-px-icon" />
                    </div>
                    <div className="ch-meta">
                      <b>
                        {!unlocked && <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />}
                        <span>{c.name}</span>
                      </b>
                      <small>{c.subtitle}</small>
                    </div>
                    <span className="ch-clear-badge">
                      {clearedDiffs.length > 0 ? `通${clearedDiffs.length}档` : `Lv.${c.recLevel.normal}+`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="modal-pane right-pane">
            <div className="portal-detail">
              <div className="pd-top">
                <div className="forge-icon-aura">
                  <img src={renderer.assets.getIconUrl(ch.bossId)} alt="" className="item-px-icon xl" />
                </div>
                <div>
                  <h3>{ch.name}</h3>
                  <div className="pd-boss inline-pair">
                    <PxIcon bridge={bridge} name="icon_ui_crown" size="xs" />
                    <span>守关首领：{ch.bossName}</span>
                  </div>
                  <div className="pd-quote">{ch.bossIntroLine}</div>
                </div>
              </div>

              <div className="sec-label">选择试炼难度</div>
              <div className="diff-tabs">
                {(['normal', 'elite', 'nightmare'] as Difficulty[]).map((d) => {
                  const lbl = d === 'normal' ? '普通' : d === 'elite' ? '精英 (高掉率)' : '噩梦 (紫金狂爆)';
                  const unlocked =
                    d === 'normal' ||
                    (d === 'elite' && isChapterCleared(p, ch.index, 'normal')) ||
                    (d === 'nightmare' && isChapterCleared(p, ch.index, 'elite'));
                  return (
                    <button
                      key={d}
                      className={`diff-btn ${diff === d ? 'on' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => setDiff(d)}
                    >
                      {!unlocked && <PxIcon bridge={bridge} name="icon_ui_lock" size="xs" />}
                      <span>{lbl}</span>
                    </button>
                  );
                })}
              </div>

              <div className="cp-check-box">
                <div className="row-between">
                  <span>
                    推荐等级：<b className="num-font">Lv.{ch.recLevel[diff]}</b>
                  </span>
                  <span className="inline-pair">
                    <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                    推荐战力：<b className="num-font">{recCp}</b>
                  </span>
                </div>
                <div className={`cp-verdict ${cpStatus.cls}`}>
                  {cpStatus.warn && <PxIcon bridge={bridge} name="icon_ui_warn" size="xs" />}
                  <span>{cpStatus.text}</span>
                </div>
              </div>

              <div className="drop-info-box">
                <b>主要战利品：</b>
                {ch.dropSummary}
                <div className="rule-note">
                  5 层星辉试炼穹顶：每层肃清后中央开启黑洞传送门，按 E 抉择深潜或撤离；善用【右键战技】与【R 奥义】击破 Boss 星辉韧性！
                </div>
              </div>

              <button
                className="act-btn primary big-forge sheen-btn"
                disabled={!chUnlocked || !diffUnlocked}
                onClick={() => bridge.startChapterDungeon(ch.index, diff)}
              >
                <span className="btn-sheen" />
                {!chUnlocked ? (
                  <>
                    <PxIcon bridge={bridge} name="icon_ui_lock" size="sm" />
                    <span>请先通关第 {ch.unlockReqChapter} 章</span>
                  </>
                ) : !diffUnlocked ? (
                  <>
                    <PxIcon bridge={bridge} name="icon_ui_lock" size="sm" />
                    <span>请先通关上一档难度</span>
                  </>
                ) : (
                  <>
                    <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
                    <span>开启 5 层星辉试炼</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
        )}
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
                        <div className="pet-aura">
                          <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                          <span>{pet.auraDesc}</span>
                        </div>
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
                          {pet.shopCost} 学分币领养 ({pet.unlockHint})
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
                    <div className="pet-aura">解锁条件：{t.conditionDesc}（所有已解锁称号属性自动叠加）</div>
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

// ==================== 5. ACT II SEALED BUILDING #99 PREVIEW ====================
export const TowerPreviewModal: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer } = bridge;
  const grad = sim.profile.graduated;
  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box narrow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            <PxIcon bridge={bridge} name="icon_ui_tower" size="md" />
            <span>第二幕入口 · 第 99 号异象大厦推荐门</span>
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
            <PxIcon bridge={bridge} name={grad ? 'icon_ui_crest' : 'icon_ui_lock'} size="md" />
            <span>{grad ? '毕业推荐函已验证通过！' : '学院星辉封印中'}</span>
          </h3>
          <p>
            {grad
              ? '恭喜你成为【星辉荣誉毕业生】！你的等级、全套毕业神装、强化记录、宠物与称号均已登记入第二幕继承档案。'
              : '击败第四章【星象钟楼终审厅】的终审时之钟魔、完成星辉学院毕业典礼后，这扇通往社会篇的电梯大门将为你解锁！'}
          </p>
          <div className="act2-teaser">
            <b>第二幕《第 99 号异象大厦》资料片前瞻：</b>
            <ul>
              <li>第二主城：奇点大厦 1F 冒险大厅 + 核心电梯直达异常楼层</li>
              <li>全新 4 章副本：B1 档案杂物层 → B2 废弃老机房 → B3 能源茶水层 → 顶层星穹会议厅</li>
              <li>全新 Boss：重装复印巨像 404 / 失控蓝屏魔偶 / 午夜死线巨像 (Deadline Titan)</li>
              <li>全新 T2 科技装备、算力芯片、改装扫地机器人跟班与无尽暗网深渊！</li>
            </ul>
          </div>
          <button className="act-btn primary" onClick={() => bridge.closeModal()}>
            返回学院广场
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 6. SAVE BACKUP / IMPORT / MOBILE CONTROLS SETTINGS ====================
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
    a.download = `starlight_save_Lv${save.profile.level}.json`;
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
            <span>卷宗存档与双端设置</span>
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

          <div className="sec-label">镜头与视野调节（大厅与副本实时生效）</div>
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
            <div className="view-preset-row">
              {[
                { label: '特写 70%', val: 0.7 },
                { label: '标准 100%', val: 1.0 },
                { label: '宽广 115%', val: 1.15 },
                { label: '全景 130%', val: 1.3 },
              ].map((preset) => {
                const isActive = Math.abs(bridge.renderer.cameraViewSize - preset.val) < 0.025;
                return (
                  <button
                    key={preset.val}
                    className={`mini-btn ${isActive ? 'accent' : ''}`}
                    onClick={() => bridge.setCameraViewSize(preset.val)}
                  >
                    {preset.label}
                  </button>
                );
              })}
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
            <div className="view-hint-txt">
              数值越小镜头越近（人物更大、更贴身），数值越大视野越广；若电脑帧率偏低可将 3D 清晰度切至 1.0× 流畅档。
            </div>
          </div>

          <div className="sec-label">GitHub Pages 跨设备存档备份（防清缓存丢档）</div>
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
            placeholder="粘贴 SLAC5: / SLAC4: / SLAC3: 存档码或 JSON 内容后点击导入..."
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
              <span>虚拟横屏手柄预览：{bridge.forceTouchPreview ? '已强制开启' : '自动检测'}</span>
            </button>
            <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="xs" />
              <span>切换全屏横屏</span>
            </button>
          </div>

          <div className="sec-label">危险区域</div>
          {!confirmReset ? (
            <button className="act-btn danger" onClick={() => setConfirmReset(true)}>
              <PxIcon bridge={bridge} name="icon_ui_warn" size="xs" />
              <span>重置档案（从 Lv.1 新生重来）</span>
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
            累计击杀：{save.profile.stats.totalKills} · 首领击杀：{save.profile.stats.bossKills} · 打造装备：
            {save.profile.stats.itemsCrafted} · 最高暴击：{save.profile.stats.highestHit}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== 7. DUNGEON SETTLEMENT OVERLAY ====================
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
              ? '试炼大捷！守关首领已击破'
              : isExtract
                ? '安全撤离成功！全部收益已带回'
                : '魔力透支 · 紧急传回学院医务室'}
          </span>
        </div>

        <div className="modal-single-scroll settle-body">
          <div className="settle-spire-bar">
            <span>
              试炼进度：<b className="num-font">{loot.layersCleared} / {loot.maxLayers}</b> 层
            </span>
            <span>
              最终战利品倍率：<b className="num-font">×{loot.finalLootMult.toFixed(2)}</b>
            </span>
          </div>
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
              {loot.lostCredits > 0 && <em className="loss-tag">遗落 -{loot.lostCredits}</em>}
            </div>
            <div className="sg-card">
              <small>安全带回宝石 / 符文</small>
              <b className="num-font">{loot.gemsCollected.length} 枚</b>
            </div>
          </div>

          {Object.keys(loot.materialsCollected).length > 0 && (
            <div className="settle-mats">
              <b>材料结算：</b>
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

          {outcome === 'defeat' && (
            <div className="rule-note">
              已获得的经验、宝石/符文与 Boss 核心 100% 保留；仅本趟未撤离的 30% 学分币与普通材料在紧急传送中遗落。回主城找【装备商 · 巴伦】添置新装备再来复仇吧！
            </div>
          )}

          <div className="btn-row center-btns">
            <button className="act-btn primary" onClick={() => bridge.enterAcademyTown()}>
              <PxIcon bridge={bridge} name="icon_ui_crest" size="sm" />
              <span>返回学院整理装备</span>
            </button>
            <button
              className="act-btn"
              onClick={() => bridge.startChapterDungeon(loot.chapterIndex, loot.difficulty)}
            >
              <PxIcon bridge={bridge} name="icon_ui_sword" size="sm" />
              <span>再刷一次当前副本</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
