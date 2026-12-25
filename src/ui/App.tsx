import React, { useEffect, useState } from 'react';
import { GameBridge } from './gameBridge';
import { CharacterModal } from './components/CharacterModal';
import { ForgeModal } from './components/ForgeModal';
import { GearShopModal } from './components/GearShopModal';
import { HudOverlay } from './components/HudOverlay';
import { PxIcon } from './components/PxIcon';
import { SpireChoiceModal } from './components/SpireChoiceModal';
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

/**
 * Root UI Shell — Event-Driven Only!
 * Subscribes strictly to discrete UI state changes (modal open/close, gear mutations,
 * notices, scene switches). High-frequency 12Hz HP/CD/minimap ticks are isolated inside
 * HudOverlay and VirtualControls so heavy Grimoire modals never re-render needlessly!
 */
export const App: React.FC<Props> = ({ bridge }) => {
  const [, setVersion] = useState(0);

  useEffect(() => {
    return bridge.subscribe(() => setVersion((v) => v + 1));
  }, [bridge]);

  const { sim } = bridge;

  return (
    <>
      {/* Illuminated Grimoire & Brass Orrery Title Screen */}
      {sim.sceneMode === 'title' && <TitleScreen bridge={bridge} />}

      {/* Active Game HUD (manages its own isolated 12Hz HP/minimap refresh) */}
      {sim.sceneMode !== 'title' && <HudOverlay bridge={bridge} />}

      {/* Mobile Landscape Virtual Controls (hidden whenever a modal, spire choice, or settlement is open) */}
      {sim.sceneMode !== 'title' &&
        bridge.showTouchControls() &&
        bridge.modal === 'none' &&
        sim.state !== 'spire_choice' &&
        !bridge.settlement && <VirtualControls bridge={bridge} />}

      {/* Between-Layers Astral Spire Risk-Reward Choice Modal */}
      {sim.state === 'spire_choice' && !bridge.settlement && <SpireChoiceModal bridge={bridge} />}

      {/* Open Grimoire RPG Modals (re-render ONLY on explicit UI/profile mutations) */}
      {bridge.modal === 'character' && <CharacterModal bridge={bridge} />}
      {bridge.modal === 'forge' && <ForgeModal bridge={bridge} />}
      {bridge.modal === 'gear_shop' && <GearShopModal bridge={bridge} />}
      {bridge.modal === 'shop' && <ShopModal bridge={bridge} />}
      {bridge.modal === 'quest' && <QuestModal bridge={bridge} />}
      {bridge.modal === 'portal' && <PortalModal bridge={bridge} />}
      {bridge.modal === 'pets_titles' && <PetsTitlesModal bridge={bridge} />}
      {bridge.modal === 'tower_preview' && <TowerPreviewModal bridge={bridge} />}
      {bridge.modal === 'save_settings' && <SaveSettingsModal bridge={bridge} />}

      {/* Dungeon Settlement Overlay */}
      {bridge.settlement && <SettlementOverlay bridge={bridge} />}

      {/* Black-Hole Astrolabe Layer-Warp Transition Curtain */}
      {bridge.spireWarp && (
        <div
          key={bridge.spireWarp.id}
          className={`spire-warp-curtain ${bridge.spireWarp.isBoss ? 'boss-warp' : ''}`}
        >
          <div className="swc-vortex-ring outer" />
          <div className="swc-vortex-ring inner" />
          <div className="swc-core-glow" />
          <div className="swc-card">
            <div className="swc-layer-num num-font">
              LAYER {bridge.spireWarp.layer} / {bridge.spireWarp.maxLayers}
            </div>
            <div className="swc-title">{bridge.spireWarp.eventName}</div>
            <div className="swc-meta">
              {bridge.spireWarp.modName && <span className="swc-tag mod">词缀 · {bridge.spireWarp.modName}</span>}
              {bridge.spireWarp.blessingName && (
                <span className="swc-tag bless">祝福 · {bridge.spireWarp.blessingName}</span>
              )}
              <span className="swc-tag mult num-font">赏金 ×{bridge.spireWarp.lootMult.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Portrait Orientation Guard (Auto-Pauses Combat!) */}
      {bridge.isPortraitBlocked && (
        <div className="portrait-guard">
          <div className="pg-box">
            <div className="pg-icon-frame">
              <PxIcon bridge={bridge} name="icon_ui_portal" size="crest" />
            </div>
            <h2>请将手机横屏游玩</h2>
            <p>《星辉异象录》专为宽屏与手机横屏双摇杆设计，当前战斗已自动安全暂停，旋转回横屏即可无缝继续！</p>
            <button className="act-btn primary" onClick={() => bridge.toggleFullscreen()}>
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="sm" />
              <span>尝试全屏横屏</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
