import React from 'react';
import { createRoot } from 'react-dom/client';
import { AudioEngine } from './audio/audioEngine';
import { InputManager } from './platform/inputManager';
import { SaveManager } from './platform/saveManager';
import { VoxelRenderer } from './render/voxel/voxelRenderer';
import { GameSimulation } from './sim/simulation';
import { App } from './ui/App';
import { GameBridge } from './ui/gameBridge';
import './ui/styles.css';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiRootEl = document.getElementById('ui-root') as HTMLElement;

  const save = new SaveManager();
  const audio = new AudioEngine();
  const sim = new GameSimulation(save.profile);
  const renderer = new VoxelRenderer();
  await renderer.init(canvas);

  let bridge!: GameBridge;
  const input = new InputManager(canvas, {
    onToggleAutoFire: () => {
      input.autoFire = !input.autoFire;
      bridge.notify();
    },
    onToggleCharacterModal: () => {
      if (sim.sceneMode === 'title' || bridge.modal === 'starter_weapon') return;
      if (bridge.modal === 'character') bridge.closeModal();
      else bridge.openModal('character');
    },
    onEscapePressed: () => {
      if (bridge.modal === 'starter_weapon') return;
      if (bridge.modal !== 'none') bridge.closeModal();
      else if (sim.sceneMode === 'town' || sim.sceneMode === 'dungeon') bridge.openModal('save_settings');
    },
    onUserGesture: () => audio.init(),
    onInputModeChange: (isTouch) => bridge.setTouchMode(isTouch),
    isDungeonPlaying: () => sim.sceneMode === 'dungeon' && sim.state === 'dungeon_playing',
    isModalOpen: () =>
      bridge.modal !== 'none' ||
      bridge.settlement !== null ||
      bridge.isPortraitBlocked,
  });

  bridge = new GameBridge(sim, renderer, audio, input, save);

  // Last-resort navigation warning. Browser-level gestures are configured by the user.
  window.addEventListener('beforeunload', (e) => {
    if (sim.sceneMode === 'dungeon' || sim.sceneMode === 'town') {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Portrait Orientation Guard (automatically pauses dungeon combat if mobile is held upright!)
  const checkOrientation = () => {
    const isNarrowPortrait = window.innerWidth < window.innerHeight && window.innerWidth < 900;
    bridge.setPortraitBlocked(isNarrowPortrait);
  };
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);
  checkOrientation();

  createRoot(uiRootEl).render(React.createElement(App, { bridge }));

  const FIXED_DT = 1 / 60;
  let accumulator = 0;
  let lastTime = performance.now();
  let hitstopTimer = 0;

  const frame = (now: number) => {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const paused =
      bridge.isPortraitBlocked ||
      bridge.settlement !== null ||
      (sim.sceneMode === 'dungeon' && bridge.modal !== 'none');

    if (!paused) {
      if (hitstopTimer > 0) {
        hitstopTimer -= rawDt;
      } else {
        accumulator += rawDt;
        const aimWorld = renderer.screenToWorld(input.mouseScreenX, input.mouseScreenY);
        while (accumulator >= FIXED_DT) {
          const sampled = input.sample(FIXED_DT, aimWorld.x, aimWorld.y);
          sim.step(FIXED_DT, sampled);
          accumulator -= FIXED_DT;
        }
      }
    }

    const events = sim.drainEvents();
    if (events.length > 0) {
      for (const ev of events) {
        if (ev.type === 'sfx') audio.play(ev.name);
        else if (ev.type === 'bgm') audio.setBgmMode(ev.mode);
        else if (ev.type === 'hitstop') hitstopTimer = Math.max(hitstopTimer, ev.sec);
        else if (ev.type === 'notice') bridge.showNotice(ev.text, ev.kind);
      }
      renderer.consumeEvents(events);
    }

    renderer.pointerNormX = (input.mouseScreenX / Math.max(1, window.innerWidth) - 0.5) * 2;
    renderer.pointerNormY = (input.mouseScreenY / Math.max(1, window.innerHeight) - 0.5) * 2;

    const renderAlpha = paused || hitstopTimer > 0 ? 1 : Math.max(0, Math.min(1, accumulator / FIXED_DT));
    renderer.render(sim, rawDt, renderAlpha);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();
