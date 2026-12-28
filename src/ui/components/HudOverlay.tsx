import React, { useEffect, useState } from 'react';
import { getMainQuest } from '../../content/quests/quests';
import { getTacticalSkill, getUltimateSkill } from '../../content/skills/skills';
import { isMainQuestReadyToClaim, xpRequiredForNextLevel } from '../../sim/rpg/progression';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

export const HudOverlay: React.FC<Props> = ({ bridge }) => {
  const [, setHudTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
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
  const run = sim.libraryRun;

  const xpNeed = xpRequiredForNextLevel(p.level);
  const xpPct = Math.min(100, (p.xp / Math.max(1, xpNeed)) * 100);
  const hpPct = Math.max(0, Math.min(100, (sim.player.hp / Math.max(1, b.stats.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (sim.player.shield / Math.max(1, b.stats.maxHp)) * 100));

  const mainQuest = getMainQuest(p.activeMainQuestId);
  const questReady = isMainQuestReadyToClaim(p);
  const canExtract = sim.canSafeExtract();
  const boss = sim.activeBoss && sim.activeBoss.hp > 0 ? sim.activeBoss : null;
  const activeSkill = getTacticalSkill(p.activeSkillId);
  const activeUlt = getUltimateSkill(p.activeUltimateId);
  const ultPct = Math.round(Math.min(100, Math.max(0, sim.player.ultCharge)));

  const wpnType = b.weaponArchetype;
  const manaPct = Math.max(0, Math.min(100, (sim.player.mana / Math.max(1, sim.player.maxMana)) * 100));
  const reloadPct =
    sim.player.reloadTimer > 0
      ? Math.round((1 - sim.player.reloadTimer / Math.max(0.1, sim.player.reloadDuration)) * 100)
      : 0;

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
                {Math.min(Math.round(b.stats.maxHp), Math.ceil(sim.player.hp))} / {Math.round(b.stats.maxHp)}
              </span>
            </div>

            {/* Weapon-Specific Resource Strip (Sword Flame / Gun Magazine / Staff Mana) */}
            {inDungeon && (
              <div className="wpn-resource-row">
                {wpnType === 'sword' && (
                  <span className="wpn-res-badge flame">烈焰附魔：点燃 5/秒 · 3秒</span>
                )}
                {wpnType === 'gun' && (
                  <div className="wpn-res-bar gun">
                    <div
                      className="wpn-res-fill gun"
                      style={{
                        width:
                          sim.player.reloadTimer > 0
                            ? `${reloadPct}%`
                            : `${(sim.player.ammo / Math.max(1, sim.player.ammoMax)) * 100}%`,
                      }}
                    />
                    <span className="wpn-res-txt num-font">
                      {sim.player.reloadTimer > 0
                        ? `换弹中 ${sim.player.reloadTimer.toFixed(1)}s`
                        : `弹匣 ${sim.player.ammo} / ${sim.player.ammoMax} [R]`}
                    </span>
                  </div>
                )}
                {wpnType === 'staff' && (
                  <div className={`wpn-res-bar mana ${sim.player.mana < 20 ? 'low' : ''}`}>
                    <div className="wpn-res-fill mana" style={{ width: `${manaPct}%` }} />
                    <span className="wpn-res-txt num-font">
                      蓝量 {Math.floor(sim.player.mana)} / {sim.player.maxMana} (+10/s)
                    </span>
                  </div>
                )}
              </div>
            )}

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
                  袋内 +{sim.runLoot.creditsCollected}币 · +{sim.runLoot.materialsCollected.mat_enhance ?? 0}材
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

      {/* Top Center: Chapter 1 Old Library 8-Floor Linear Progress Plaque + Boss Bar + Notices */}
      <div className="hud-tc">
        {inDungeon && run && (
          <div className="spire-hud-plaque">
            <div className="shp-top">
              <span className="shp-loc">
                <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
                <span>第一章 · 旧书库</span>
              </span>
              <span className="shp-mult num-font">
                {run.floorCleared
                  ? run.currentFloor >= run.maxFloors
                    ? '密室已肃清 → 尽头凯旋'
                    : '本层已清 → 右侧尽头楼梯'
                  : `推进段 ${run.segmentsTriggered}/${run.segmentsTotal} · 击杀 ${run.floorKills}/${run.floorTargetKills}`}
              </span>
            </div>
            <div className="shp-layers-row">
              <span className="shp-cur-label">{run.floorName}</span>
              <div className="shp-pips">
                {Array.from({ length: run.maxFloors }, (_, idx) => {
                  const fNum = idx + 1;
                  const isDone = run.floorsClearedThisRun.includes(fNum) || fNum < run.currentFloor;
                  const isCur = fNum === run.currentFloor && !run.floorCleared;
                  const isBoss = fNum === 4 || fNum === 8;
                  const isExtract = fNum === 2 || fNum === 4 || fNum === 6;
                  return (
                    <span
                      key={fNum}
                      className={`shp-pip ${isDone ? 'done' : isCur ? 'cur' : ''} ${isBoss ? 'boss' : ''} ${isExtract ? 'extract' : ''}`}
                      title={
                        fNum === 4
                          ? '第 4 层 · 小 Boss 目录管理员 + 撤离点'
                          : fNum === 8
                            ? '第 8 层 · 大 Boss 未完结古籍魔导书'
                            : isExtract
                              ? `第 ${fNum} 层（含撤离点）`
                              : `第 ${fNum} 层`
                      }
                    >
                      {fNum === 4 ? 'M' : fNum === 8 ? 'B' : fNum}
                    </span>
                  );
                })}
              </div>
            </div>
            {run.tutorialHint && !run.floorCleared && (
              <div className="floor-tut-bar">{run.tutorialHint}</div>
            )}
          </div>
        )}

        {boss && (
          <div className="boss-bar-wrap">
            <div className="boss-name-row">
              <span className="boss-name-left">
                <PxIcon bridge={bridge} name="icon_ui_crown" size="sm" />
                <span>{boss.name}</span>
              </span>
              {boss.staggerTimer > 0 ? (
                <span className="phase-badge stagger">破韧易伤 +45% ({boss.staggerTimer.toFixed(1)}s)</span>
              ) : (
                <span className="phase-badge">
                  {boss.isMiniBoss
                    ? boss.phase >= 2
                      ? '半血·纸页旋风解锁'
                      : '小 Boss'
                    : boss.phase === 3
                      ? '三阶段·狂暴墨浪'
                      : boss.phase === 2
                        ? '二阶段·书页刀刃'
                        : '一阶段'}
                </span>
              )}
            </div>
            <div className="boss-track">
              <div className="boss-fill" style={{ width: `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%` }} />
              <span className="boss-hp-num">
                {Math.ceil(boss.hp)} / {boss.maxHp}
              </span>
            </div>
            {boss.wardMax > 0 && (
              <div className={`boss-ward-track ${boss.staggerTimer > 0 ? 'broken' : ''}`}>
                <div
                  className="boss-ward-fill"
                  style={{
                    width: `${
                      boss.staggerTimer > 0
                        ? (boss.staggerTimer / 3.5) * 100
                        : Math.max(0, (boss.ward / boss.wardMax) * 100)
                    }%`,
                  }}
                />
                <span className="boss-ward-txt">
                  {boss.staggerTimer > 0
                    ? '韧性击破！倾泻爆发！'
                    : `星辉韧性 ${Math.ceil(boss.ward)}/${boss.wardMax}`}
                </span>
              </div>
            )}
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

      {/* Top Right: Walnut & Brass Quick-Nav Toolbar OR Dungeon Controls */}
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
              <span>强化/镶嵌</span>
            </button>
            <button className="qnav-btn" onClick={() => bridge.openModal('gear_shop')}>
              <PxIcon bridge={bridge} name="icon_ui_armory" size="sm" />
              <span>换装进阶</span>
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
              <span>旧书库</span>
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
                title="每两层（2/4/6层）肃清后可安全撤离并 100% 带走收获"
              >
                <PxIcon bridge={bridge} name="icon_ui_door" size="sm" />
                <span>{canExtract ? '安全撤离' : '2/4/6撤离'}</span>
              </button>
              <button className="qnav-icon" onClick={() => bridge.openModal('character')} title="查看行囊 (C)">
                <PxIcon bridge={bridge} name="icon_ui_bag" size="sm" />
              </button>
              <button className="qnav-icon" onClick={() => bridge.openModal('save_settings')} title="镜头与系统设置 (Esc)">
                <PxIcon bridge={bridge} name="icon_ui_gear" size="sm" />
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
          </div>
        )}
      </div>

      {/* Interactive Stairs / Extraction Altar Prompt CTA */}
      {inDungeon && sim.state === 'dungeon_playing' && sim.getNearbyDungeonInteractLabel() && (
        <button className="portal-interact-cta" onClick={() => bridge.interactDungeonExit()}>
          <PxIcon bridge={bridge} name="icon_ui_portal" size="sm" />
          <kbd>E</kbd>
          <span>{sim.getNearbyDungeonInteractLabel()}</span>
        </button>
      )}

      {/* Bottom Action Bar (Desktop only) */}
      {!bridge.showTouchControls() && inDungeon && sim.state === 'dungeon_playing' && (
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
              {input.autoFire ? '自动普攻' : '手动普攻'}
            </span>
          </button>
          {wpnType === 'gun' && (
            <button
              className={`pc-slot ${sim.player.reloadTimer > 0 ? 'cooling' : 'ready'}`}
              onClick={() => input.triggerVirtualReload()}
            >
              <kbd>R</kbd>
              <span className="inline-pair num-font">
                {sim.player.reloadTimer > 0
                  ? `换弹 ${sim.player.reloadTimer.toFixed(1)}s`
                  : `换弹 (${sim.player.ammo}/${sim.player.ammoMax})`}
              </span>
            </button>
          )}
          <button
            className={`pc-slot skill-slot ${sim.player.skillCd > 0 ? 'cooling' : 'ready'}`}
            onClick={() => input.triggerVirtualSkill()}
            title={`${activeSkill.desc}（推荐按 Shift 或 1 释放，避免触发 Edge 右键鼠标手势）`}
          >
            <kbd>SHIFT / 1</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name={activeSkill.iconKey} size="xs" />
              {sim.player.skillCd > 0 ? `${sim.player.skillCd.toFixed(1)}s` : activeSkill.name}
            </span>
          </button>
          <button
            className={`pc-slot ult-slot ${ultPct >= 100 ? 'ult-ready' : 'cooling'}`}
            onClick={() => input.triggerVirtualUlt()}
            title={activeUlt.desc}
          >
            <div className="ult-mini-fill" style={{ width: `${ultPct}%` }} />
            <kbd>T</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name={activeUlt.iconKey} size="xs" />
              {sim.player.chronosDomainTimer > 0
                ? `领域 ${sim.player.chronosDomainTimer.toFixed(1)}s`
                : ultPct >= 100
                  ? `${activeUlt.name.split('·')[0]}!`
                  : `奥义 ${ultPct}%`}
            </span>
          </button>
          <div className={`pc-slot ${sim.player.dashCd > 0 ? 'cooling' : ''}`}>
            <kbd>SPACE</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_ui_dash" size="xs" />
              {sim.player.dashCd > 0 ? `${sim.player.dashCd.toFixed(1)}s` : '翻滚'}
            </span>
          </div>
          <button
            className={`pc-slot ${sim.player.potionCd > 0 || p.potions <= 0 ? 'cooling' : ''}`}
            onClick={() => sim.tryUsePotion()}
          >
            <kbd>Q</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_potion" size="xs" />
              {sim.player.potionCd > 0 ? `${sim.player.potionCd.toFixed(1)}s` : `药×${p.potions}`}
            </span>
          </button>
        </div>
      )}

      {!bridge.showTouchControls() && inTown && (
        <div className="town-hint-pill">
          <kbd>WASD</kbd> 漫步学院广场 · 走近 NPC 按 <kbd>E</kbd> 交谈 · 北方入口进入第一章·旧书库 · <kbd>C</kbd> 行囊
        </div>
      )}

      {bridge.feedbackToast && (
        <div key={bridge.feedbackToast.id} className={`global-toast ${bridge.feedbackToast.ok ? 'ok' : 'err'}`}>
          {bridge.feedbackToast.text}
        </div>
      )}
    </div>
  );
};
