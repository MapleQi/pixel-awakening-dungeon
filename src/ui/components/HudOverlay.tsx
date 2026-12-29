import React, { useEffect, useState } from 'react';
import { getMainQuest } from '../../content/quests/quests';
import {
  FIXED_SKILL_LIST,
  getUltimateSkill,
  isFixedSkillUnlocked,
  isUltimateSkillUnlocked,
} from '../../content/skills/skills';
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

  const mainQuest = p.completedQuests.includes(p.activeMainQuestId) ? null : getMainQuest(p.activeMainQuestId);
  const questReady = isMainQuestReadyToClaim(p);
  const canExtract = sim.canSafeExtract();
  const boss = sim.activeBoss && sim.activeBoss.hp > 0 ? sim.activeBoss : null;
  const bossCast = (() => {
    if (!boss || boss.staggerTimer > 0) return null;
    const st = boss.aiState;
    const labCasts: Record<string,string> = {
      drink: '狂暴药剂 · 星辉冲击可打断', ring_bell: '摇铃召唤 · 留意侧门',
      throw_green: '绿瓶 · 避开酸液', throw_purple: '紫瓶 · 爆裂药剂瓶', throw_red: '红瓶 · 强化实验体',
      tentacle: '触手拍击 · 离开扇形', reactor_grid: '爆炸格 · 寻找安全空隙', reactor_rain: '酸液弹幕 · 移出绿圈',
    };
    if (boss.aiSubTimer > 0 && labCasts[st]) {
      const duration = st === 'drink' ? 3 : st.startsWith('throw') ? 0.95 : 1;
      return { label: labCasts[st], remain: boss.aiSubTimer, pct: 100*(1-boss.aiSubTimer/duration), tone: 'danger' as const };
    }
    if (st === 'ink_wave_windup') {
      return {
        label: '全屏墨浪 · 立即进入青色安全扇区！',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 1.05) * 100)),
        tone: 'safe' as const,
      };
    }
    if (st === 'ink_wave_second') {
      return {
        label: '二段墨浪 · 安全扇区已顺转！',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.55) * 100)),
        tone: 'safe' as const,
      };
    }
    if (st === 'ink_burst_windup') {
      return {
        label: boss.aiSubTimer <= 0.28 ? '墨弹三连 · 弹道锁定！横向侧移' : '墨弹三连 · 三向射线瞄准',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.85) * 100)),
        tone: 'danger' as const,
      };
    }
    if (st === 'catalog_ink_windup') {
      return {
        label: '高能墨弹 · 避开红色预警线',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.85) * 100)),
        tone: 'danger' as const,
      };
    }
    if (st === 'whirlwind_windup') {
      return {
        label: '纸页旋风 · 360° 弹幕爆发蓄力',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.85) * 100)),
        tone: 'danger' as const,
      };
    }
    if (st === 'strike_windup') {
      return {
        label: '目录重击 · 撤出红圈范围',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.85) * 100)),
        tone: 'danger' as const,
      };
    }
    if (st === 'summon_windup') {
      return {
        label: '召唤仪式 · 即将唤出书库随从',
        remain: Math.max(0, boss.aiSubTimer),
        pct: Math.max(0, Math.min(100, (1 - boss.aiSubTimer / 0.9) * 100)),
        tone: 'summon' as const,
      };
    }
    const bladeZone = sim.zones.find((z) => z.kind === 'enemy_bomb' && z.source?.includes('书页刀刃'));
    if (bladeZone) {
      return {
        label: '书页刀刃 · 躲开地面落点红圈',
        remain: Math.max(0, bladeZone.life),
        pct: Math.max(0, Math.min(100, (1 - bladeZone.life / Math.max(0.05, bladeZone.maxLife)) * 100)),
        tone: 'danger' as const,
      };
    }
    return null;
  })();
  const activeUlt = getUltimateSkill(p.activeUltimateId);
  const ultUnlocked = isUltimateSkillUnlocked(p, activeUlt.id);
  const ultCd = Math.max(0, sim.player.ultCd);

  const wpnType = b.weaponArchetype;
  const isTouchUi = bridge.showTouchControls();
  const tutorialHintText = run?.tutorialHint
    ? isTouchUi && sim.currentChapter.index === 1 && run.currentFloor === 1
      ? '教学：左侧摇杆移动 · 右下攻击/拖瞄 · 击败纸页小鬼拾取学分币与材料，推进至尽头楼梯！'
      : run.tutorialHint
    : null;
  const noticeDisplayText = bridge.notice
    ? isTouchUi
      ? bridge.notice.text.replace(/Space\s*冲刺/g, '右下冲刺键').replace(/按\s*E/g, '点交互键')
      : bridge.notice.text
    : null;

  return (
    <div className={`hud-root ${inDungeon ? 'in-library' : ''} ${boss ? 'in-boss-fight' : ''}`}>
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

            {/* Weapon Characteristic Strip */}
            {inDungeon && (
              <div className="wpn-resource-row">
                {wpnType === 'sword' && (
                  <span className="wpn-res-badge flame">{p.swordArt === 'dual' ? '双刃剑舞 · 70% × 快挥' : '火焰附加 · 点燃 25%/秒 × 3 秒'}</span>
                )}
                {wpnType === 'gun' && (
                  <span className="wpn-res-badge gun-tag">魔导手铳：高频连射 · 不穿透（无换弹）</span>
                )}
                {wpnType === 'staff' && (
                  <span className="wpn-res-badge staff-tag">爆裂法杖：蓄球范围爆炸（无耗蓝）</span>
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
                  袋内 +{sim.runLoot.creditsCollected}币 · +{sim.runLoot.materialsCollected[sim.currentChapter.index === 2 ? 'mat_alchemy' : 'mat_enhance'] ?? 0}材
                  {sim.runLoot.gemsCollected.length > 0 ? ` · +${sim.runLoot.gemsCollected.length}宝` : ''}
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
                <span>{sim.currentChapter.name}</span>
              </span>
              <span className="shp-mult num-font">
                {run.floorCleared
                  ? run.currentFloor >= run.maxFloors
                    ? '密室已肃清 → 尽头凯旋/撤离'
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
                  const isExtract = fNum === 4 || fNum === 8;
                  return (
                    <span
                      key={fNum}
                      className={`shp-pip ${isDone ? 'done' : isCur ? 'cur' : ''} ${isBoss ? 'boss' : ''} ${isExtract ? 'extract' : ''}`}
                      title={
                        fNum === 4
                          ? `第 4 层 · ${sim.currentChapter.miniBossName}（存档点 / 撤离点）`
                          : fNum === 8
                            ? `第 8 层 · ${sim.currentChapter.bossName}（存档点 / 撤离点）`
                            : `第 ${fNum} 层`
                      }
                    >
                      {fNum === 4 ? 'M' : fNum === 8 ? 'B' : fNum}
                    </span>
                  );
                })}
              </div>
            </div>
            {tutorialHintText && !run.floorCleared && <div className="floor-tut-bar">{tutorialHintText}</div>}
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
                  {boss.brain === 'boss_reactor' ? (boss.phase === 3 ? '核心暴露 +30%' : boss.phase === 2 ? '酸液涨潮' : '触手与酸液')
                    : boss.brain === 'lab_supervisor' ? (boss.lab?.enraged ? '狂暴' : '实验主管')
                    : boss.aiState === 'ink_wave_windup' || boss.aiState === 'ink_wave_second'
                    ? '墨浪 · 躲入青色扇区'
                    : boss.isMiniBoss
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
            {bossCast && (
              <div className={`boss-cast-strip tone-${bossCast.tone}`}>
                <div className="boss-cast-fill" style={{ width: `${bossCast.pct}%` }} />
                <span className="boss-cast-txt">
                  <span>{bossCast.label}</span>
                  <b className="num-font">{bossCast.remain.toFixed(1)}s</b>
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

        {bridge.notice && noticeDisplayText && (
          <div key={bridge.notice.id} className={`notice-toast kind-${bridge.notice.kind}`}>
            {noticeDisplayText}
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
              <span>章节</span>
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
                title="打通第 4 层或第 8 层后可安全撤离并 100% 带走收获"
              >
                <PxIcon bridge={bridge} name="icon_ui_door" size="sm" />
                <span>{canExtract ? '安全撤离' : '4/8层撤离'}</span>
              </button>
              <button className="qnav-icon" onClick={() => bridge.openModal('character')} title="查看行囊与技能 (C)">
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
            title="自动攻击默认关闭，按 F 或点击切换"
          >
            <kbd>LMB/F</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" />
              {input.autoFire ? '自动:开' : '手动普攻'}
            </span>
          </button>

          {/* 3 Fixed Progressive Skills */}
          {FIXED_SKILL_LIST.map((sk) => {
            const unlocked = isFixedSkillUnlocked(p, sk.id);
            const cd = Math.max(0, sim.player.skillCds[sk.slotIndex]);
            const isFrenzyOn = sk.id === 'starlight_frenzy' && sim.player.frenzyTimer > 0;
            return (
              <button
                key={sk.id}
                className={`pc-slot skill-slot ${!unlocked ? 'locked' : isFrenzyOn ? 'active' : cd > 0 ? 'cooling' : 'ready'}`}
                onClick={() => input.triggerVirtualSkill(sk.slotIndex)}
                title={unlocked ? sk.desc : `未解锁：${sk.unlockHint}`}
              >
                <kbd>{sk.slotIndex === 0 ? '1/SHIFT' : sk.keyLabel}</kbd>
                <span className="inline-pair">
                  <PxIcon bridge={bridge} name={unlocked ? sk.iconKey : 'icon_ui_lock'} size="xs" />
                  {!unlocked
                    ? `${sk.name}(锁)`
                    : isFrenzyOn
                      ? `狂暴 ${sim.player.frenzyTimer.toFixed(1)}s`
                      : cd > 0
                        ? `${cd.toFixed(1)}s`
                        : sk.name}
                </span>
              </button>
            );
          })}

          {/* Cooldown-based Ultimate (45s CD, NO energy!) */}
          <button
            className={`pc-slot ult-slot ${!ultUnlocked ? 'locked' : ultCd <= 0 ? 'ult-ready' : 'cooling'}`}
            onClick={() => input.triggerVirtualUlt()}
            title={ultUnlocked ? activeUlt.desc : `未解锁：${activeUlt.unlockHint}`}
          >
            <kbd>T</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name={ultUnlocked ? activeUlt.iconKey : 'icon_ui_lock'} size="xs" />
              {!ultUnlocked ? `${activeUlt.name}(锁)` : ultCd > 0 ? `${Math.ceil(ultCd)}s` : `${activeUlt.name}!`}
            </span>
          </button>

          <div className={`pc-slot ${sim.player.dashCd > 0 ? 'cooling' : ''}`} title="朝移动方向冲刺，无敌 0.3 秒，冷却 3 秒">
            <kbd>SPACE</kbd>
            <span className="inline-pair">
              <PxIcon bridge={bridge} name="icon_ui_dash" size="xs" />
              {sim.player.dashCd > 0 ? `${sim.player.dashCd.toFixed(1)}s` : '冲刺'}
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
          <kbd>WASD</kbd> 漫步学院广场 · 走近 NPC 按 <kbd>E</kbd> 交谈 · 北方入口选择章节 · <kbd>C</kbd> 行囊与技能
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
