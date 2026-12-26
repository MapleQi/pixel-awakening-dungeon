import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { isMainQuestReadyToClaim } from '../sim/rpg/progression';
import { GameSimulation } from '../sim/simulation';
import { TILE_SIZE, TileType } from '../sim/world/tileGrid';
import { AssetRegistry } from './assetRegistry';
import { LightingSystem } from './lightingSystem';
import { ArticulatedSpriteRig, HeroPuppetRig } from './puppetRig';

interface AnimatedDecorProp {
  sprite: Sprite;
  spriteKey: string;
  fps: number;
}

const FLYING_PETS = new Set(['pet_owl', 'pet_plane']);

/**
 * EntitySync (V5 Route A — 60 FPS Hand-Painted 2D Puppet Rig Renderer):
 * Synchronizes all world-space hierarchical puppets (Hero 6-part rig, Articulated NPCs,
 * Companions, Monsters, Sculpted Bosses), interactive portals, Gravity Wells, Orbital Strikes,
 * Chronos Time Domain, crates/chests/shrines, and crisp overhead labels.
 */
export class EntitySync {
  readonly groundFxLayer = new Graphics();
  readonly gateGfx = new Graphics();
  readonly entityLayer = new Container();
  readonly enemyHpGfx = new Graphics();
  readonly labelLayer = new Container();

  private heroRig: HeroPuppetRig;
  private petRig: ArticulatedSpriteRig | null = null;
  private petRigKey = '';
  private spirePortalSprite: Sprite;
  private playerTitleText: Text;
  private npcInteractPrompt: Text;
  private renderTime = 0;

  private lampSprites: Sprite[] = [];
  private decorProps: AnimatedDecorProp[] = [];
  private npcRigs = new Map<string, ArticulatedSpriteRig>();
  private activeNpcLabels = new Map<string, Text>();
  private enemyRigs = new Map<number, ArticulatedSpriteRig>();
  private crateSprites = new Map<number, Sprite>();
  private chestSprites = new Map<number, Sprite>();
  private shrineSprites = new Map<number, Sprite>();

  constructor(private readonly assets: AssetRegistry) {
    this.entityLayer.sortableChildren = true;

    this.heroRig = new HeroPuppetRig(this.assets);
    this.entityLayer.addChild(this.heroRig.root);

    this.spirePortalSprite = new Sprite(this.assets.get('portal_blackhole').frames[0]);
    const bhSet = this.assets.get('portal_blackhole');
    this.spirePortalSprite.anchor.set(bhSet.anchorX, bhSet.anchorY);
    this.spirePortalSprite.visible = false;
    this.entityLayer.addChild(this.spirePortalSprite);

    this.playerTitleText = new Text({
      text: '',
      resolution: 3,
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 11.5,
        fontWeight: '900',
        fill: '#f1cf7a',
        stroke: { color: '#160e09', width: 3.8 },
      }),
    });
    this.playerTitleText.anchor.set(0.5, 1);
    this.labelLayer.addChild(this.playerTitleText);

    this.npcInteractPrompt = new Text({
      text: '',
      resolution: 3,
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 12.5,
        fontWeight: '900',
        fill: '#f6dc8d',
        stroke: { color: '#160e09', width: 4.2 },
      }),
    });
    this.npcInteractPrompt.anchor.set(0.5, 1);
    this.npcInteractPrompt.visible = false;
    this.labelLayer.addChild(this.npcInteractPrompt);
  }

  clearSceneEntities(): void {
    for (const s of this.lampSprites) s.destroy();
    this.lampSprites.length = 0;
    for (const dp of this.decorProps) dp.sprite.destroy();
    this.decorProps.length = 0;
    for (const rig of this.npcRigs.values()) rig.destroy();
    this.npcRigs.clear();
    for (const t of this.activeNpcLabels.values()) t.destroy();
    this.activeNpcLabels.clear();
    for (const rig of this.enemyRigs.values()) rig.destroy();
    this.enemyRigs.clear();
    for (const s of this.crateSprites.values()) s.destroy();
    this.crateSprites.clear();
    for (const s of this.chestSprites.values()) s.destroy();
    this.chestSprites.clear();
    for (const s of this.shrineSprites.values()) s.destroy();
    this.shrineSprites.clear();
  }

  populateTownEntities(sim: GameSimulation, lighting: LightingSystem): void {
    if (!sim.town) return;
    const def = sim.town.def;

    // Data-driven Town architectural decor props
    for (const dp of def.decorProps) {
      const set = this.assets.get(dp.spriteKey);
      const sp = new Sprite(set.frames[0]);
      sp.anchor.set(set.anchorX, set.anchorY);
      sp.position.set(dp.tileX * TILE_SIZE, dp.tileY * TILE_SIZE);
      sp.scale.set(set.baseScale);
      sp.zIndex = dp.tileY * TILE_SIZE + (dp.zOffset ?? 0);
      this.entityLayer.addChild(sp);
      this.decorProps.push({ sprite: sp, spriteKey: dp.spriteKey, fps: dp.fps ?? 0 });

      if (dp.lightColor !== undefined) {
        lighting.addFlickerLight(
          dp.tileX * TILE_SIZE,
          dp.tileY * TILE_SIZE + (dp.lightOffsetY ?? -14),
          dp.lightColor,
          dp.lightScale ?? 2.2,
          dp.lightAlpha ?? 0.25
        );
      }
    }

    if (def.centerAstrolabeTile) {
      lighting.addFlickerLight(
        def.centerAstrolabeTile.x * TILE_SIZE,
        def.centerAstrolabeTile.y * TILE_SIZE,
        0xf1cf7a,
        3.8,
        0.16
      );
    }

    const lampSet = this.assets.get('lamp');
    for (const lp of sim.town.lamps) {
      const sp = new Sprite(lampSet.frames[0]);
      sp.anchor.set(lampSet.anchorX, lampSet.anchorY);
      sp.position.set(Math.round(lp.x), Math.round(lp.y));
      sp.scale.set(lampSet.baseScale);
      sp.zIndex = lp.y;
      this.entityLayer.addChild(sp);
      this.lampSprites.push(sp);
      lighting.addFlickerLight(lp.x, lp.y - 76, 0xf6c968, 2.75, 0.28);
    }

    sim.town.npcs.forEach((npc, idx) => {
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      const isPortal = npc.id === 'portal_dungeon' || npc.id === 'portal_tower';
      const rig = new ArticulatedSpriteRig(this.assets, npc.spriteKey, idx * 1.7);
      rig.root.position.set(wx, wy + 12);
      rig.root.zIndex = wy;
      this.entityLayer.addChild(rig.root);
      this.npcRigs.set(npc.id, rig);

      lighting.addFlickerLight(wx, wy - 22, npc.glowColor, 2.25, 0.24);

      const lbl = new Text({
        text: `${npc.name}\n[${npc.roleTag}]`,
        resolution: 3,
        style: new TextStyle({
          fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
          fontSize: 11.5,
          lineHeight: 15,
          fontWeight: '900',
          fill: '#f8ecd3',
          align: 'center',
          stroke: { color: '#160e09', width: 4 },
        }),
      });
      lbl.anchor.set(0.5, 1);
      lbl.position.set(wx, wy - (isPortal ? 114 : 88));
      this.labelLayer.addChild(lbl);
      this.activeNpcLabels.set(npc.id, lbl);
    });
  }

  populateDungeonProps(sim: GameSimulation, lighting: LightingSystem): void {
    if (!sim.floor) return;
    const lampSet = this.assets.get('lamp');
    for (const lp of sim.floor.torches) {
      const sp = new Sprite(lampSet.frames[0]);
      sp.anchor.set(lampSet.anchorX, lampSet.anchorY);
      sp.position.set(Math.round(lp.x), Math.round(lp.y));
      sp.scale.set(lampSet.baseScale);
      sp.zIndex = lp.y;
      this.entityLayer.addChild(sp);
      this.lampSprites.push(sp);
      lighting.addFlickerLight(lp.x, lp.y - 74, sim.currentBiome.torchColor, 2.5, 0.28);
    }
  }

  syncFrame(sim: GameSimulation, dt = 1 / 60, alpha = 1): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    this.renderTime += safeDt;
    const animT = this.renderTime;
    const px = sim.player.prevX + (sim.player.x - sim.player.prevX) * alpha;
    const py = sim.player.prevY + (sim.player.y - sim.player.prevY) * alpha;
    const petX = sim.pet.prevX + (sim.pet.x - sim.pet.prevX) * alpha;
    const petY = sim.pet.prevY + (sim.pet.y - sim.pet.prevY) * alpha;

    const lampSet = this.assets.get('lamp');
    if (lampSet.frames.length > 1) {
      const lampIdx = Math.floor(animT * 7) % lampSet.frames.length;
      for (const ls of this.lampSprites) ls.texture = lampSet.frames[lampIdx];
    }
    // Wrought-iron streetlamps stay 100% rigid & stationary; only the fire halo in LightingSystem flickers!

    for (const dp of this.decorProps) {
      if (dp.fps <= 0) continue;
      const frames = this.assets.get(dp.spriteKey).frames;
      if (frames.length > 1) {
        dp.sprite.texture = frames[Math.floor(animT * dp.fps) % frames.length];
      }
    }

    this.groundFxLayer.clear();
    this.gateGfx.clear();
    this.enemyHpGfx.clear();

    // 1. Protagonist Interpolated 32-Bit HD-Pixel Rig + Ground Shadow + Rigidly Locked Title
    this.heroRig.sync(sim, safeDt, px, py, animT);
    this.groundFxLayer.ellipse(px, py + 14, 18, 7.5).fill({ color: 0x160e09, alpha: 0.45 });

    const title = sim.build.activeTitle;
    if (title) {
      this.playerTitleText.visible = true;
      const nextText = `【${title.name}】`;
      if (this.playerTitleText.text !== nextText) this.playerTitleText.text = nextText;
      if (this.playerTitleText.style.fill !== title.color) this.playerTitleText.style.fill = title.color;
      this.playerTitleText.position.set(px, py - 76);
    } else {
      this.playerTitleText.visible = false;
    }

    // 2. Active Companion Pet Interpolated Rig
    const petDef = sim.build.activePet;
    if (petDef) {
      if (this.petRigKey !== petDef.spriteKey || !this.petRig) {
        if (this.petRig) this.petRig.destroy();
        this.petRigKey = petDef.spriteKey;
        this.petRig = new ArticulatedSpriteRig(this.assets, petDef.spriteKey, 2.3, 0.82);
        this.entityLayer.addChild(this.petRig.root);
      }
      this.petRig.root.visible = true;
      this.petRig.syncPet(
        petX,
        petY + 8,
        sim.pet.facingLeft,
        animT,
        FLYING_PETS.has(petDef.spriteKey)
      );
      this.groundFxLayer.ellipse(petX, petY + 11, 13, 5.2).fill({ color: 0x160e09, alpha: 0.36 });
    } else if (this.petRig) {
      this.petRig.root.visible = false;
    }

    if (sim.sceneMode === 'town') {
      this.spirePortalSprite.visible = false;
      this.syncTownDynamic(sim, animT);
    } else if (sim.sceneMode === 'dungeon') {
      this.syncDungeonDynamic(sim, alpha, animT, px, py);
    }
  }

  private syncTownDynamic(sim: GameSimulation, animT: number): void {
    if (!sim.town) return;
    const questReady = isMainQuestReadyToClaim(sim.profile);

    if (sim.town.def.centerAstrolabeTile) {
      const cx = sim.town.def.centerAstrolabeTile.x * TILE_SIZE;
      const cy = sim.town.def.centerAstrolabeTile.y * TILE_SIZE;
      const rot = sim.simTime * 0.22;
      this.groundFxLayer.circle(cx, cy, 72).stroke({ color: 0xf6dc8d, width: 1.5, alpha: 0.24 });
      for (let i = 0; i < 6; i++) {
        const a = rot + (i / 6) * Math.PI * 2;
        this.groundFxLayer.circle(cx + Math.cos(a) * 72, cy + Math.sin(a) * 72, 3.2).fill({ color: 0xf6dc8d, alpha: 0.58 });
      }
    }

    for (const npc of sim.town.npcs) {
      const rig = this.npcRigs.get(npc.id);
      if (!rig) continue;
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      const isPortal = npc.id === 'portal_dungeon' || npc.id === 'portal_tower';
      const isNearby = sim.nearbyTownNpc?.id === npc.id;

      if (isPortal) {
        const set = this.assets.get(npc.spriteKey);
        const fIdx = Math.floor(sim.simTime * 5.5) % set.frames.length;
        rig.sprite.texture = set.frames[fIdx];
        rig.root.position.set(Math.round(wx * 0.5) * 2, Math.round((wy + 18) * 0.5) * 2);
        rig.root.zIndex = wy;
        rig.sprite.scale.set(set.baseScale);
        rig.sprite.rotation = 0;
        rig.sprite.y = 0;
        this.groundFxLayer.ellipse(wx, wy + 16, 42, 13).fill({ color: 0x160e09, alpha: 0.42 });
      } else {
        rig.syncNpc(wx, wy + 12, sim.simTime, isNearby);
        this.groundFxLayer.ellipse(wx, wy + 14, 21, 8).fill({ color: 0x160e09, alpha: 0.42 });
      }

      const lbl = this.activeNpcLabels.get(npc.id);
      if (lbl) {
        if (npc.id === 'mentor' && questReady) {
          lbl.text = `[!] ${npc.name}\n[可交付主线]`;
          lbl.style.fill = '#f6dc8d';
        } else if (npc.id === 'portal_tower') {
          lbl.text = sim.profile.graduated
            ? `[已解锁] ${npc.name}\n[已获毕业推荐函]`
            : `[封印] ${npc.name}\n[毕业后解锁第二幕]`;
          lbl.style.fill = sim.profile.graduated ? '#f6dc8d' : '#c7b8a1';
        } else {
          lbl.text = `${npc.name}\n[${npc.roleTag}]`;
          lbl.style.fill = '#f8ecd3';
        }
      }
    }

    if (sim.nearbyTownNpc) {
      const wx = (sim.nearbyTownNpc.tileX + 0.5) * TILE_SIZE;
      const wy = (sim.nearbyTownNpc.tileY + 0.5) * TILE_SIZE;
      const isPortal = sim.nearbyTownNpc.id === 'portal_dungeon' || sim.nearbyTownNpc.id === 'portal_tower';
      const pulse = 1 + Math.sin(sim.simTime * 5.5) * 0.08;
      this.groundFxLayer.circle(wx, wy + 8, (isPortal ? 50 : 36) * pulse).stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.88 });
      this.groundFxLayer.circle(wx, wy + 8, (isPortal ? 42 : 30) * pulse).stroke({ color: 0xc89131, width: 1.4, alpha: 0.65 });
      const promptBob = Math.sin(animT * 5) * 2;
      const actionLabel =
        sim.nearbyTownNpc.id === 'portal_dungeon'
          ? '[E] 进入试炼塔'
          : sim.nearbyTownNpc.id === 'portal_tower'
            ? '[E] 查验推荐门'
            : '[E] 交谈';
      this.npcInteractPrompt.visible = true;
      if (this.npcInteractPrompt.text !== actionLabel) this.npcInteractPrompt.text = actionLabel;
      // Clear 12px vertical gap strictly ABOVE the 2-line NPC/portal name label (zero overlap!)
      this.npcInteractPrompt.position.set(wx, wy - (isPortal ? 156 : 130) + promptBob);
    } else {
      this.npcInteractPrompt.visible = false;
    }
  }

  private syncDungeonDynamic(
    sim: GameSimulation,
    alpha: number,
    animT: number,
    px: number,
    py: number
  ): void {
    if (!sim.floor) return;
    const grid = sim.floor.grid;

    // 1. Live Rotating Spire Astrolabe Floor Seal
    if (sim.floor.isSpireArena && sim.spire) {
      const cx = sim.floor.arenaCenterX;
      const cy = sim.floor.arenaCenterY;
      const col = sim.spire.accentColor;
      const rot = sim.simTime * (sim.spire.eventType === 'overload_survival' ? 0.9 : 0.35);
      const pulse = 0.65 + Math.sin(sim.simTime * 4) * 0.25;
      this.groundFxLayer.circle(cx, cy, 114).stroke({ color: col, width: 2.2, alpha: 0.28 * pulse });
      this.groundFxLayer.circle(cx, cy, 150).stroke({ color: col, width: 1.6, alpha: 0.22 * pulse });
      for (let i = 0; i < 6; i++) {
        const a = rot + (i / 6) * Math.PI * 2;
        this.groundFxLayer
          .circle(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114, 4)
          .fill({ color: col, alpha: 0.65 * pulse });
      }
      if (sim.spire.layerCleared) {
        this.groundFxLayer.circle(cx, cy, 88).fill({ color: 0xf1cf7a, alpha: 0.12 * pulse });
      }
    }

    // 1.2 Active Chronos Time Domain Golden Astrolabe Floor Field
    if (sim.player.chronosDomainTimer > 0) {
      const dx = sim.player.chronosDomainX;
      const dy = sim.player.chronosDomainY;
      const r = 340;
      const fade = Math.min(1, sim.player.chronosDomainTimer / 0.8);
      this.groundFxLayer.circle(dx, dy, r).fill({ color: 0x38bdf8, alpha: 0.08 * fade });
      this.groundFxLayer.circle(dx, dy, r).stroke({ color: 0xf6dc8d, width: 3, alpha: 0.72 * fade });
      this.groundFxLayer.circle(dx, dy, r * 0.72).stroke({ color: 0x66c7e8, width: 1.8, alpha: 0.45 * fade });
      for (let h = 0; h < 12; h++) {
        const a = sim.simTime * 0.4 + (h / 12) * Math.PI * 2;
        this.groundFxLayer
          .moveTo(dx + Math.cos(a) * (r - 16), dy + Math.sin(a) * (r - 16))
          .lineTo(dx + Math.cos(a) * r, dy + Math.sin(a) * r)
          .stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.75 * fade });
      }
    }

    // 1.3 Active Singularity Gravity Wells (Tactical Skill)
    for (const gw of sim.gravityWells) {
      const fade = Math.min(1, gw.life / 0.45);
      const pulse = 1 + Math.sin(sim.simTime * 9) * 0.05;
      this.groundFxLayer.circle(gw.x, gw.y, gw.radius * pulse).fill({ color: 0x2e1065, alpha: 0.28 * fade });
      this.groundFxLayer.circle(gw.x, gw.y, gw.radius * pulse).stroke({ color: 0xa855f7, width: 2.8, alpha: 0.85 * fade });
      this.groundFxLayer.circle(gw.x, gw.y, 26 * pulse).fill({ color: 0x090412, alpha: 0.88 * fade });
      this.groundFxLayer.circle(gw.x, gw.y, 29 * pulse).stroke({ color: 0xf6dc8d, width: 2, alpha: 0.9 * fade });
      for (let k = 0; k < 10; k++) {
        const prog = (sim.simTime * 1.4 + k * 0.1) % 1;
        const rad = gw.radius * (1 - prog * 0.82);
        const ang = sim.simTime * 3.8 + k * 0.628 + prog * 2.4;
        this.groundFxLayer
          .circle(gw.x + Math.cos(ang) * rad, gw.y + Math.sin(ang) * rad, 3.2 * (1 - prog * 0.4))
          .fill({ color: k % 2 === 0 ? 0xf6dc8d : 0xc084fc, alpha: (1 - prog) * 0.9 * fade });
      }
    }

    // 1.4 Incoming Orbital Strike Reticles (Astral Judgment Ultimate)
    for (const os of sim.orbitalStrikes) {
      const prog = 1 - Math.max(0, os.delay / Math.max(0.01, os.maxDelay));
      this.groundFxLayer.circle(os.x, os.y, os.radius).fill({ color: 0xf6dc8d, alpha: 0.14 });
      this.groundFxLayer.circle(os.x, os.y, os.radius * prog).fill({ color: 0x66c7e8, alpha: 0.25 });
      this.groundFxLayer.circle(os.x, os.y, os.radius).stroke({ color: 0xf6dc8d, width: 2.4, alpha: 0.92 });
    }

    // 1.5 Interactive Event-Horizon Black Hole Spire Portal (4-Frame HD-Pixel Swirling Vortex!)
    const spPortal = sim.spire?.spirePortal;
    if (spPortal?.active) {
      const isWinPortal = spPortal.kind === 'victory';
      const pSet = this.assets.get('portal_blackhole');
      const fIdx = Math.floor(sim.simTime * 7.0) % pSet.frames.length;
      this.spirePortalSprite.visible = true;
      this.spirePortalSprite.texture = pSet.frames[fIdx];
      this.spirePortalSprite.tint = isWinPortal ? 0xffe49e : 0xffffff;
      this.spirePortalSprite.position.set(
        Math.round(spPortal.x * 0.5) * 2,
        Math.round((spPortal.y + Math.sin(sim.simTime * 3.2) * 3.0) * 0.5) * 2
      );
      this.spirePortalSprite.scale.set(pSet.baseScale);
      this.spirePortalSprite.rotation = 0;
      this.spirePortalSprite.zIndex = spPortal.y - 6;

      const glowCol = isWinPortal ? 0xf6dc8d : 0xa855f7;
      const ringCol = isWinPortal ? 0xf59e0b : 0x7c3aed;
      const pPulse = 1 + Math.sin(sim.simTime * 5) * 0.08;
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 58 * pPulse).fill({ color: 0x0b0614, alpha: 0.36 });
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 60 * pPulse).stroke({ color: ringCol, width: 3, alpha: 0.78 });
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 44 * pPulse).stroke({ color: glowCol, width: 1.8, alpha: 0.85 });

      for (let k = 0; k < 8; k++) {
        const prog = (sim.simTime * 0.75 + k * 0.125) % 1;
        const rad = 68 * (1 - prog * 0.72);
        const ang = sim.simTime * 2.6 + k * ((Math.PI * 2) / 8) + prog * 1.9;
        this.groundFxLayer
          .circle(spPortal.x + Math.cos(ang) * rad, spPortal.y + Math.sin(ang) * rad * 0.78, 2.8 * (1 - prog * 0.4))
          .fill({ color: k % 2 === 0 ? 0xf6dc8d : glowCol, alpha: (1 - prog) * 0.92 });
      }
    } else {
      this.spirePortalSprite.visible = false;
    }

    // Legacy gate fallback
    for (const r of sim.floor.rooms) {
      if (r.state !== 'locked') continue;
      for (const g of r.gateTiles) {
        if (grid.get(g.tx, g.ty) !== TileType.GATE) continue;
        const x = g.tx * TILE_SIZE;
        const y = g.ty * TILE_SIZE;
        const pulse = 0.58 + Math.sin(sim.simTime * 8 + g.tx + g.ty) * 0.25;
        this.gateGfx.rect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4).fill({ color: 0xd9a441, alpha: 0.16 * pulse });
        this.gateGfx.rect(x + 5, y + 14, TILE_SIZE - 10, 8).fill({ color: 0x9b2226, alpha: 0.85 });
      }
    }

    // 2. Spawn Portals & Enemy Bomb Telegraphs
    for (const sp of sim.spawnPortals) {
      const p = 1 - sp.timer / sp.maxTimer;
      const rad = (sp.isBoss ? 64 : 28) * (0.4 + p * 0.72);
      this.groundFxLayer.circle(sp.x, sp.y, rad).fill({ color: sp.color, alpha: 0.22 });
      this.groundFxLayer.circle(sp.x, sp.y, rad).stroke({ color: sp.color, width: 2.6, alpha: 0.9 });
      this.groundFxLayer.circle(sp.x, sp.y, rad * 0.65).stroke({ color: 0xfff3c4, width: 1.4, alpha: 0.75 });
    }
    for (const z of sim.zones) {
      const prog = 1 - z.life / z.maxLife;
      this.groundFxLayer.circle(z.x, z.y, z.radius).fill({ color: 0xb82328, alpha: 0.16 });
      this.groundFxLayer.circle(z.x, z.y, z.radius * prog).fill({ color: 0xe63946, alpha: 0.28 });
      this.groundFxLayer.circle(z.x, z.y, z.radius).stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.9 });
      const ang = sim.simTime * 2.2;
      for (let k = 0; k < 4; k++) {
        const a = ang + (k * Math.PI) / 2;
        this.groundFxLayer
          .moveTo(z.x + Math.cos(a) * (z.radius * 0.72), z.y + Math.sin(a) * (z.radius * 0.72))
          .lineTo(z.x + Math.cos(a) * z.radius, z.y + Math.sin(a) * z.radius)
          .stroke({ color: 0xf6dc8d, width: 2, alpha: 0.85 });
      }
    }

    // 3. Crates, Chests, Starlight Fountains
    const crateSet = this.assets.get('crate');
    const activeCrates = new Set<number>();
    for (const c of sim.crates) {
      activeCrates.add(c.id);
      let sp = this.crateSprites.get(c.id);
      if (!sp) {
        sp = new Sprite(crateSet.frames[0]);
        sp.anchor.set(0.5, 0.74);
        sp.scale.set(crateSet.baseScale);
        this.entityLayer.addChild(sp);
        this.crateSprites.set(c.id, sp);
      }
      sp.texture = c.hitFlash > 0 ? crateSet.flashFrames[0] : crateSet.frames[0];
      sp.position.set(c.x, c.y);
      sp.zIndex = c.y;
    }
    for (const [id, sp] of this.crateSprites.entries()) {
      if (!activeCrates.has(id)) {
        sp.destroy();
        this.crateSprites.delete(id);
      }
    }

    const chestSet = this.assets.get('chest');
    for (const ch of sim.chests) {
      let sp = this.chestSprites.get(ch.id);
      if (!sp) {
        sp = new Sprite(chestSet.frames[0]);
        sp.anchor.set(0.5, 0.76);
        sp.scale.set(chestSet.baseScale);
        this.entityLayer.addChild(sp);
        this.chestSprites.set(ch.id, sp);
      }
      sp.alpha = ch.opened ? 0.55 : 1;
      sp.position.set(ch.x, ch.y - (ch.opened ? 0 : Math.sin(ch.bob) * 3.5));
      sp.zIndex = ch.y;
      if (!ch.opened) {
        this.groundFxLayer.circle(ch.x, ch.y + 4, 34).fill({ color: 0xf1cf7a, alpha: 0.16 });
        this.groundFxLayer.circle(ch.x, ch.y + 4, 34).stroke({ color: 0xf6dc8d, width: 1.6, alpha: 0.62 });
      }
    }

    const shrineSet = this.assets.get('shrine');
    for (const sh of sim.shrines) {
      let sp = this.shrineSprites.get(sh.roomId);
      if (!sp) {
        sp = new Sprite(shrineSet.frames[0]);
        sp.anchor.set(0.5, 0.76);
        sp.scale.set(shrineSet.baseScale);
        this.entityLayer.addChild(sp);
        this.shrineSprites.set(sh.roomId, sp);
      }
      sp.alpha = sh.used ? 0.55 : 1;
      sp.position.set(sh.x, sh.y);
      sp.zIndex = sh.y;
      if (!sh.used) {
        this.groundFxLayer.circle(sh.x, sh.y + 4, 38).fill({ color: 0x66c7e8, alpha: 0.18 });
        this.groundFxLayer.circle(sh.x, sh.y + 4, 38).stroke({ color: 0x8ee4fa, width: 1.6, alpha: 0.58 });
      }
    }

    const interactLbl = sim.getNearbyDungeonInteractLabel();
    if (interactLbl) {
      this.npcInteractPrompt.visible = true;
      const nextLbl = `[E] ${interactLbl}`;
      if (this.npcInteractPrompt.text !== nextLbl) this.npcInteractPrompt.text = nextLbl;
      this.npcInteractPrompt.position.set(px, py - 92);
    } else {
      this.npcInteractPrompt.visible = false;
    }

    // 4. Enemies, Sculpted Boss Rigs, Boss Arcane Seals & HP/Ward Bars
    const activeEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      activeEnemyIds.add(e.id);
      const ex = e.prevX + (e.x - e.prevX) * alpha;
      const ey = e.prevY + (e.y - e.prevY) * alpha;
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        rig = new ArticulatedSpriteRig(this.assets, e.spriteKey, (e.id * 1.37) % 10);
        this.entityLayer.addChild(rig.root);
        this.enemyRigs.set(e.id, rig);
      }
      rig.syncEnemy(e, animT, ex, ey);

      this.groundFxLayer
        .ellipse(ex, ey + e.radius * 0.62, e.radius * 1.05, e.radius * 0.4)
        .fill({ color: 0x160e09, alpha: 0.44 });

      if (e.isBoss) {
        const sealCol = e.staggerTimer > 0 ? 0xf6dc8d : e.phase >= 2 ? 0xe63946 : 0xf1cf7a;
        const r = e.radius * 1.52;
        const rot = animT * (e.phase >= 2 ? 1.4 : 0.65);
        this.groundFxLayer.circle(ex, ey + 8, r).stroke({ color: sealCol, width: 2.4, alpha: 0.7 });
        this.groundFxLayer.circle(ex, ey + 8, r * 0.78).stroke({ color: 0xfff2c2, width: 1.2, alpha: 0.42 });
        for (let k = 0; k < 3; k++) {
          const a1 = rot + (k * Math.PI * 2) / 3;
          const a2 = rot + ((k + 1) * Math.PI * 2) / 3;
          this.groundFxLayer
            .moveTo(ex + Math.cos(a1) * r, ey + 8 + Math.sin(a1) * r)
            .lineTo(ex + Math.cos(a2) * r, ey + 8 + Math.sin(a2) * r)
            .stroke({ color: sealCol, width: 1.5, alpha: 0.5 });
        }
      } else if (e.elite) {
        this.groundFxLayer.circle(ex, ey + 6, e.radius + 9).stroke({ color: 0xf1cf7a, width: 2.2, alpha: 0.82 });
      } else if (sim.spire?.eventType === 'treasure_rush' || sim.spire?.eventType === 'meteor_vault') {
        this.groundFxLayer.circle(ex, ey + 6, e.radius + 6).stroke({ color: 0xf6dc8d, width: 1.8, alpha: 0.72 });
      }

      if (e.aiState === 'telegraph' || e.aiState === 'laser_windup' || e.aiState === 'clock_windup') {
        this.groundFxLayer
          .moveTo(ex, ey)
          .lineTo(ex + Math.cos(e.aimAngle) * 440, ey + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xe63946, width: 6, alpha: 0.28 });
        this.groundFxLayer
          .moveTo(ex, ey)
          .lineTo(ex + Math.cos(e.aimAngle) * 440, ey + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xf6dc8d, width: 2.2, alpha: 0.92 });
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.elite ? 52 : 38;
        const bx = ex - bw / 2;
        const by = ey - e.radius * 2.1 - 10;
        this.enemyHpGfx.rect(bx - 1.5, by - 1.5, bw + 3, 7).fill({ color: 0x160e09, alpha: 0.92 });
        this.enemyHpGfx
          .rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4)
          .fill({ color: e.elite ? 0xf1cf7a : 0xc93b3f });
      }
    }
    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!activeEnemyIds.has(id)) {
        rig.destroy();
        this.enemyRigs.delete(id);
      }
    }
  }
}
