import React, { useEffect, useRef } from 'react';
import { getMainQuest } from '../../content/quests/quests';
import { isMainQuestReadyToClaim, xpRequiredForNextLevel } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';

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
    ctx.fillStyle = 'rgba(11, 14, 24, 0.86)';
    ctx.fillRect(0, 0, w, h);

    const rooms = sim.floor.rooms;
    const cellW = 22;
    const cellH = 16;
    const padX = (w - 5 * cellW) / 2;
    const padY = (h - 5 * cellH) / 2;

    ctx.strokeStyle = '#64748b';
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

      let fill = '#2b334e';
      if (r.type === 'start') fill = '#2563eb';
      else if (r.type === 'boss') fill = r.state === 'cleared' ? '#581c87' : '#dc2626';
      else if (r.type === 'treasure') fill = '#d97706';
      else if (r.type === 'shrine') fill = '#0891b2';
      else if (r.state === 'cleared') fill = '#334155';
      else if (r.state === 'locked') fill = '#be123c';

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, rw, rh);
      const isCur = r.id === sim.currentRoomId;
      ctx.strokeStyle = isCur ? '#fde047' : '#94a3b8';
      ctx.lineWidth = isCur ? 2 : 1;
      ctx.strokeRect(x, y, rw, rh);
    }
  });

  return <canvas ref={ref} width={124} height={90} className="minimap-canvas" />;
};

export const HudOverlay: React.FC<Props> = ({ bridge }) => {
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
      {/* Razor-thin Top XP Bar */}
      <div className="xp-rail">
        <div className="xp-rail-fill" style={{ width: `${xpPct}%` }} />
      </div>

      {/* Top Left: Hero Compact Badge */}
      <div className="hud-tl">
        <div className="hero-card" onClick={() => bridge.openModal('character')} title="点击打开角色与背包 (C)">
          <img src={renderer.assets.getIconUrl('student')} alt="hero" className="pixel-avatar" />
          <div className="hero-meta">
            <div className="hero-row">
              <span className="lvl-tag">Lv.{p.level}</span>
              <span className="cp-tag">⚡ 战力 {b.combatPower}</span>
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
              <span>🪙 {p.credits}</span>
              <span>🧪 ×{p.potions}</span>
              {inDungeon && sim.runLoot && (
                <span className="pouch-pill">
                  袋内 +{sim.runLoot.creditsCollected}币 · {sim.runLoot.itemsCollected.length}装
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Active Quest mini tracker in Town */}
        {inTown && mainQuest && (
          <button
            className={`quest-tracker ${questReady ? 'ready' : ''}`}
            onClick={() => bridge.openModal('quest')}
          >
            <div className="qt-title">
              {questReady ? '❗ 可交任务：' : '📜 主线：'}
              {mainQuest.title}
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

      {/* Top Center: Location (Dungeon only so Town quick-bar never overlaps!) / Boss Bar / Notice / CP Delta */}
      <div className="hud-tc">
        {inDungeon && (
          <div className="loc-pill">
            ⚔️ {sim.currentChapter.name} [{diffName}]
          </div>
        )}

        {boss && (
          <div className="boss-bar-wrap">
            <div className="boss-name-row">
              <span>👑 {boss.name}</span>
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
            ⚡ 综合战力 {bridge.cpDeltaBanner.delta >= 0 ? `+${bridge.cpDeltaBanner.delta}` : bridge.cpDeltaBanner.delta}
          </div>
        )}

        {bridge.notice && (
          <div key={bridge.notice.id} className={`notice-toast kind-${bridge.notice.kind}`}>
            {bridge.notice.text}
          </div>
        )}
      </div>

      {/* Top Right: Town Quick-Nav Bar OR Dungeon Controls + Minimap */}
      <div className="hud-tr">
        {inTown ? (
          <div className="town-quick-bar">
            <button className={`qnav-btn ${questReady ? 'pulse' : ''}`} onClick={() => bridge.openModal('quest')}>
              🧙 任务{questReady ? '!' : ''}
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('character')}>
              🎒 角色{p.statPoints > 0 ? `(${p.statPoints})` : ''}
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('forge')}>
              🔨 工坊
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('shop')}>
              🏪 商店
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('pets_titles')}>
              🐾 宠/称
            </button>
            <button className="qnav-btn primary" onClick={() => bridge.openModal('portal')}>
              🌀 副本
            </button>
            <button className="qnav-icon" onClick={() => bridge.openModal('save_settings')} title="存档与设置">
              ⚙️
            </button>
            <button className="qnav-icon" onClick={() => bridge.toggleFullscreen()} title="全屏横屏">
              ⛶
            </button>
            <button
              className="qnav-icon"
              onClick={() => {
                audio.toggleBgm();
                bridge.notify();
              }}
              title="音乐开关"
            >
              {audio.bgmEnabled ? '🎵' : '🔇'}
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
                🚪 {canExtract ? '安全撤离' : '激战中'}
              </button>
              <button className="qnav-icon" onClick={() => bridge.openModal('character')} title="查看背包 (C)">
                🎒
              </button>
              <button className="qnav-icon" onClick={() => bridge.toggleFullscreen()} title="全屏">
                ⛶
              </button>
              <button
                className="qnav-icon"
                onClick={() => {
                  audio.toggleMute();
                  bridge.notify();
                }}
                title="静音"
              >
                {audio.muted ? '🔇' : '🔊'}
              </button>
            </div>
            <DungeonMinimap bridge={bridge} />
          </div>
        )}
      </div>

      {/* Bottom Action Bar (Desktop only — Mobile uses VirtualControls to prevent overlap!) */}
      {!bridge.showTouchControls() && inDungeon && (
        <div className="hud-bottom-pc">
          <button
            className={`pc-slot ${input.autoFire ? 'active' : ''}`}
            onClick={() => {
              input.autoFire = !input.autoFire;
              bridge.notify();
            }}
          >
            <kbd>左键/F</kbd>
            <span>{input.autoFire ? '自动攻击' : '手动攻击'}</span>
          </button>
          <div className={`pc-slot ${sim.player.dashCd > 0 ? 'cooling' : ''}`}>
            <kbd>SPACE</kbd>
            <span>{sim.player.dashCd > 0 ? `${sim.player.dashCd.toFixed(1)}s` : '翻滚闪避'}</span>
          </div>
          <button
            className={`pc-slot ${sim.player.potionCd > 0 || p.potions <= 0 ? 'cooling' : ''}`}
            onClick={() => sim.tryUsePotion()}
          >
            <kbd>Q</kbd>
            <span>
              {sim.player.potionCd > 0 ? `${sim.player.potionCd.toFixed(1)}s` : `活力剂 ×${p.potions}`}
            </span>
          </button>
        </div>
      )}

      {/* Town Bottom Hint (Desktop) */}
      {!bridge.showTouchControls() && inTown && (
        <div className="town-hint-pill">
          <kbd>WASD</kbd> 逛学院广场 · 走近 NPC 按 <kbd>E</kbd> 交互 · 或直接点右上角快捷按钮 · <kbd>C</kbd> 角色背包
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
