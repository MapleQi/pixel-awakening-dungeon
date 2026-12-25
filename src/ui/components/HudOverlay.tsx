import React, { useEffect, useRef, useState } from 'react';
import { getMainQuest } from '../../content/quests/quests';
import { isMainQuestReadyToClaim, xpRequiredForNextLevel } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const DungeonMinimap: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const { sim } = bridge;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !sim.floor) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Antique sepia parchment cartography background
    ctx.fillStyle = '#ebd7ad';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b49056';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    const rooms = sim.floor.rooms;
    const cellW = 22;
    const cellH = 16;
    const padX = (w - 5 * cellW) / 2;
    const padY = (h - 5 * cellH) / 2;

    ctx.strokeStyle = '#755331';
    ctx.lineWidth = 2.5;
    for (const r of rooms) {
      if (!r.discovered) continue;
      const rx = padX + r.gx * cellW + cellW / 2;
      const ry = padY + r.gy * cellH + cellH / 2;
      for (const nbId of r.neighbors) {
        const nb = rooms[nbId];
        if (!nb.discovered || nb.id < r.id) continue;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(padX + nb.gx * cellW + cellW / 2, padY + nb.gy * cellH + cellH / 2);
        ctx.stroke();
      }
    }

    for (const r of rooms) {
      if (!r.discovered) continue;
      const x = padX + r.gx * cellW + 3;
      const y = padY + r.gy * cellH + 2;
      const rw = cellW - 6;
      const rh = cellH - 4;

      let fill = '#bfa171';
      if (r.type === 'start') fill = '#275b8e';
      else if (r.type === 'boss') fill = r.state === 'cleared' ? '#6a2b8c' : '#942126';
      else if (r.type === 'treasure') fill = '#c8963e';
      else if (r.type === 'shrine') fill = '#236842';
      else if (r.state === 'cleared') fill = '#9c7c4f';
      else if (r.state === 'locked') fill = '#8a2327';

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, rw, rh);
      const isCur = r.id === sim.currentRoomId;
      ctx.strokeStyle = isCur ? '#942126' : '#3a2212';
      ctx.lineWidth = isCur ? 2 : 1;
      ctx.strokeRect(x, y, rw, rh);
      if (isCur) {
        ctx.fillStyle = '#f8ecd3';
        ctx.fillRect(x + rw / 2 - 2, y + rh / 2 - 2, 4, 4);
      }
    }
  });

  return <canvas ref={ref} width={124} height={90} className="minimap-canvas" />;
};

export const HudOverlay: React.FC<Props> = ({ bridge }) => {
  const [, setHudTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      // Isolated 12Hz refresh for live HP/shield/CD/minimap/boss bars without re-rendering modals!
      if (bridge.sim.sceneMode === 'dungeon' || bridge.modal === 'none') {
        setHudTick((t) => t + 1);
      }
    }, 85);
    return () => window.clearInterval(timer);
  }, [bridge]);

  const { sim, renderer, audio, input } = bridge;
  const p = sim.profile;
  const b = sim.build;
  const inTown = sim.sceneMode === 'town';
  const inDungeon = sim.sceneMode === 'dungeon';

  const xpNeed = xpRequiredForNextLevel(p.level);
  const xpPct = Math.min(100, (p.xp / Math.max(1, xpNeed)) * 100);
  const hpPct = Math.max(0, Math.min(100, (sim.player.hp / Math.max(1, b.stats.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (sim.player.shield / Math.max(1, b.stats.maxHp)) * 100));

  const mainQuest = getMainQuest(p.activeMainQuestId);
  const questReady = isMainQuestReadyToClaim(p);
  const canExtract = sim.canSafeExtract();
  const boss = sim.activeBoss && sim.activeBoss.hp > 0 ? sim.activeBoss : null;
  const diffName =
    sim.currentDifficulty === 'nightmare' ? '噩梦' : sim.currentDifficulty === 'elite' ? '精英' : '普通';

  return (
    <div className="hud-root">
      {/* Top Burnished-Brass XP Bar */}
      <div className="xp-rail">
        <div className="xp-rail-fill" style={{ width: `${xpPct}%` }} />
      </div>

      {/* Top Left: Carved Walnut & Brass Hero Plaque */}
      <div className="hud-tl">
        <div className="hero-card" onClick={() => bridge.openModal('character')} title="点击打开角色与行囊 (C)">
          <img src={renderer.assets.getIconUrl('student')} alt="hero" className="pixel-avatar" />
          <div className="hero-meta">
            <div className="hero-row">
              <span className="lvl-tag">Lv.{p.level}</span>
              <span className="cp-tag">
                <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
                <span>战力</span>
                <b className="num-font">{b.combatPower}</b>
              </span>
              {p.statPoints > 0 && <span className="alert-pill">+{p.statPoints}点</span>}
            </div>
            <div className="hp-bar">
              <div className="hp-fill" style={{ width: `${hpPct}%` }} />
              {shieldPct > 0 && <div className="shield-fill" style={{ width: `${shieldPct}%` }} />}
              <span className="hp-txt">
                {Math.ceil(sim.player.hp)} / {Math.round(b.stats.maxHp)}
              </span>
            </div>
            <div className="currency-row">
              <span className="curr-item">
                <PxIcon bridge={bridge} name="icon_credits" size="xs" />
                <span className="num-font">{p.credits}</span>
              </span>
              <span className="curr-item">
                <PxIcon bridge={bridge} name="icon_potion" size="xs" />
                <span className="num-font">×{p.potions}</span>
              </span>
              {inDungeon && sim.runLoot && (
                <span className="pouch-pill">
                  袋内 +{sim.runLoot.creditsCollected}币 · {sim.runLoot.itemsCollected.length}装
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Parchment Quest Dispatch Note in Town */}
        {inTown && mainQuest && (
          <button
            className={`quest-tracker ${questReady ? 'ready' : ''}`}
            onClick={() => bridge.openModal('quest')}
          >
            <div className="qt-title">
              <PxIcon bridge={bridge} name={questReady ? 'icon_ui_wax_seal' : 'icon_ui_scroll'} size="xs" />
              <span>
                {questReady ? '可交卷宗：' : '主线委托：'}
                {mainQuest.title}
              </span>
            </div>
            <div className="qt-sub">{mainQuest.summary}</div>
          </button>
        )}

        {/* Recent Loot Feed in Dungeon */}
        {inDungeon && sim.runLoot && sim.runLoot.recentToasts.length > 0 && (
          <div className="loot-feed">
            {sim.runLoot.recentToasts.slice(0, 4).map((t) => (
              <div key={t.id} className="loot-feed-row" style={{ color: t.color }}>
                {t.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top Center: Dungeon Location Banner / Boss Bar / Notice / CP Delta */}
      <div className="hud-tc">
        {inDungeon && (
          <div className="loc-pill">
            <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
            <span>
              {sim.currentChapter.name} [{diffName}]
            </span>
          </div>
        )}

        {boss && (
          <div className="boss-bar-wrap">
            <div className="boss-name-row">
              <span className="boss-name-left">
                <PxIcon bridge={bridge} name="icon_ui_crown" size="sm" />
                <span>{boss.name}</span>
              </span>
              {boss.phase >= 2 && <span className="phase-badge">狂暴二阶段</span>}
            </div>
            <div className="boss-track">
              <div className="boss-fill" style={{ width: `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%` }} />
              <span className="boss-hp-num">
                {Math.ceil(boss.hp)} / {boss.maxHp}
              </span>
            </div>
          </div>
        )}

        {bridge.cpDeltaBanner && (
          <div
            key={bridge.cpDeltaBanner.id}
            className={`cp-delta-toast ${bridge.cpDeltaBanner.delta >= 0 ? 'up' : 'down'}`}
          >
            <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
            <span>
              综合战力{' '}
              <b className="num-font">
                {bridge.cpDeltaBanner.delta >= 0 ? `+${bridge.cpDeltaBanner.delta}` : bridge.cpDeltaBanner.delta}
              </b>
            </span>
          </div>
        )}

        {bridge.notice && (
          <div key={bridge.notice.id} className={`notice-toast kind-${bridge.notice.kind}`}>
            {bridge.notice.text}
          </div>
        )}
      </div>

      {/* Top Right: Walnut & Brass Quick-Nav Toolbar OR Dungeon Controls + Parchment Minimap */}
      <div className="hud-tr">
        {inTown ? (
          <div className="town-quick-bar">
            <button className={`qnav-btn ${questReady ? 'pulse' : ''}`} onClick={() => bridge.openModal('quest')}>
              <PxIcon bridge={bridge} name="icon_ui_scroll" size="sm" />
              <span>任务{questReady ? '!' : ''}</span>
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('character')}>
              <PxIcon bridge={bridge} name="icon_ui_bag" size="sm" />
              <span>行囊{p.statPoints > 0 ? `(${p.statPoints})` : ''}</span>
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('forge')}>
              <PxIcon bridge={bridge} name="icon_ui_anvil" size="sm" />
              <span>工坊</span>
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('shop')}>
              <PxIcon bridge={bridge} name="icon_ui_shop" size="sm" />
              <span>补给</span>
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('pets_titles')}>
              <PxIcon bridge={bridge} name="icon_ui_paw" size="sm" />
              <span>宠/称</span>
            </button>
            <button className="qnav-btn primary" onClick={() => bridge.openModal('portal')}>
              <PxIcon bridge={bridge} name="icon_ui_portal" size="sm" />
              <span>副本</span>
            </button>
            <button className="qnav-icon" onClick={() => bridge.openModal('save_settings')} title="卷宗存档与设置">
              <PxIcon bridge={bridge} name="icon_ui_gear" size="sm" />
            </button>
            <button className="qnav-icon" onClick={() => bridge.toggleFullscreen()} title="全屏横屏">
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="sm" />
            </button>
            <button
              className="qnav-icon"
              onClick={() => {
                audio.toggleBgm();
                bridge.notify();
              }}
              title="音乐开关"
            >
              <PxIcon bridge={bridge} name={audio.bgmEnabled ? 'icon_ui_music' : 'icon_ui_mute'} size="sm" />
            </button>
          </div>
        ) : (
          <div className="dungeon-tr-stack">
            <div className="dungeon-btn-row">
              <button
                className={`qnav-btn ${canExtract ? 'extract-ok' : 'extract-locked'}`}
                disabled={!canExtract}
                onClick={() => bridge.safeExtract()}
                title="清完当前房间后可安全带回 100% 收益"
              >
                <PxIcon bridge={bridge} name="icon_ui_door" size="sm" />
                <span>{canExtract ? '安全撤离' : '激战中'}</span>
              </button>
              <button className="qnav-icon" onClick={() => bridge.openModal('character')} title="查看行囊 (C)">
                <PxIcon bridge={bridge} name="icon_ui_bag" size="sm" />
              </button>
              <button className="qnav-icon" onClick={() => bridge.toggleFullscreen()} title="全屏">
                <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="sm" />
              </button>
              <button
                className="qnav-icon"
                onClick={() => {
                  audio.toggleMute();
                  bridge.notify();
                }}
                title="静音"
              >
                <PxIcon bridge={bridge} name={audio.muted ? 'icon_ui_mute' : 'icon_ui_music'} size="sm" />
              </button>
            </div>
            <DungeonMinimap bridge={bridge} />
          </div>
        )}
      </div>

      {/* Bottom Action Bar (Desktop only — Mobile uses VirtualControls) */}
      {!bridge.showTouchControls() && inDungeon && (
        <div className="hud-bottom-pc">
          <button
            className={`pc-slot ${input.autoFire ? 'active' : ''}`}
            onClick={() => {
              input.autoFire = !input.autoFire;
              bridge.notify();
            }}
          >
            <kbd>LMB / F</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
              {input.autoFire ? '自动攻击' : '手动攻击'}
            </span>
          </button>
          <div className={`pc-slot ${sim.player.dashCd > 0 ? 'cooling' : ''}`}>
            <kbd>SPACE</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_ui_dash" size="xs" />
              {sim.player.dashCd > 0 ? `${sim.player.dashCd.toFixed(1)}s` : '翻滚闪避'}
            </span>
          </div>
          <button
            className={`pc-slot ${sim.player.potionCd > 0 || p.potions <= 0 ? 'cooling' : ''}`}
            onClick={() => sim.tryUsePotion()}
          >
            <kbd>Q</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_potion" size="xs" />
              {sim.player.potionCd > 0 ? `${sim.player.potionCd.toFixed(1)}s` : `活力剂 ×${p.potions}`}
            </span>
          </button>
        </div>
      )}

      {/* Town Bottom Hint (Desktop) */}
      {!bridge.showTouchControls() && inTown && (
        <div className="town-hint-pill">
          <kbd>WASD</kbd> 漫步学院广场 · 走近 NPC 按 <kbd>E</kbd> 交谈 · 或点击右上角木牌快捷进入 · <kbd>C</kbd> 角色行囊
        </div>
      )}

      {/* Global Feedback Toast */}
      {bridge.feedbackToast && (
        <div key={bridge.feedbackToast.id} className={`global-toast ${bridge.feedbackToast.ok ? 'ok' : 'err'}`}>
          {bridge.feedbackToast.text}
        </div>
      )}
    </div>
  );
};
