import React, { useEffect, useState } from 'react';
import { GameBridge } from './gameBridge';
import { CharacterModal } from './components/CharacterModal';
import { ForgeModal } from './components/ForgeModal';
import { GearShopModal } from './components/GearShopModal';
import { HudOverlay } from './components/HudOverlay';
import { PxIcon } from './components/PxIcon';
import { StarterWeaponModal } from './components/StarterWeaponModal';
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
  const [, setVersion] = useState(0);

  useEffect(() => {
    return bridge.subscribe(() => setVersion((v) => v + 1));
  }, [bridge]);

  const { sim } = bridge;

  return (
    <>
      {sim.sceneMode === 'title' && <TitleScreen bridge={bridge} />}

      {sim.sceneMode !== 'title' && <HudOverlay bridge={bridge} />}

      {sim.sceneMode !== 'title' &&
        bridge.showTouchControls() &&
        bridge.modal === 'none' &&
        !bridge.settlement && <VirtualControls bridge={bridge} />}

      {/* Opening 1-of-3 Starter Weapon Selection Ceremony */}
      {bridge.modal === 'starter_weapon' && <StarterWeaponModal bridge={bridge} />}

      {/* Town & RPG Grimoire Modals */}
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

      {/* Chapter and floor transition */}
      {bridge.floorTransition && (
        <div
          key={bridge.floorTransition.id}
          className={`spire-warp-curtain ${bridge.floorTransition.isBoss ? 'boss-warp' : ''}`}
        >
          <div className="swc-vortex-ring outer" />
          <div className="swc-vortex-ring inner" />
          <div className="swc-core-glow" />
          <div className="swc-card">
            <div className="swc-layer-num num-font">
              {sim.currentChapter.index === 2 ? 'ALCHEMY LAB' : 'OLD LIBRARY'} · FLOOR {bridge.floorTransition.floor} / {bridge.floorTransition.maxFloors}
            </div>
            <div className="swc-title">{bridge.floorTransition.floorName}</div>
            <div className="swc-meta">
              <span className="swc-tag bless">{bridge.floorTransition.subtitle}</span>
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
            <p>《星辉异象录》专为横屏操作设计，当前战斗已自动安全暂停，旋转回横屏即可继续！</p>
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
