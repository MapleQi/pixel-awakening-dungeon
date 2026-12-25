import React, { useEffect, useState } from 'react';
import { GameBridge } from './gameBridge';
import { CharacterModal } from './components/CharacterModal';
import { ForgeModal } from './components/ForgeModal';
import { HudOverlay } from './components/HudOverlay';
import {
  PetsTitlesModal,
  PortalModal,
  QuestModal,
  SaveSettingsModal,
  SettlementOverlay,
  ShopModal,
  TowerPreviewModal,
} from './components/TownModals';
import { VirtualControls } from './components/VirtualControls';

interface Props {
  bridge: GameBridge;
}

export const App: React.FC<Props> = ({ bridge }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = bridge.subscribe(() => setTick((t) => t + 1));
    // Smooth 12Hz HUD refresh while actively playing so HP/CD/minimap stay silky without stressing React
    const timer = window.setInterval(() => {
      if (bridge.sim.sceneMode !== 'title') {
        setTick((t) => t + 1);
      }
    }, 85);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [bridge]);

  const { sim, renderer } = bridge;
  const p = sim.profile;
  const hasProgress = p.level > 1 || p.stats.totalKills > 0 || p.completedQuests.length > 0;

  return (
    <>
      {/* Title Screen */}
      {sim.sceneMode === 'title' && (
        <div className="title-overlay">
          <div className="title-card">
            <div className="title-top-row">
              <img src={renderer.assets.getIconUrl('student')} alt="protagonist" className="title-hero-img" />
              <div className="title-copy">
                <div className="title-act-pill">第一幕 · 星辉魔导学院 → 第二幕 · 第 99 号异象大厦</div>
                <h1>星辉异象录</h1>
                <p>
                  原创双幕像素刷宝养成 ARPG · 逛学院主城、硬核刷本爆光柱神装、自由加点、稳健保底强化与机制符文镶嵌！
                </p>
              </div>
            </div>

            <div className="title-feature-strip">
              <span>🏛️ 可走动像素主城</span>
              <span>⚔️ 4类武器 · 光柱掉宝</span>
              <span>🔨 打造 / 保底强化 / 符文镶嵌</span>
              <span>🐾 橘座校猫 & 称号套装</span>
            </div>

            <div className="title-actions">
              <button className="act-btn primary big-start" onClick={() => bridge.enterAcademyTown()}>
                {hasProgress ? `▶ 继续冒险（Lv.${p.level} · 战力 ${sim.build.combatPower}）` : '✨ 踏入星辉魔导学院'}
              </button>
              <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
                ⛶ 全屏横屏
              </button>
              <button className="act-btn" onClick={() => bridge.openModal('save_settings')}>
                💾 存档导入
              </button>
            </div>

            <div className="title-ctrl-hint">
              PC：WASD 移动 · 左键/F 攻击 · Space 翻滚 · Q 喝药 · E 交互 · C 背包 ｜ 手机：横屏自动切出双摇杆
            </div>
          </div>
        </div>
      )}

      {/* Active Game HUD */}
      {sim.sceneMode !== 'title' && <HudOverlay bridge={bridge} />}

      {/* Mobile Landscape Virtual Controls (hidden whenever a modal or settlement is open) */}
      {sim.sceneMode !== 'title' &&
        bridge.showTouchControls() &&
        bridge.modal === 'none' &&
        !bridge.settlement && <VirtualControls bridge={bridge} />}

      {/* RPG Modals */}
      {bridge.modal === 'character' && <CharacterModal bridge={bridge} />}
      {bridge.modal === 'forge' && <ForgeModal bridge={bridge} />}
      {bridge.modal === 'shop' && <ShopModal bridge={bridge} />}
      {bridge.modal === 'quest' && <QuestModal bridge={bridge} />}
      {bridge.modal === 'portal' && <PortalModal bridge={bridge} />}
      {bridge.modal === 'pets_titles' && <PetsTitlesModal bridge={bridge} />}
      {bridge.modal === 'tower_preview' && <TowerPreviewModal bridge={bridge} />}
      {bridge.modal === 'save_settings' && <SaveSettingsModal bridge={bridge} />}

      {/* Dungeon Settlement Overlay */}
      {bridge.settlement && <SettlementOverlay bridge={bridge} />}

      {/* Mobile Portrait Orientation Guard (Auto-Pauses Combat!) */}
      {bridge.isPortraitBlocked && (
        <div className="portrait-guard">
          <div className="pg-box">
            <div className="pg-icon">📱↻</div>
            <h2>请将手机横屏游玩</h2>
            <p>《星辉异象录》专为宽屏与手机横屏双摇杆设计，当前战斗已自动安全暂停，旋转回横屏即可无缝继续！</p>
            <button className="act-btn primary" onClick={() => bridge.toggleFullscreen()}>
              尝试全屏横屏
            </button>
          </div>
        </div>
      )}
    </>
  );
};
