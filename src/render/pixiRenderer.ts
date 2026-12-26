import { Application, Container, Texture } from 'pixi.js';
import { SimPresentationEvent } from '../sim/core/types';
import { GameSimulation } from '../sim/simulation';
import { AssetRegistry } from './assetRegistry';
import { EntitySync } from './entitySync';
import { LightingSystem } from './lightingSystem';
import { bakeSceneTilemap } from './tilemapBaker';
import { TitleBackdrop } from './titleBackdrop';
import { VfxSystem } from './vfxSystem';

/**
 * Slim HD-2D PixiJS v8 Render Orchestrator (~185 lines):
 * Composes TilemapBaker, EntitySync, VfxSystem, LightingSystem, and TitleBackdrop
 * with clean scene-cache lifecycle and responsive camera/zoom/shake tracking.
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

  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.app = new Application();
    await this.app.init({
      canvas,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: 0x17100a,
      antialias: false,
      roundPixels: true,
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
        this.zoom = Math.min(1.12, this.zoom + ev.amount);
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
    const isSpire = sim.sceneMode === 'dungeon' && Boolean(sim.floor?.isSpireArena);
    this.zoom = this.app.screen.height < 460
      ? (isSpire ? 0.75 : 0.75)
      : this.app.screen.height < 640
        ? 0.85
        : 1.0;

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

  render(sim: GameSimulation, dt: number): void {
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

    const isSpire = sim.sceneMode === 'dungeon' && Boolean(sim.floor?.isSpireArena);
    const targetBaseZoom =
      this.app.screen.height < 460
        ? 0.75
        : this.app.screen.height < 640
          ? 0.85
          : 1.0;
    this.zoom += (targetBaseZoom - this.zoom) * Math.min(1, dt * 8);

    let targetCamX = sim.player.x;
    let targetCamY = sim.player.y;
    if (sim.sceneMode === 'town' && sim.town) {
      const worldW = sim.town.grid.cols * 40;
      const worldH = sim.town.grid.rows * 40;
      const viewW = this.app.screen.width / this.zoom;
      const viewH = this.app.screen.height / this.zoom;
      if (viewW >= worldW) {
        targetCamX = worldW * 0.5;
      } else {
        targetCamX = Math.max(viewW * 0.5 - 24, Math.min(worldW - viewW * 0.5 + 24, targetCamX));
      }
      if (viewH >= worldH) {
        targetCamY = worldH * 0.5;
      } else {
        targetCamY = Math.max(viewH * 0.5 - 24, Math.min(worldH - viewH * 0.5 + 24, targetCamY));
      }
    }
    if (this.camX === 0 && this.camY === 0) {
      this.camX = targetCamX;
      this.camY = targetCamY;
    } else {
      const lerp = 1 - Math.exp(-dt * 11);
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
      Math.round(this.app.screen.width / 2 - this.camX * this.zoom + sx),
      Math.round(this.app.screen.height / 2 - this.camY * this.zoom + sy)
    );

    this.vfx.clearFrame();
    this.entities.syncFrame(sim, dt);
    if (sim.sceneMode === 'dungeon') {
      this.vfx.renderDungeonProjectilesAndLoot(sim);
    } else {
      this.vfx.clearLootLabels();
    }
    this.lighting.update(sim, dt, this.camX, this.camY, this.vfx.vfxAddGfx);
    this.vfx.stepAndRenderFx(dt);
  }
}
