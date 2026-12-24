import { AudioEngine } from '../audio/audioEngine';
import { AWAKENINGS, CARDS, countCardTags, getActiveAwakenings, previewNewAwakenings, TAG_META } from '../content/cards';
import { InputManager } from '../platform/inputManager';
import { SaveManager } from '../platform/saveManager';
import { AssetRegistry } from '../render/assetRegistry';
import { MinimapRenderer } from '../render/minimapRenderer';
import { SimState } from '../sim/core/types';
import { GameSimulation } from '../sim/simulation';

const TIER_LABELS = {
  silver: '白银机制',
  gold: '黄金质变',
  prismatic: '✦ 棱彩神卡 ✦',
};

export class UIController {
  private lastState: SimState = 'title';
  private lastAwakenCount = -1;
  private noticeTimer: number | null = null;
  private debugVisible = false;
  private readonly minimap: MinimapRenderer;

  private readonly el = {
    screenTitle: document.getElementById('screen-title')!,
    titlePreview: document.getElementById('title-knight-preview') as HTMLCanvasElement,
    titleRecord: document.getElementById('title-record')!,
    btnStart: document.getElementById('btn-start-game')!,

    xpBarContainer: document.getElementById('xp-bar-container')!,
    xpBarFill: document.getElementById('xp-bar-fill')!,
    hud: document.getElementById('hud')!,
    heroIcon: document.getElementById('hud-hero-icon') as HTMLCanvasElement,
    levelPill: document.getElementById('hud-level-pill')!,
    hpFill: document.getElementById('hud-hp-fill')!,
    shieldFill: document.getElementById('hud-shield-fill')!,
    hpText: document.getElementById('hud-hp-text')!,
    awakenBadges: document.getElementById('hud-awaken-badges')!,
    floorLabel: document.getElementById('hud-floor-label')!,
    roomStatus: document.getElementById('hud-room-status')!,
    noticePill: document.getElementById('notice-pill')!,
    cardCount: document.getElementById('hud-card-count')!,
    statsStrip: document.getElementById('hud-stats-strip')!,

    bossHud: document.getElementById('boss-hud')!,
    bossName: document.getElementById('boss-name')!,
    bossPhaseTag: document.getElementById('boss-phase-tag')!,
    bossBarLag: document.getElementById('boss-bar-lag')!,
    bossBarFill: document.getElementById('boss-bar-fill')!,
    bossHpText: document.getElementById('boss-hp-text')!,

    btnBuildInfo: document.getElementById('btn-build-info')!,
    btnBgm: document.getElementById('btn-bgm')!,
    btnMute: document.getElementById('btn-mute')!,
    btnPause: document.getElementById('btn-pause')!,

    slotLmb: document.getElementById('slot-lmb')!,
    nameLmb: document.getElementById('name-lmb')!,
    slotDash: document.getElementById('slot-dash')!,
    cdDash: document.getElementById('cd-dash')!,
    cdTextDash: document.getElementById('cd-text-dash')!,

    screenDraft: document.getElementById('screen-draft')!,
    draftSubtitle: document.getElementById('draft-subtitle')!,
    draftTitle: document.getElementById('draft-title')!,
    btnReroll: document.getElementById('btn-reroll') as HTMLButtonElement,
    draftSynergyHint: document.getElementById('draft-synergy-hint')!,
    draftCards: document.getElementById('draft-cards')!,

    screenShrine: document.getElementById('screen-shrine')!,
    shrineOptions: document.getElementById('shrine-options')!,

    screenPause: document.getElementById('screen-pause')!,
    pauseAwakenings: document.getElementById('pause-awakenings')!,
    pauseCards: document.getElementById('pause-cards')!,
    btnResume: document.getElementById('btn-resume')!,
    btnRestartFromPause: document.getElementById('btn-restart-from-pause')!,

    screenEnd: document.getElementById('screen-end')!,
    endBadge: document.getElementById('end-badge')!,
    endTitle: document.getElementById('end-title')!,
    endDesc: document.getElementById('end-desc')!,
    endStats: document.getElementById('end-stats')!,
    endBuildSummary: document.getElementById('end-build-summary')!,
    btnEndless: document.getElementById('btn-endless')!,
    btnPlayAgain: document.getElementById('btn-play-again')!,
    btnBackTitle: document.getElementById('btn-back-title')!,

    debugPanel: document.getElementById('debug-panel')!,
    debugMetrics: document.getElementById('debug-metrics')!,
    dbgTpTreasure: document.getElementById('dbg-tp-treasure')!,
    dbgTpShrine: document.getElementById('dbg-tp-shrine')!,
    dbgTpBoss: document.getElementById('dbg-tp-boss')!,
    dbgGiveCard: document.getElementById('dbg-give-card')!,
  };

  constructor(
    private readonly sim: GameSimulation,
    private readonly assets: AssetRegistry,
    private readonly audio: AudioEngine,
    private readonly input: InputManager,
    private readonly save: SaveManager
  ) {
    this.minimap = new MinimapRenderer(document.getElementById('minimap-canvas') as HTMLCanvasElement);
    this.assets.drawIconToCanvas(this.el.titlePreview, 'knight');
    this.assets.drawIconToCanvas(this.el.heroIcon, 'knight');
    this.refreshTitleRecord();
    this.bindEvents();
  }

  private refreshTitleRecord(): void {
    const p = this.save.profile;
    if (p.runsPlayed > 0) {
      this.el.titleRecord.textContent = `历史记录：最高第 ${p.bestFloor} 层 · 通关 ${p.victories} 次 · 图鉴已解锁 ${p.discoveredCards.length}/${CARDS.length} 张机制卡`;
    } else {
      this.el.titleRecord.textContent = '3 大主题地牢层 · 宝箱房 / 祭坛房 / Boss 传送门 · 18 张机制质变卡';
    }
  }

  private bindEvents(): void {
    this.el.btnStart.addEventListener('click', () => {
      this.audio.init();
      this.audio.play('click');
      this.startNewRun();
    });

    this.el.slotLmb.addEventListener('click', () => this.toggleAutoFire());

    this.el.btnBgm.addEventListener('click', () => {
      this.audio.init();
      const on = this.audio.toggleBgm();
      this.el.btnBgm.style.opacity = on ? '1' : '0.45';
    });

    this.el.btnMute.addEventListener('click', () => {
      const muted = this.audio.toggleMute();
      this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.el.btnPause.addEventListener('click', () => this.togglePause());
    this.el.btnBuildInfo.addEventListener('click', () => this.togglePause());
    this.el.btnResume.addEventListener('click', () => this.togglePause());

    this.el.btnRestartFromPause.addEventListener('click', () => {
      this.el.screenPause.classList.add('hidden');
      this.startNewRun();
    });

    this.el.btnReroll.addEventListener('click', () => {
      if (this.sim.rerollDraft()) this.renderDraftScreen();
    });

    this.el.btnEndless.addEventListener('click', () => {
      this.el.screenEnd.classList.add('hidden');
      this.sim.enterEndlessMode();
    });

    this.el.btnPlayAgain.addEventListener('click', () => {
      this.el.screenEnd.classList.add('hidden');
      this.startNewRun();
    });

    this.el.btnBackTitle.addEventListener('click', () => {
      this.el.screenEnd.classList.add('hidden');
      this.el.hud.classList.add('hidden');
      this.el.xpBarContainer.classList.add('hidden');
      this.el.bossHud.classList.add('hidden');
      this.el.screenTitle.classList.remove('hidden');
      this.sim.state = 'title';
      this.audio.setBgmMode('idle');
      this.refreshTitleRecord();
    });

    // F3 Dev debug actions
    this.el.dbgTpTreasure.addEventListener('click', () => this.teleportToRoom('treasure'));
    this.el.dbgTpShrine.addEventListener('click', () => this.teleportToRoom('shrine'));
    this.el.dbgTpBoss.addEventListener('click', () => this.teleportToRoom('boss'));
    this.el.dbgGiveCard.addEventListener('click', () => {
      if (!this.sim.player) return;
      const card = CARDS[Math.floor(Math.random() * CARDS.length)];
      this.sim.grantCard(card);
    });
  }

  private teleportToRoom(type: 'treasure' | 'shrine' | 'boss'): void {
    if (!this.sim.player) return;
    const target = this.sim.floor.rooms.find((r) => r.type === type);
    if (!target) return;
    this.sim.player.x = target.cx;
    this.sim.player.y = target.cy + 55;
  }

  toggleAutoFire(): void {
    this.input.autoFire = !this.input.autoFire;
    this.el.nameLmb.textContent = this.input.autoFire ? '自动连射' : '手动射击';
    this.el.slotLmb.classList.toggle('auto-on', this.input.autoFire);
    this.audio.play('click');
  }

  toggleDebug(): void {
    this.debugVisible = !this.debugVisible;
    this.el.debugPanel.classList.toggle('hidden', !this.debugVisible);
  }

  startNewRun(): void {
    this.el.screenTitle.classList.add('hidden');
    this.el.screenDraft.classList.add('hidden');
    this.el.screenShrine.classList.add('hidden');
    this.el.screenPause.classList.add('hidden');
    this.el.screenEnd.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.xpBarContainer.classList.remove('hidden');
    this.lastAwakenCount = -1;
    this.el.awakenBadges.innerHTML = '';
    this.sim.startRun();
  }

  togglePause(): void {
    if (this.sim.state === 'playing') {
      this.sim.state = 'paused';
      this.renderPauseInspector();
      this.el.screenPause.classList.remove('hidden');
    } else if (this.sim.state === 'paused') {
      this.sim.state = 'playing';
      this.el.screenPause.classList.add('hidden');
    }
  }

  showNotice(text: string, kind: 'wave' | 'boss' | 'awakening' | 'room'): void {
    const el = this.el.noticePill;
    el.textContent = text;
    el.className = `notice-pill ${kind}`;
    if (this.noticeTimer !== null) window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      el.classList.add('hidden');
    }, kind === 'awakening' ? 3600 : 2500);
  }

  pickDraftCard(idx: number): void {
    if (this.sim.state !== 'draft') return;
    this.el.screenDraft.classList.add('hidden');
    this.sim.selectDraftCard(idx);
  }

  rerollDraft(): void {
    if (this.sim.rerollDraft()) this.renderDraftScreen();
  }

  private renderDraftScreen(): void {
    const sim = this.sim;
    const p = sim.player;

    if (sim.draftMode === 'starter') {
      this.el.draftSubtitle.textContent = '开局流派起步';
      this.el.draftTitle.textContent = '选择你的第一张核心机制卡';
    } else if (sim.draftMode === 'levelup') {
      this.el.draftSubtitle.textContent = `升级强化 · Lv.${sim.level}`;
      this.el.draftTitle.textContent = '挑选一张机制改写卡';
    } else if (sim.draftMode === 'chest') {
      this.el.draftSubtitle.textContent = '👑 开启黄金宝箱';
      this.el.draftTitle.textContent = '高阶机制卡三选一';
    } else {
      this.el.draftSubtitle.textContent = '🩸 神秘祭坛契约奖励';
      this.el.draftTitle.textContent = '高阶神卡三选一';
    }

    this.el.btnReroll.disabled = sim.draftRerollsLeft <= 0;
    this.el.btnReroll.textContent = `🎲 刷新 (${sim.draftRerollsLeft})`;

    const tagCounts = countCardTags(p.cards);
    this.el.draftSynergyHint.innerHTML = '';
    for (const aw of AWAKENINGS) {
      const cur = tagCounts[aw.tag] ?? 0;
      const active = cur >= aw.need;
      const pill = document.createElement('div');
      pill.className = 'synergy-progress-pill' + (active ? ' active' : '');
      pill.textContent = `${aw.icon} ${aw.name} ${Math.min(cur, aw.need)}/${aw.need}${active ? ' ✓已觉醒' : ''}`;
      this.el.draftSynergyHint.appendChild(pill);
    }

    this.el.draftCards.innerHTML = '';
    sim.currentDraftChoices.forEach((card, idx) => {
      const newAw = previewNewAwakenings(p.cards, card);
      const div = document.createElement('div');
      div.className = `draft-card tier-${card.tier}`;
      const tagsHtml = card.tags.map((t) => `<span class="card-tag">${TAG_META[t].label}</span>`).join('');
      const alertHtml =
        newAw.length > 0 ? `<div class="card-synergy-alert">⚡ 选此卡立刻觉醒：【${newAw[0].icon} ${newAw[0].name}】！</div>` : '';

      div.innerHTML = `
        <div class="card-hotkey">[${idx + 1}]</div>
        <div class="card-tier-badge">${TIER_LABELS[card.tier]}</div>
        <div class="card-icon-row">
          <div class="card-emoji">${card.emoji}</div>
          <div>
            <div class="card-name">${card.name}</div>
            <div class="card-tags">${tagsHtml}</div>
          </div>
        </div>
        <div class="card-desc">${card.desc}</div>
        ${alertHtml}
      `;
      div.addEventListener('click', () => this.pickDraftCard(idx));
      this.el.draftCards.appendChild(div);
    });
  }

  private renderShrineScreen(): void {
    this.el.shrineOptions.innerHTML = '';
    for (const opt of this.sim.shrineOptions) {
      const div = document.createElement('div');
      div.className = `draft-card ${opt.kind === 'sacrifice_prismatic' ? 'tier-prismatic' : opt.kind === 'upgrade_stats' ? 'tier-gold' : 'tier-silver'}`;
      div.innerHTML = `
        <div class="card-icon-row">
          <div class="card-emoji">${opt.icon}</div>
          <div class="card-name">${opt.title}</div>
        </div>
        <div class="card-desc">${opt.desc}</div>
      `;
      div.addEventListener('click', () => {
        this.el.screenShrine.classList.add('hidden');
        this.sim.chooseShrineOption(opt.id);
      });
      this.el.shrineOptions.appendChild(div);
    }
  }

  private renderPauseInspector(): void {
    const p = this.sim.player;
    this.el.pauseAwakenings.innerHTML = '';
    const active = getActiveAwakenings(p.cards);
    if (!active.length) {
      this.el.pauseAwakenings.innerHTML = '<div class="synergy-progress-pill">凑齐任意同系 3 张卡即可触发流派觉醒</div>';
    } else {
      for (const aw of active) {
        const el = document.createElement('div');
        el.className = 'synergy-progress-pill active';
        el.textContent = `${aw.icon} ${aw.name}：${aw.desc}`;
        this.el.pauseAwakenings.appendChild(el);
      }
    }
    this.el.pauseCards.innerHTML = '';
    for (const c of p.cards) {
      const mc = document.createElement('div');
      mc.className = `mini-card tier-${c.tier}`;
      mc.innerHTML = `<div class="mini-card-title">${c.emoji} ${c.name}</div><div>${c.desc}</div>`;
      this.el.pauseCards.appendChild(mc);
    }
  }

  private renderEndScreen(mode: 'victory' | 'gameover'): void {
    const sim = this.sim;
    const p = sim.player;
    const isWin = mode === 'victory';

    this.save.recordRunEnd({
      victory: isWin,
      floor: sim.floorIndex,
      level: sim.level,
      kills: sim.totalKills,
      cardIds: p.cards.map((c) => c.id),
    });

    this.el.endBadge.textContent = isWin ? '🏆 通关胜利' : '💀 试炼倒下';
    this.el.endTitle.textContent = isWin ? '你成功扫平三层地牢并屠灭炼狱红龙！' : `止步于第 ${sim.floorIndex} 层`;
    this.el.endDesc.textContent = isWin
      ? '三层像素地牢已全破！可以继续踏入无尽深渊（第 4 层起），无限叠卡挑战极限！'
      : '换套流派组合，再次踏入随机生成的全新地牢！';

    this.el.btnEndless.classList.toggle('hidden', !isWin);

    const mins = Math.floor(sim.runTime / 60);
    const secs = Math.floor(sim.runTime % 60);
    this.el.endStats.innerHTML = `
      <div class="stat-box"><div class="stat-box-val">第 ${sim.floorIndex} 层</div><div class="stat-box-lbl">到达层数</div></div>
      <div class="stat-box"><div class="stat-box-val">Lv.${sim.level}</div><div class="stat-box-lbl">最终等级</div></div>
      <div class="stat-box"><div class="stat-box-val">${sim.totalKills}</div><div class="stat-box-lbl">总击杀</div></div>
      <div class="stat-box"><div class="stat-box-val">${mins}:${secs < 10 ? '0' : ''}${secs}</div><div class="stat-box-lbl">用时</div></div>
    `;

    const awList = getActiveAwakenings(p.cards)
      .map((a) => `【${a.icon} ${a.name}】`)
      .join(' ');
    const cardNames = p.cards.map((c) => `${c.emoji}${c.name}`).join(' · ') || '无';
    this.el.endBuildSummary.innerHTML = `
      <div><b>本局种子：</b>#${sim.seed} &nbsp;|&nbsp; <b>已激活觉醒：</b><span style="color:#ffd452">${awList || '无'}</span></div>
      <div><b>机制卡组 (${p.cards.length} 张)：</b>${cardNames}</div>
    `;
  }

  sync(fps: number): void {
    const sim = this.sim;

    // Detect state transitions cleanly
    if (sim.state !== this.lastState) {
      this.lastState = sim.state;
      if (sim.state === 'draft') {
        this.renderDraftScreen();
        this.el.screenDraft.classList.remove('hidden');
      } else {
        this.el.screenDraft.classList.add('hidden');
      }

      if (sim.state === 'shrine') {
        this.renderShrineScreen();
        this.el.screenShrine.classList.remove('hidden');
      } else {
        this.el.screenShrine.classList.add('hidden');
      }

      if (sim.state === 'victory' || sim.state === 'gameover') {
        this.renderEndScreen(sim.state);
        this.el.screenEnd.classList.remove('hidden');
      }
    }

    if (!sim.player || sim.state === 'title') return;
    const p = sim.player;
    const maxHp = sim.stats.get('maxHp');

    this.el.xpBarFill.style.width = `${Math.min(100, (sim.xp / Math.max(1, sim.xpToNext)) * 100)}%`;
    this.el.levelPill.textContent = `Lv.${sim.level}`;

    this.el.hpFill.style.width = `${Math.max(0, Math.min(100, (p.hp / maxHp) * 100))}%`;
    this.el.shieldFill.style.width = `${Math.max(0, Math.min(100, (p.shield / maxHp) * 100))}%`;
    this.el.hpText.textContent =
      p.shield > 0 ? `${Math.ceil(p.hp)} / ${Math.round(maxHp)} (+${Math.round(p.shield)})` : `${Math.ceil(p.hp)} / ${Math.round(maxHp)}`;

    this.el.cardCount.textContent = String(p.cards.length);

    // Floor & current room status
    this.el.floorLabel.textContent = sim.floorIndex > 3 ? `无尽第 ${sim.floorIndex} 层` : sim.biome.name;
    const room = sim.floor.rooms[sim.activeRoomId];
    const activeCount = sim.enemies.length + sim.spawnPortals.length;
    if (room?.state === 'locked') {
      this.el.roomStatus.textContent = `激战中 · 剩余 ${activeCount}`;
    } else if (sim.portal?.active) {
      this.el.roomStatus.textContent = '🌀 传送门已开启';
    } else if (room?.type === 'treasure') {
      this.el.roomStatus.textContent = '👑 宝箱房';
    } else if (room?.type === 'shrine') {
      this.el.roomStatus.textContent = '🕯️ 神秘祭坛';
    } else {
      const cleared = sim.floor.rooms.filter((r) => r.state === 'cleared').length;
      this.el.roomStatus.textContent = `探索 ${cleared}/${sim.floor.rooms.length} 房`;
    }

    if (this.lastAwakenCount !== p.awakenings.size) {
      this.lastAwakenCount = p.awakenings.size;
      this.el.awakenBadges.innerHTML = '';
      for (const aw of AWAKENINGS) {
        if (p.awakenings.has(aw.id)) {
          const sp = document.createElement('span');
          sp.className = 'awaken-chip';
          sp.textContent = `${aw.icon} ${aw.name}`;
          this.el.awakenBadges.appendChild(sp);
        }
      }
    }

    // Boss bar
    const boss = sim.enemies.find((e) => e.isBoss);
    if (boss) {
      this.el.bossHud.classList.remove('hidden');
      this.el.bossName.textContent = boss.name;
      this.el.bossPhaseTag.classList.toggle('hidden', boss.phase < 2);
      const pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      this.el.bossBarFill.style.width = `${pct}%`;
      this.el.bossBarLag.style.width = `${pct}%`;
      this.el.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
    } else {
      this.el.bossHud.classList.add('hidden');
    }

    // Dash CD
    const maxDashCd = sim.stats.get('dashCd');
    if (p.dashCd <= 0.01) {
      this.el.slotDash.classList.add('ready');
      this.el.cdDash.style.height = '0%';
      this.el.cdTextDash.textContent = '';
    } else {
      this.el.slotDash.classList.remove('ready');
      this.el.cdDash.style.height = `${Math.min(100, (p.dashCd / maxDashCd) * 100)}%`;
      this.el.cdTextDash.textContent = p.dashCd.toFixed(1);
    }

    // Stats strip
    const dmg = Math.round(sim.getEffectiveDamage());
    const aspd = (sim.getEffectiveAttackSpeed() * 100).toFixed(0);
    const crit = Math.round(sim.stats.get('critChance') * 100);
    const ls = Math.round(sim.stats.get('lifesteal') * 100);
    const orbs = sim.getEffectiveOrbCount();
    this.el.statsStrip.textContent =
      `攻击 ${dmg} · 攻速 ${aspd}% · 暴击 ${crit}%` + (ls > 0 ? ` · 吸血 ${ls}%` : '') + (orbs > 0 ? ` · 魂球 ${orbs}` : '');

    // Minimap & F3 Debug Panel
    this.minimap.render(sim);
    if (this.debugVisible) {
      this.el.debugMetrics.textContent =
        `FPS: ${fps.toFixed(0)} | Seed: #${sim.seed}\n` +
        `Floor: ${sim.floorIndex} (${sim.floor.biome}) | Room: #${sim.activeRoomId} (${room?.type}/${room?.state})\n` +
        `Enemies: ${sim.enemies.length} | PProj: ${sim.playerProjectiles.activeCount} | EProj: ${sim.enemyProjectiles.activeCount}`;
    }
  }
}
