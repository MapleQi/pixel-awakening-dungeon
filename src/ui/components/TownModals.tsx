import React, { useState } from 'react';
import { ACT1_CHAPTERS, MATERIALS } from '../../content/acts/act1_academy';
import { SHOP_OFFERS } from '../../content/crafting/crafting';
import { PETS } from '../../content/pets';
import { getMainQuest, MAIN_QUESTS } from '../../content/quests/quests';
import { TITLES } from '../../content/titles';
import { Difficulty } from '../../sim/core/types';
import { getHighestClearedChapter } from '../../sim/rpg/blacksmith';
import { isChapterCleared, isMainQuestReadyToClaim } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';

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
            🏪 学院补给站 · 店主莉娜
            <span className="mh-sub">
              🪙 {p.credits} 学分币 · 🧪 活力剂 ×{p.potions}
            </span>
          </div>
          <div className="mh-actions">
            <button className="mini-btn danger" onClick={() => bridge.salvageTrash('uncommon')}>
              一键分解背包白绿装
            </button>
            <button className="close-btn" onClick={() => bridge.closeModal()}>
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
                    <img src={renderer.assets.getIconUrl(o.iconKey)} alt="" className="item-px-icon" />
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
                    {locked ? `🔒 通关第 ${o.unlockChapterCleared} 章开放` : `🪙 ${o.creditsCost} 学分币购买`}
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
            🧙 导师艾尔文 · 主线剧情与悬赏
            <span className="mh-sub">
              已完成主线 {p.completedQuests.length} / {MAIN_QUESTS.length}
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()}>
            ✕
          </button>
        </div>
        <div className="modal-cols">
          <div className="modal-pane left-pane">
            {!allDone && activeQ ? (
              <div className="quest-hero-card">
                <div className="qh-badge">{ready ? '✅ 目标已达成，可领奖！' : '📜 进行中的主线'}</div>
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
                  奖励：🪙 {activeQ.rewards.credits} 币 · ⭐ {activeQ.rewards.xp} XP
                  {activeQ.rewards.petId ? ' · 🐾 橘座校猫跟班' : ''}
                  {activeQ.rewards.runeId ? ' · ⚡ 机制符文石' : ''}
                  {activeQ.rewards.titleId ? ' · 🏅 专属称号' : ''}
                </div>
                {ready ? (
                  <button className="act-btn primary big-forge" onClick={() => bridge.claimMainQuest()}>
                    🎁 交付主线并领取奖励
                  </button>
                ) : (
                  <button className="act-btn primary" onClick={() => bridge.openModal('portal')}>
                    🌀 前往试炼传送阵推进主线
                  </button>
                )}
              </div>
            ) : (
              <div className="quest-hero-card grad">
                <div className="qh-badge">🎓 第一幕已圆满毕业！</div>
                <h3>【星辉荣誉毕业生】</h3>
                <p className="qh-sum">
                  你已征服星辉魔导学院全部 4 大章节，获得【第 99 号异象大厦】推荐函！可以前往广场东侧推荐门查看第二幕前瞻，或继续挑战噩梦难度凑齐毕业传说神装。
                </p>
                <button className="act-btn primary" onClick={() => bridge.openModal('tower_preview')}>
                  🏢 查看第二幕 · 第 99 号异象大厦
                </button>
              </div>
            )}
          </div>

          <div className="modal-pane right-pane">
            <div className="sec-label">循环外勤悬赏（硬核攒钱/强化石好帮手）</div>
            <div className="bounty-card">
              <div className="bc-title">⚔️ 清剿校园异象怪物</div>
              <div className="bc-desc">累计在任意副本击败 25 只异象怪物即可反复领取学分币与强化石！</div>
              <div className="pity-track">
                <div className="pity-fill" style={{ width: `${Math.min(100, (p.bountyKills / 25) * 100)}%` }} />
              </div>
              <div className="row-between">
                <span>进度：{p.bountyKills} / 25</span>
                <button
                  className={`mini-btn ${p.bountyKills >= 25 ? 'accent' : ''}`}
                  disabled={p.bountyKills < 25}
                  onClick={() => bridge.claimBounty()}
                >
                  领取悬赏奖励
                </button>
              </div>
            </div>

            <div className="sec-label">第一幕主线进度总览</div>
            <div className="quest-timeline">
              {MAIN_QUESTS.map((q) => {
                const done = p.completedQuests.includes(q.id);
                const cur = q.id === p.activeMainQuestId && !done;
                return (
                  <div key={q.id} className={`qt-item ${done ? 'done' : cur ? 'cur' : ''}`}>
                    <span>{done ? '✅' : cur ? '▶' : '○'}</span>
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
  const [selectedCh, setSelectedCh] = useState<number>(Math.min(4, getHighestClearedChapter(p) + 1));
  const [diff, setDiff] = useState<Difficulty>('normal');

  const ch = ACT1_CHAPTERS.find((c) => c.index === selectedCh) ?? ACT1_CHAPTERS[0];
  const chUnlocked = ch.unlockReqChapter === 0 || isChapterCleared(p, ch.unlockReqChapter);
  const diffUnlocked =
    diff === 'normal' ||
    (diff === 'elite' && isChapterCleared(p, ch.index, 'normal')) ||
    (diff === 'nightmare' && isChapterCleared(p, ch.index, 'elite'));

  const recCp = ch.recCp[diff];
  const cpStatus =
    cp >= recCp * 1.05
      ? { text: '战力充裕，可稳健刷宝', cls: 'ok-c' }
      : cp >= recCp * 0.78
        ? { text: '略有挑战，建议带足活力剂', cls: 'warn-c' }
        : { text: '⚠ 越级预警！建议先刷低级本/强化装备', cls: 'bad-c' };

  return (
    <div className="modal-backdrop" onClick={() => bridge.closeModal()}>
      <div className="modal-box wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="mh-title">
            🌀 试炼传送阵 · 第一幕【星辉魔导学院】
            <span className="mh-sub">
              你的综合战力：<b>⚡ {cp}</b> · 🧪 活力剂 ×{p.potions}
            </span>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()}>
            ✕
          </button>
        </div>

        <div className="modal-cols">
          <div className="modal-pane left-pane">
            <div className="sec-label">选择试炼章节</div>
            <div className="gear-list">
              {ACT1_CHAPTERS.map((c) => {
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
                    <img src={renderer.assets.getIconUrl(c.bossId)} alt="" className="item-px-icon" />
                    <div className="ch-meta">
                      <b>
                        {unlocked ? '' : '🔒 '}
                        {c.name}
                      </b>
                      <small>{c.subtitle}</small>
                    </div>
                    <span className="ch-clear-badge">
                      {clearedDiffs.length > 0 ? `已通 ${clearedDiffs.length} 难度` : `Lv.${c.recLevel.normal}+`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="modal-pane right-pane">
            <div className="portal-detail">
              <div className="pd-top">
                <img src={renderer.assets.getIconUrl(ch.bossId)} alt="" className="item-px-icon xl" />
                <div>
                  <h3>{ch.name}</h3>
                  <div className="pd-boss">首领：{ch.bossName}</div>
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
                      {unlocked ? '' : '🔒 '}
                      {lbl}
                    </button>
                  );
                })}
              </div>

              <div className="cp-check-box">
                <div className="row-between">
                  <span>推荐等级：Lv.{ch.recLevel[diff]}</span>
                  <span>
                    推荐战力：<b>⚡ {recCp}</b>
                  </span>
                </div>
                <div className={`cp-verdict ${cpStatus.cls}`}>{cpStatus.text}</div>
              </div>

              <div className="drop-info-box">
                <b>主要战利品：</b>
                {ch.dropSummary}
                <div className="rule-note">
                  💡 轻硬核规则：随时可在安全房「安全撤离」带回 100% 收益；若中途体力透支传回，经验与装备 100% 保留，仅遗落本趟 30% 未结算学分与普通材料。
                </div>
              </div>

              <button
                className="act-btn primary big-forge"
                disabled={!chUnlocked || !diffUnlocked}
                onClick={() => bridge.startChapterDungeon(ch.index, diff)}
              >
                {!chUnlocked
                  ? `🔒 请先通关第 ${ch.unlockReqChapter} 章`
                  : !diffUnlocked
                    ? '🔒 请先通关上一档难度'
                    : '⚔️ 开启试炼传送！'}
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
          <div className="mh-title">🐾 随行宠物与成就称号</div>
          <div className="tab-strip">
            <button className={`tab-pill ${tab === 'pets' ? 'on' : ''}`} onClick={() => setTab('pets')}>
              宠物跟班 ({p.unlockedPets.length}/{PETS.length})
            </button>
            <button className={`tab-pill ${tab === 'titles' ? 'on' : ''}`} onClick={() => setTab('titles')}>
              头顶称号 ({p.unlockedTitles.length}/{TITLES.length})
            </button>
          </div>
          <button className="close-btn" onClick={() => bridge.closeModal()}>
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
                      <img src={renderer.assets.getIconUrl(pet.spriteKey)} alt="" className="item-px-icon lg" />
                      <div>
                        <div className="rc-name">{pet.name}</div>
                        <div className="rc-desc">{pet.desc}</div>
                        <div className="pet-aura">✨ {pet.auraDesc}</div>
                      </div>
                    </div>
                    {owned ? (
                      <button
                        className={`act-btn ${active ? '' : 'primary'}`}
                        disabled={active}
                        onClick={() => bridge.setActivePet(pet.id)}
                      >
                        {active ? '✅ 当前随行中' : '切换出战'}
                      </button>
                    ) : pet.shopCost ? (
                      <button className="act-btn primary" onClick={() => bridge.adoptPet(pet.id)}>
                        🪙 {pet.shopCost} 学分币领养 ({pet.unlockHint})
                      </button>
                    ) : (
                      <div className="lock-hint">🔒 {pet.unlockHint}</div>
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
                    <div className="rc-name" style={{ color: t.color }}>
                      【{t.name}】 {owned ? '✓' : '🔒'}
                    </div>
                    <div className="rc-desc">{t.desc}</div>
                    <div className="pet-aura">解锁条件：{t.conditionDesc}（所有已解锁称号属性自动叠加！）</div>
                    {owned && (
                      <button
                        className={`act-btn ${active ? '' : 'primary'}`}
                        disabled={active}
                        onClick={() => bridge.setActiveTitle(t.id)}
                      >
                        {active ? '✅ 头顶佩戴中' : '佩戴展示'}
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
          <div className="mh-title">🏢 第二幕入口 · 第 99 号异象大厦推荐门</div>
          <button className="close-btn" onClick={() => bridge.closeModal()}>
            ✕
          </button>
        </div>
        <div className="modal-single-scroll center-card">
          <img src={renderer.assets.getIconUrl('portal_tower')} alt="" className="item-px-icon xl" />
          <h3>{grad ? '✨ 毕业推荐函已验证通过！' : '🔒 学院星辉封印中'}</h3>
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
          <div className="mh-title">⚙️ 存档备份与双端设置</div>
          <button className="close-btn" onClick={() => bridge.closeModal()}>
            ✕
          </button>
        </div>
        <div className="modal-single-scroll settings-body">
          <div className="sec-label">GitHub Pages 跨设备存档备份（防清缓存丢档）</div>
          <div className="btn-row">
            <button className="act-btn primary" onClick={copyCode}>
              📋 复制存档码
            </button>
            <button className="act-btn" onClick={downloadJson}>
              💾 下载 JSON 备份
            </button>
          </div>
          <textarea
            className="save-textarea"
            rows={3}
            placeholder="粘贴 SLAC3:... 存档码或 JSON 内容后点击导入..."
            value={importTxt}
            onChange={(e) => setImportTxt(e.target.value)}
          />
          <button
            className="act-btn primary"
            disabled={!importTxt.trim()}
            onClick={() => bridge.importSaveText(importTxt)}
          >
            📥 导入存档并覆盖当前进度
          </button>

          <div className="sec-label">操作与显示</div>
          <div className="btn-row">
            <button className="act-btn" onClick={() => bridge.toggleTouchPreview()}>
              📱 虚拟横屏手柄预览：{bridge.forceTouchPreview ? '已强制开启' : '自动检测'}
            </button>
            <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
              ⛶ 切换全屏横屏
            </button>
          </div>

          <div className="sec-label">危险区域</div>
          {!confirmReset ? (
            <button className="act-btn danger" onClick={() => setConfirmReset(true)}>
              🗑️ 重置档案（从 Lv.1 新生重来）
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
  const isWin = outcome === 'victory';
  const isExtract = outcome === 'extracted';

  return (
    <div className="modal-backdrop">
      <div className="modal-box narrow-modal settlement-box">
        <div className={`settle-banner ${outcome}`}>
          {isWin
            ? '🏆 试炼大捷！首领已击破'
            : isExtract
              ? '🚪 安全撤离成功！100% 收益已带回'
              : '💫 魔力透支 · 紧急传回学院医务室'}
        </div>

        <div className="modal-single-scroll settle-body">
          <div className="settle-grid">
            <div className="sg-card">
              <small>击败怪物</small>
              <b>{loot.kills}</b>
            </div>
            <div className="sg-card">
              <small>获得经验</small>
              <b>
                +{loot.xpGained} XP {loot.levelsGained > 0 ? `(升${loot.levelsGained}级!)` : ''}
              </b>
            </div>
            <div className="sg-card">
              <small>入账学分币</small>
              <b className="gold-txt">+{loot.creditsCollected - loot.lostCredits}</b>
              {loot.lostCredits > 0 && <em className="loss-tag">遗落 -{loot.lostCredits}</em>}
            </div>
            <div className="sg-card">
              <small>安全带回装备/宝石</small>
              <b>
                {loot.itemsCollected.length} 装备 · {loot.gemsCollected.length} 宝石
              </b>
            </div>
          </div>

          {Object.keys(loot.materialsCollected).length > 0 && (
            <div className="settle-mats">
              <b>材料结算：</b>
              {Object.entries(loot.materialsCollected).map(([mid, qty]) => {
                const lost = loot.lostMaterials[mid] ?? 0;
                return (
                  <span key={mid} className="mat-chip">
                    {MATERIALS[mid]?.name ?? mid} +{qty - lost}
                    {lost > 0 ? <em className="loss-tag"> (-{lost})</em> : null}
                  </span>
                );
              })}
            </div>
          )}

          {outcome === 'defeat' && (
            <div className="rule-note">
              已获得的经验、装备、宝石与 Boss 核心 100% 保留；仅本趟未撤离的 30% 学分币与普通材料在紧急传送中遗落。回主城加点强化后再来复仇吧！
            </div>
          )}

          <div className="btn-row center-btns">
            <button className="act-btn primary" onClick={() => bridge.enterAcademyTown()}>
              🏛️ 返回学院整理装备
            </button>
            <button
              className="act-btn"
              onClick={() => bridge.startChapterDungeon(loot.chapterIndex, loot.difficulty)}
            >
              ⚔️ 再刷一次当前副本
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
