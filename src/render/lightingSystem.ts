import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { GameSimulation } from '../sim/simulation';
import { TILE_SIZE, TileType } from '../sim/world/tileGrid';
import { AssetRegistry } from './assetRegistry';

interface FlickerLight {
  sprite: Sprite;
  baseScale: number;
  baseAlpha: number;
  phase: number;
}

interface AmbientMote {
  wx: number;
  wy: number;
  phase: number;
  spd: number;
  size: number;
  rect: boolean;
}

/**
 * LightingSystem:
 * Owns flickering candlelight haloes, stained-glass sunbeams, world-space culled
 * ambient dust/parchment motes, and warm sepia-espresso framing vignette.
 */
export class LightingSystem {
  readonly lightLayer = new Container();
  readonly sunbeamGfx = new Graphics();
  readonly vignetteSprite: Sprite;

  private flickerLights: FlickerLight[] = [];
  private ambientMotes: AmbientMote[] = [];

  constructor(private readonly assets: AssetRegistry) {
    this.sunbeamGfx.blendMode = 'add';
    this.vignetteSprite = this.createVignetteSprite();

    for (let i = 0; i < 72; i++) {
      this.ambientMotes.push({
        wx: Math.random() * 1440,
        wy: Math.random() * 920,
        phase: Math.random() * Math.PI * 2,
        spd: 10 + Math.random() * 22,
        size: 1.4 + Math.random() * 2.1,
        rect: i % 4 === 0,
      });
    }
  }

  private createVignetteSprite(): Sprite {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(256, 256, 160, 256, 256, 360);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.76, 'rgba(20,12,7,0.12)');
    g.addColorStop(1, 'rgba(16,9,5,0.46)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    const sp = new Sprite(Texture.from(c));
    sp.eventMode = 'none';
    return sp;
  }

  resize(w: number, h: number): void {
    this.vignetteSprite.width = w;
    this.vignetteSprite.height = h;
  }

  clearLights(): void {
    for (const fl of this.flickerLights) fl.sprite.destroy();
    this.flickerLights.length = 0;
    this.lightLayer.removeChildren();
  }

  addFlickerLight(x: number, y: number, color: number, scale: number, alpha: number): void {
    const glow = new Sprite(this.assets.glowTexture);
    glow.anchor.set(0.5);
    glow.position.set(x, y);
    glow.scale.set(scale);
    glow.tint = color;
    glow.alpha = alpha;
    glow.blendMode = 'add';
    this.lightLayer.addChild(glow);
    this.flickerLights.push({
      sprite: glow,
      baseScale: scale,
      baseAlpha: alpha,
      phase: Math.random() * Math.PI * 2,
    });
  }

  update(sim: GameSimulation, dt: number, camX: number, camY: number, vfxAddGfx: Graphics): void {
    for (const fl of this.flickerLights) {
      const pulse = Math.sin(sim.simTime * 5.2 + fl.phase) * 0.05 + Math.sin(sim.simTime * 11.7 + fl.phase) * 0.025;
      fl.sprite.scale.set(fl.baseScale * (1 + pulse));
      fl.sprite.alpha = fl.baseAlpha * (0.9 + pulse * 1.4);
    }

    this.sunbeamGfx.clear();
    if (sim.sceneMode === 'town' && sim.town) {
      const winTiles = sim.town.def.stainedGlassWindowCols;
      for (let i = 0; i < winTiles.length; i++) {
        const wx = (winTiles[i] + 0.5) * TILE_SIZE;
        const wy = 2 * TILE_SIZE;
        const sway = Math.sin(sim.simTime * 0.7 + i * 1.1) * 6;
        const alpha = 0.048 + Math.sin(sim.simTime * 1.1 + i) * 0.012;
        this.sunbeamGfx
          .poly([wx - 12, wy, wx + 12, wy, wx + 66 + sway, wy + 185, wx + 10 + sway, wy + 185])
          .fill({ color: 0xf6dc8d, alpha });
      }
    }

    // World-space ambient motes culled strictly to non-VOID floor/gate tiles
    const moteColor = sim.sceneMode === 'town' ? 0xf6dc8d : sim.currentBiome.accentGlow;
    const isLibrary = sim.sceneMode === 'dungeon' && sim.currentBiome.id === 'library_cellar';
    const activeGrid = sim.sceneMode === 'town' ? sim.town?.grid : sim.floor?.grid;
    const halfW = 1040;
    const halfH = 680;
    const spanW = halfW * 2;
    const spanH = halfH * 2;

    for (const m of this.ambientMotes) {
      m.wy -= m.spd * dt;
      const relX = ((((m.wx - camX + halfW) % spanW) + spanW) % spanW) - halfW;
      const relY = ((((m.wy - camY + halfH) % spanH) + spanH) % spanH) - halfH;
      const wx = camX + relX + Math.sin(sim.simTime * 1.3 + m.phase) * 18;
      const wy = camY + relY;
      if (activeGrid) {
        const tile = activeGrid.get(Math.floor(wx / TILE_SIZE), Math.floor(wy / TILE_SIZE));
        if (tile !== TileType.FLOOR && tile !== TileType.GATE) continue;
      }
      const tw = 0.28 + 0.54 * (0.5 + 0.5 * Math.sin(sim.simTime * 2.5 + m.phase));
      const mx = Math.round(wx * 0.5) * 2;
      const my = Math.round(wy * 0.5) * 2;
      if (isLibrary && m.rect) {
        vfxAddGfx.rect(mx - 2, my - 2, 4, 6).fill({ color: 0xf5e8cb, alpha: tw * 0.46 });
      } else {
        const ms = m.size > 2.4 ? 4 : 2;
        vfxAddGfx.rect(mx - ms, my - ms, ms * 2, ms * 2).fill({ color: moteColor, alpha: tw * 0.28 });
        vfxAddGfx.rect(mx - ms * 0.5, my - ms * 0.5, ms, ms).fill({ color: 0xfff7dc, alpha: tw * 0.82 });
      }
    }
  }
}
