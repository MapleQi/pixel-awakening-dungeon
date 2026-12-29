import React from 'react';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

export const TitleScreen: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer, audio } = bridge;
  const p = sim.profile;
  const hasProgress = p.starterWeaponChosen && (p.ch1MaxClearedFloor > 0 || p.stats.totalKills > 0 || p.credits > 0);

  const onBackdropClick = (e: React.PointerEvent<HTMLDivElement>) => {
    renderer.spawnTitleBurst(e.clientX, e.clientY);
    audio.play('pickup');
  };

  return (
    <div className="title-overlay" onPointerDown={onBackdropClick}>
      <div className="title-stage" onPointerDown={(e) => e.stopPropagation()}>
        <div
          className="title-pedestal"
          role="img"
          aria-label="立体旧书库卷宗，见习生和橘座校猫站在打开的魔导书上"
          onPointerDown={(e) => {
            renderer.spawnTitleBurst(e.clientX, e.clientY);
            audio.play('pickup');
          }}
        />

        {/* Right: Walnut-Bound Aged Parchment Academy Proclamation */}
        <div className="title-card">
          <span className="title-rivet tl" />
          <span className="title-rivet tr" />
          <span className="title-rivet bl" />
          <span className="title-rivet br" />

          <div className="title-crest-bar">
            <PxIcon bridge={bridge} name="icon_ui_crest" size="crest" alt="星辉魔导学院纹章" />
            <div className="title-act-ribbon">
              <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
              <span>旧书库地窖　·　炼金实验楼</span>
            </div>
          </div>

          <div className="logo-wrap">
            <h1 className="game-logo">星辉异象录</h1>
            <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="lg" />
          </div>
          <div className="logo-en">STARLIGHT ANOMALY CHRONICLES</div>

          <p className="title-desc">
            熄灯铃响过，旧书库里却传来翻页声。带上你的第一把武器，穿过八层书架迷廊，找到那本还在书写自己结局的魔导书。
          </p>

          <div className="title-feature-strip">
            <span><PxIcon bridge={bridge} name="icon_ui_sword" size="xs" /> 剑 · 手铳 · 法杖</span>
            <span><PxIcon bridge={bridge} name="icon_ui_door" size="xs" /> 第 4、8 层撤离</span>
            <span><PxIcon bridge={bridge} name="icon_ui_anvil" size="xs" /> 强化与进阶</span>
          </div>

          <div className="title-actions">
            <button
              className="act-btn primary big-start sheen-btn"
              onClick={(e) => {
                renderer.spawnTitleBurst(e.clientX, e.clientY);
                bridge.enterAcademyTown();
              }}
            >
              <span className="btn-sheen" />
              <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="md" />
              {hasProgress ? (
                <span>
                  继续探索 · {p.enteredCh2 ? '炼金实验楼' : '旧书库'} <b className="num-font">已通关 {p.enteredCh2 ? p.ch2MaxClearedFloor : p.ch1MaxClearedFloor}/8 层</b>（战力{' '}
                  <b className="num-font">{sim.build.combatPower}</b>）
                </span>
              ) : (
                <span>踏入星辉魔导学院</span>
              )}
            </button>
            <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="sm" /> 全屏
            </button>
            <button className="act-btn" onClick={() => bridge.openModal('save_settings')}>
              <PxIcon bridge={bridge} name="icon_ui_save" size="sm" /> 存档
            </button>
          </div>

          <div className="title-ctrl-hint">
            PC：WASD 移动 · 左键攻击 · F 自动攻击 · 1/Shift/右键 技能1 · 2/3 技能 · T 大招 · Space 冲刺 · Q 喝药 · E 交互 · C 行囊 ｜ 手机横屏双摇杆
          </div>
        </div>
      </div>
    </div>
  );
};
