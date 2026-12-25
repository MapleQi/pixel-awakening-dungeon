import React from 'react';
import { GameBridge } from '../gameBridge';

interface Props {
  bridge: GameBridge;
}

const SHOWCASE_WEAPONS = [
  { key: 'icon_wpn_pen', label: '钢笔剑' },
  { key: 'icon_wpn_cube', label: '魔方枪' },
  { key: 'icon_wpn_cannon', label: '爆裂炮' },
  { key: 'icon_wpn_staff', label: '星辉杖' },
];

export const TitleScreen: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer, audio } = bridge;
  const p = sim.profile;
  const hasProgress = p.level > 1 || p.stats.totalKills > 0 || p.completedQuests.length > 0;

  const onBackdropClick = (e: React.PointerEvent<HTMLDivElement>) => {
    renderer.spawnTitleBurst(e.clientX, e.clientY);
    audio.play('pickup');
  };

  return (
    <div className="title-overlay" onPointerDown={onBackdropClick}>
      <div className="title-stage" onPointerDown={(e) => e.stopPropagation()}>
        {/* Left / Top Animated Hero & Weapons Showcase Pedestal */}
        <div
          className="title-pedestal"
          onPointerDown={(e) => {
            renderer.spawnTitleBurst(e.clientX, e.clientY);
            audio.play('pickup');
          }}
          title="点击触发星辉爆发特效！"
        >
          <div className="pedestal-ring ring-outer" />
          <div className="pedestal-ring ring-inner" />
          <div className="pedestal-glow" />

          <img
            src={renderer.assets.getIconUrl('student')}
            alt="星辉见习生"
            className="pedestal-hero"
          />
          <img
            src={renderer.assets.getIconUrl('pet_cat')}
            alt="流浪橘座校猫"
            className="pedestal-cat"
          />

          <div className="pedestal-weapons">
            {SHOWCASE_WEAPONS.map((w, idx) => (
              <div
                key={w.key}
                className={`orbit-wpn orbit-${idx}`}
                style={{ animationDelay: `${idx * 0.45}s` }}
                title={w.label}
              >
                <img src={renderer.assets.getIconUrl(w.key)} alt={w.label} className="item-px-icon sm" />
              </div>
            ))}
          </div>
        </div>

        {/* Right / Main Title Panel */}
        <div className="title-card">
          <div className="title-act-pill">
            <span className="sparkle-dot">✦</span> 第一幕 · 星辉魔导学院 ⟶ 第二幕 · 第 99 号异象大厦{' '}
            <span className="sparkle-dot">✦</span>
          </div>

          <div className="logo-wrap">
            <span className="logo-star s1">✦</span>
            <h1 className="game-logo">星辉异象录</h1>
            <span className="logo-star s2">✦</span>
          </div>
          <div className="logo-en">STARLIGHT ANOMALY CHRONICLES · PIXEL LOOT ARPG</div>

          <p className="title-desc">
            逛可走动的像素魔法学院、刷 4 大生态秘境爆冲天光柱神装、自由加点 + 稳健保底强化 + 机制符文石镶嵌，带着橘座校猫从新生打到毕业，直指第 99 号异象大厦！
          </p>

          <div className="title-feature-strip">
            <span style={{ animationDelay: '0.06s' }}>🏛️ 像素主城自由逛</span>
            <span style={{ animationDelay: '0.14s' }}>⚔️ 4类武器 · 光柱掉宝</span>
            <span style={{ animationDelay: '0.22s' }}>🔨 保底强化 · 符文镶嵌</span>
            <span style={{ animationDelay: '0.30s' }}>🐾 橘座校猫 · 套装称号</span>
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
              {hasProgress
                ? `▶ 继续冒险 · Lv.${p.level}（⚡ 战力 ${sim.build.combatPower}）`
                : '✨ 踏入星辉魔导学院'}
            </button>
            <button className="act-btn glass-btn" onClick={() => bridge.toggleFullscreen()}>
              ⛶ 全屏横屏
            </button>
            <button className="act-btn glass-btn" onClick={() => bridge.openModal('save_settings')}>
              💾 存档管理
            </button>
          </div>

          <div className="title-ctrl-hint">
            PC：WASD 移动 · 左键/F 攻击 · Space 翻滚 · Q 喝药 · E 交互 · C 背包 ｜ 手机横屏双摇杆 · 点击星空放烟花 ✨
          </div>
        </div>
      </div>
    </div>
  );
};
