import React, { useEffect, useState } from 'react';
import { GameBridge } from './gameBridge';
import { CharacterModal } from './components/CharacterModal';
import { ForgeModal } from './components/ForgeModal';
import { HudOverlay } from './components/HudOverlay';
import { TitleScreen } from './components/TitleScreen';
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

  const { sim } = bridge;

  return (
    <>
      {/* Animated WebGL2 + Shimmer Title Screen */}
      {sim.sceneMode === 'title' && <TitleScreen bridge={bridge} />}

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
