import './ui/styles.css';
import { AudioEngine } from './audio/audioEngine';
import { InputManager } from './platform/inputManager';
import { SaveManager } from './platform/saveManager';
import { AssetRegistry } from './render/assetRegistry';
import { PixiRenderer } from './render/pixiRenderer';
import { GameSimulation } from './sim/simulation';
import { UIController } from './ui/uiController';

const FIXED_DT = 1 / 60;

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const sim = new GameSimulation();
  const assets = new AssetRegistry();
  await assets.loadAll();
  const audio = new AudioEngine();
  const save = new SaveManager();
  const renderer = new PixiRenderer(canvas, assets);
  await renderer.init();

  let ui!: UIController;
  const input = new InputManager(canvas, {
    onToggleAutoFire: () => ui.toggleAutoFire(),
    onTogglePause: () => ui.togglePause(),
    onDraftPick: (idx) => ui.pickDraftCard(idx),
    onDraftReroll: () => ui.rerollDraft(),
    onToggleDebug: () => ui.toggleDebug(),
    onUserGesture: () => audio.init(),
    getState: () => sim.state,
  });

  ui = new UIController(sim, assets, audio, input, save);

  // Expose cleanly for optional DevTools inspection
  (window as unknown as { __GAME__?: unknown }).__GAME__ = { sim, renderer, audio, save, ui };

  let lastTime = performance.now();
  let accumulator = 0;
  let fpsSmooth = 60;

  function frame(now: number): void {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    fpsSmooth += (1 / rawDt - fpsSmooth) * 0.1;

    if (renderer.hitstopSec > 0) {
      renderer.hitstopSec = Math.max(0, renderer.hitstopSec - rawDt);
    } else {
      accumulator += rawDt;
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < 4) {
        const aimWorld = renderer.screenToWorld(input.mouseScreenX, input.mouseScreenY);
        const sampled = input.sample(FIXED_DT, aimWorld.x, aimWorld.y);
        sim.step(FIXED_DT, sampled);
        accumulator -= FIXED_DT;
        steps++;
      }
    }

    // Drain headless presentation events into Audio, UI notices, and PixiJS VFX!
    const events = sim.drainEvents();
    if (events.length > 0) {
      for (const ev of events) {
        if (ev.type === 'sfx') audio.play(ev.name);
        else if (ev.type === 'bgm') audio.setBgmMode(ev.mode);
        else if (ev.type === 'notice') ui.showNotice(ev.text, ev.kind);
      }
      renderer.consumeEvents(events);
    }

    renderer.render(sim, rawDt, input.mouseScreenX, input.mouseScreenY, input.autoFire);
    ui.sync(fpsSmooth);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

void bootstrap();
