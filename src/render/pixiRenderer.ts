import { Application, Container, Texture } from 'pixi.js';
import { SimPresentationEvent } from '../sim/core/types';
import { GameSimulation } from '../sim/simulation';
import { AssetRegistry } from './assetRegistry';
import { EntitySync } from './entitySync';
import { LightingSystem } from './lightingSystem';
import { bakeSceneTilemap } from './tilemapBaker';
import { TitleBackdrop } from './titleBackdrop';
import { VfxSystem } from './vfxSystem';

const CAMERA_PREFS_KEY = 'starlight_camera_prefs_v2';
const CAMERA_VIEW_BASE_REF = 0.65;
export const CAMERA_VIEW_MIN = 0.7;
export const CAMERA_VIEW_MAX = 1.3;
export const CAMERA_VIEW_DEFAULT = 1.0;

/**
 * Slim HD-2D PixiJS v8 Render Orchestrator (~200 lines):
 * Composes TilemapBaker, EntitySync, VfxSystem, LightingSystem, and TitleBackdrop
 * with clean scene-cache lifecycle, smooth hero-following camera in both Town and Dungeon,
 * and persistent user-configurable camera view size (FOV).
 */
export class PixiRenderer {
  app!: Application;
  readonly assets = new AssetRegistry();

  private world = new Container();
  private floorLayer = new Container();
  private entities!: EntitySync;
  private lighting!: LightingSystem;
  private vfx!: VfxSystem;
  private titleBackdrop: TitleBackdrop | null = null;

  private bakedKey = '';
  private bakedChunkTextures: Texture[] = [];

  pointerNormX = 0;
  pointerNormY = 0;
  camX = 0;
  camY = 0;
  shakeMag = 0;
  zoom = 1.0;
  /** User-configurable view size multiplier (0.65 = close-up, 1.0 = default, 1.45 = wide panorama). */
  cameraViewSize = CAMERA_VIEW_DEFAULT;

  constructor() {
    this.loadCameraPrefs();
  }

  private loadCameraPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(CAMERA_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{ cameraViewSize: number }>;
      if (typeof parsed.cameraViewSize === 'number' && Number.isFinite(parsed.cameraViewSize)) {
        this.cameraViewSize = Math.max(CAMERA_VIEW_MIN, Math.min(CAMERA_VIEW_MAX, parsed.cameraViewSize));
      }
    } catch {
      // Ignore corrupt camera preferences
    }
  }

  private saveCameraPrefs(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(CAMERA_PREFS_KEY, JSON.stringify({ cameraViewSize: this.cameraViewSize }));
    } catch {
      // Ignore storage quota errors
    }
  }

  setCameraViewSize(size: number): void {
    const clamped = Math.max(CAMERA_VIEW_MIN, Math.min(CAMERA_VIEW_MAX, size));
    this.cameraViewSize = Math.round(clamped * 100) / 100;
    this.saveCameraPrefs();
  }

  getTargetZoom(): number {
    const screenH = this.app?.screen?.height ?? 800;
    const baseZoom = screenH < 460 ? 0.75 : screenH < 640 ? 0.85 : 1.0;
    return baseZoom / (CAMERA_VIEW_BASE_REF * this.cameraViewSize);
  }

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.app = new Application();
    await this.app.init({
      canvas,
      preference: 'webgl',
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: 0x17100a,
      antialias: false,
      roundPixels: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    await this.assets.loadAll();

    this.entities = new EntitySync(this.assets);
    this.lighting = new LightingSystem(this.assets);
    this.vfx = new VfxSystem(this.assets, this.entities.entityLayer, this.entities.labelLayer);

    this.world.addChild(this.floorLayer);
    this.world.addChild(this.entities.groundFxLayer);
    this.world.addChild(this.lighting.lightLayer);
    this.world.addChild(this.entities.gateGfx);
    this.world.addChild(this.entities.entityLayer);
    this.world.addChild(this.entities.enemyHpGfx);
    this.world.addChild(this.vfx.vfxAddGfx);
    this.world.addChild(this.lighting.sunbeamGfx);
    this.world.addChild(this.vfx.lootBeamGfx);
    this.world.addChild(this.vfx.enemyBulletGfx);
    this.world.addChild(this.entities.labelLayer);
    this.world.addChild(this.vfx.textLayer);
    this.app.stage.addChild(this.world);

    this.titleBackdrop = new TitleBackdrop(this.assets.glowTexture);
    this.app.stage.addChild(this.titleBackdrop.container);
    this.app.stage.addChild(this.lighting.vignetteSprite);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.app.renderer.resize(w, h);
    this.lighting?.resize(w, h);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const hw = this.app.screen.width / 2;
    const hh = this.app.screen.height / 2;
    return {
      x: (sx - hw) / this.zoom + this.camX,
      y: (sy - hh) / this.zoom + this.camY,
    };
  }

  spawnTitleBurst(screenX: number, screenY: number): void {
    this.titleBackdrop?.spawnClickBurst(screenX, screenY);
  }

  consumeEvents(events: SimPresentationEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'shake') {
        this.shakeMag = Math.max(this.shakeMag, ev.mag);
      } else if (ev.type === 'zoom_pulse') {
        this.zoom = Math.min(this.getTargetZoom() * 1.12, this.zoom + ev.amount);
      } else {
        this.vfx.consumeEvent(ev);
      }
    }
  }

  private clearSceneCaches(): void {
    this.floorLayer.removeChildren();
    for (const tex of this.bakedChunkTextures) tex.destroy(true);
    this.bakedChunkTextures.length = 0;
    this.lighting.clearLights();
    this.entities.clearSceneEntities();
    this.vfx.clearLootLabels();
  }

  private ensureSceneBaked(sim: GameSimulation): void {
    const key =
      sim.sceneMode === 'town' && sim.town
        ? `town_${sim.town.def.id}`
        : sim.floor
          ? `dungeon_${sim.profile.act}_${sim.floor.floorIndex}_${sim.floor.seed}`
          : 'none';
    if (key === this.bakedKey) return;
    this.bakedKey = key;
    this.clearSceneCaches();

    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.zoom = this.getTargetZoom();

    if (sim.sceneMode === 'town' && sim.town) {
      this.bakedChunkTextures = bakeSceneTilemap(
        this.floorLayer,
        sim.town.grid,
        sim.town.def.theme,
        sim.town.def,
        null,
        this.assets.tilesetImage,
        this.assets.tileFrames
      );
      this.entities.populateTownEntities(sim, this.lighting);
    } else if (sim.sceneMode === 'dungeon' && sim.floor) {
      const spireCenter = sim.floor.isSpireArena
        ? { x: sim.floor.arenaCenterX, y: sim.floor.arenaCenterY }
        : null;
      this.bakedChunkTextures = bakeSceneTilemap(
        this.floorLayer,
        sim.floor.grid,
        sim.currentBiome,
        null,
        spireCenter,
        this.assets.tilesetImage,
        this.assets.tileFrames
      );
      this.entities.populateDungeonProps(sim, this.lighting);
    }
  }

  render(sim: GameSimulation, dt: number, alpha = 1): void {
    if (sim.sceneMode === 'title') {
      this.world.visible = false;
      if (this.titleBackdrop) {
        this.titleBackdrop.container.visible = true;
        this.titleBackdrop.update(
          dt,
          this.app.screen.width,
          this.app.screen.height,
          this.pointerNormX,
          this.pointerNormY
        );
      }
      return;
    }

    this.world.visible = true;
    if (this.titleBackdrop) this.titleBackdrop.container.visible = false;

    this.ensureSceneBaked(sim);

    const targetZoom = this.getTargetZoom();
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * 10);

    // Interpolated Hero position keeps Camera + Hero + Title + Pet 100% phase-locked on 60/120/144/240Hz monitors!
    const targetCamX = sim.player.prevX + (sim.player.x - sim.player.prevX) * alpha;
    const targetCamY = sim.player.prevY + (sim.player.y - sim.player.prevY) * alpha;
    if (this.camX === 0 && this.camY === 0) {
      this.camX = targetCamX;
      this.camY = targetCamY;
    } else {
      const lerp = 1 - Math.exp(-dt * 14);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeMag > 0.1) {
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeMag *= Math.pow(0.001, dt);
    }

    this.world.scale.set(this.zoom);
    this.world.position.set(
      this.app.screen.width * 0.5 - this.camX * this.zoom + sx,
      this.app.screen.height * 0.5 - this.camY * this.zoom + sy
    );

    this.vfx.clearFrame();
    this.entities.syncFrame(sim, dt, alpha);
    if (sim.sceneMode === 'dungeon') {
      this.vfx.renderDungeonProjectilesAndLoot(sim);
    } else {
      this.vfx.clearLootLabels();
    }
    this.lighting.update(sim, dt, this.camX, this.camY, this.vfx.vfxAddGfx);
    this.vfx.stepAndRenderFx(dt);
  }
}
