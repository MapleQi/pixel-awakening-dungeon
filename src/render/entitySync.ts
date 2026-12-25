import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { isMainQuestReadyToClaim } from '../sim/rpg/progression';
import { GameSimulation } from '../sim/simulation';
import { TILE_SIZE, TileType } from '../sim/world/tileGrid';
import { AssetRegistry } from './assetRegistry';
import { LightingSystem } from './lightingSystem';

interface AnimatedDecorProp {
  sprite: Sprite;
  spriteKey: string;
  fps: number;
}

/**
 * EntitySync:
 * Synchronizes all world-space sprites (Hero, Held Weapon, Pet, Town NPCs & Decor Props,
 * Lamps, Dungeon Enemies, Crates, Chests, Shrines), Boss arcane seals, HP bars, and labels.
 */
export class EntitySync {
  readonly groundFxLayer = new Graphics();
  readonly gateGfx = new Graphics();
  readonly entityLayer = new Container();
  readonly enemyHpGfx = new Graphics();
  readonly labelLayer = new Container();

  private playerSprite: Sprite;
  private weaponSprite: Sprite;
  private weaponFlipY = 1;
  private petSprite: Sprite;
  private spirePortalSprite: Sprite;
  private playerTitleText: Text;
  private npcInteractPrompt: Text;

  private lampSprites: Sprite[] = [];
  private decorProps: AnimatedDecorProp[] = [];
  private npcSprites = new Map<string, Sprite>();
  private activeNpcLabels = new Map<string, Text>();
  private enemySprites = new Map<number, Sprite>();
  private crateSprites = new Map<number, Sprite>();
  private chestSprites = new Map<number, Sprite>();
  private shrineSprites = new Map<number, Sprite>();

  constructor(private readonly assets: AssetRegistry) {
    this.entityLayer.sortableChildren = true;

    this.playerSprite = new Sprite(this.assets.get('student').frames[0]);
    this.playerSprite.anchor.set(0.5, 0.68);
    this.entityLayer.addChild(this.playerSprite);

    this.weaponSprite = new Sprite(this.assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.24, 0.52);
    this.entityLayer.addChild(this.weaponSprite);

    this.petSprite = new Sprite(this.assets.get('pet_cat').frames[0]);
    this.petSprite.anchor.set(0.5, 0.68);
    this.petSprite.visible = false;
    this.entityLayer.addChild(this.petSprite);

    this.spirePortalSprite = new Sprite(this.assets.get('portal_blackhole').frames[0]);
    this.spirePortalSprite.anchor.set(0.5, 0.52);
    this.spirePortalSprite.visible = false;
    this.entityLayer.addChild(this.spirePortalSprite);

    this.playerTitleText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 11,
        fontWeight: '900',
        fill: '#f1cf7a',
        stroke: { color: '#160e09', width: 3.5 },
      }),
    });
    this.playerTitleText.anchor.set(0.5, 1);
    this.labelLayer.addChild(this.playerTitleText);

    this.npcInteractPrompt = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
        fontSize: 12,
        fontWeight: '900',
        fill: '#f6dc8d',
        stroke: { color: '#160e09', width: 4 },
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
    for (const s of this.npcSprites.values()) s.destroy();
    this.npcSprites.clear();
    for (const t of this.activeNpcLabels.values()) t.destroy();
    this.activeNpcLabels.clear();
    for (const s of this.enemySprites.values()) s.destroy();
    this.enemySprites.clear();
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
      sp.anchor.set(0.5, 0.78);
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
      sp.anchor.set(0.5, 0.82);
      sp.position.set(lp.x, lp.y);
      sp.scale.set(lampSet.baseScale);
      sp.zIndex = lp.y;
      this.entityLayer.addChild(sp);
      this.lampSprites.push(sp);
      lighting.addFlickerLight(lp.x, lp.y - 18, 0xf6c968, 2.65, 0.28);
    }

    for (const npc of sim.town.npcs) {
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      const set = this.assets.get(npc.spriteKey);
      const sp = new Sprite(set.frames[0]);
      sp.anchor.set(0.5, 0.74);
      sp.position.set(wx, wy);
      sp.scale.set(set.baseScale);
      sp.zIndex = wy;
      this.entityLayer.addChild(sp);
      this.npcSprites.set(npc.id, sp);

      lighting.addFlickerLight(wx, wy - 8, npc.glowColor, 2.1, 0.22);

      const lbl = new Text({
        text: `${npc.name}\n[${npc.roleTag}]`,
        style: new TextStyle({
          fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
          fontSize: 11.5,
          fontWeight: '900',
          fill: '#f8ecd3',
          align: 'center',
          stroke: { color: '#160e09', width: 3.8 },
        }),
      });
      lbl.anchor.set(0.5, 1);
      lbl.position.set(wx, wy - 38);
      this.labelLayer.addChild(lbl);
      this.activeNpcLabels.set(npc.id, lbl);
    }
  }

  populateDungeonProps(sim: GameSimulation, lighting: LightingSystem): void {
    if (!sim.floor) return;
    const lampSet = this.assets.get('lamp');
    for (const lp of sim.floor.torches) {
      const sp = new Sprite(lampSet.frames[0]);
      sp.anchor.set(0.5, 0.82);
      sp.position.set(lp.x, lp.y);
      sp.scale.set(lampSet.baseScale * 0.94);
      sp.zIndex = lp.y;
      this.entityLayer.addChild(sp);
      this.lampSprites.push(sp);
      lighting.addFlickerLight(lp.x, lp.y - 16, sim.currentBiome.torchColor, 2.45, 0.27);
    }
  }

  syncFrame(sim: GameSimulation): void {
    const lampFrames = this.assets.get('lamp').frames;
    const lampIdx = Math.floor(sim.simTime * 7) % lampFrames.length;
    for (const ls of this.lampSprites) ls.texture = lampFrames[lampIdx];

    for (const dp of this.decorProps) {
      if (dp.fps <= 0) continue;
      const frames = this.assets.get(dp.spriteKey).frames;
      dp.sprite.texture = frames[Math.floor(sim.simTime * dp.fps) % frames.length];
    }

    this.groundFxLayer.clear();
    this.gateGfx.clear();
    this.enemyHpGfx.clear();

    // Player + Overhead Title + Held Weapon + Pet
    const heroSet = this.assets.get('student');
    const isMoving = Math.hypot(sim.player.vx, sim.player.vy) > 10 || sim.player.dashTime > 0;
    const heroClip = isMoving && heroSet.clips?.walk ? heroSet.clips.walk : heroSet.frames;
    const frameIdx = Math.floor(sim.player.animTimer) % heroClip.length;
    const isActiveDungeonCombat = sim.sceneMode === 'dungeon' && sim.state === 'dungeon_playing';
    const showHurtFlash = isActiveDungeonCombat && sim.player.hurtFlash > 0;
    const showInvulnBlink = isActiveDungeonCombat && sim.player.invulnTimer > 0 && sim.player.dashTime <= 0;
    this.playerSprite.texture = showHurtFlash
      ? heroSet.flashFrames[frameIdx % heroSet.flashFrames.length]
      : heroClip[frameIdx];
    this.playerSprite.position.set(sim.player.x, sim.player.y);
    const pScale = heroSet.baseScale;
    this.playerSprite.scale.set(sim.player.facingLeft ? -pScale : pScale, pScale);
    this.playerSprite.alpha = showInvulnBlink && Math.floor(sim.simTime * 22) % 2 === 0 ? 0.55 : 1;
    this.playerSprite.zIndex = sim.player.y;
    this.groundFxLayer.ellipse(sim.player.x, sim.player.y + 14, 15, 6.5).fill({ color: 0x160e09, alpha: 0.42 });

    const title = sim.build.activeTitle;
    if (title) {
      this.playerTitleText.visible = true;
      this.playerTitleText.text = `【${title.name}】`;
      this.playerTitleText.style.fill = title.color;
      this.playerTitleText.position.set(sim.player.x, sim.player.y - 38);
    } else {
      this.playerTitleText.visible = false;
    }

    if (sim.sceneMode === 'dungeon') {
      const wSet = this.assets.get(sim.build.weaponSpriteKey);
      const wIdx = Math.floor(sim.simTime * 10) % wSet.frames.length;
      this.weaponSprite.visible = true;
      this.weaponSprite.texture = wSet.frames[wIdx];
      const ang = sim.player.aimAngle;
      const cosA = Math.cos(ang);
      if (cosA < -0.18) this.weaponFlipY = -1;
      else if (cosA > 0.18) this.weaponFlipY = 1;

      const isBlade = sim.build.weaponArchetype === 'pen_blade';
      const swingDir = sim.player.attackCounter % 2 === 0 ? 1 : -1;
      const swingProgress = Math.min(1, sim.player.recoil / 7);
      const swingRot = isBlade ? swingDir * (0.95 - swingProgress * 1.9) * (swingProgress > 0.02 ? 1 : 0) : 0;
      const distOff = isBlade ? 14 + swingProgress * 4 : 15 - sim.player.recoil * 0.6;
      const finalAng = ang + swingRot;

      this.weaponSprite.position.set(
        sim.player.x + Math.cos(finalAng) * distOff,
        sim.player.y - 2 + Math.sin(finalAng) * distOff
      );
      this.weaponSprite.rotation = finalAng;
      this.weaponSprite.scale.set(wSet.baseScale, wSet.baseScale * this.weaponFlipY);
      this.weaponSprite.zIndex = sim.player.y + 2;
    } else {
      this.weaponSprite.visible = false;
    }

    const petDef = sim.build.activePet;
    if (petDef) {
      const pSet = this.assets.get(petDef.spriteKey);
      const pf = Math.floor(sim.pet.animTimer) % pSet.frames.length;
      this.petSprite.visible = true;
      this.petSprite.texture = pSet.frames[pf];
      this.petSprite.position.set(sim.pet.x, sim.pet.y - Math.abs(Math.sin(sim.pet.animTimer)) * 3.5);
      this.petSprite.scale.set(sim.pet.facingLeft ? -pSet.baseScale : pSet.baseScale, pSet.baseScale);
      this.petSprite.zIndex = sim.pet.y;
      this.groundFxLayer.ellipse(sim.pet.x, sim.pet.y + 10, 11, 4.8).fill({ color: 0x160e09, alpha: 0.34 });
    } else {
      this.petSprite.visible = false;
    }

    if (sim.sceneMode === 'town') {
      this.spirePortalSprite.visible = false;
      this.syncTownDynamic(sim);
    } else if (sim.sceneMode === 'dungeon') {
      this.syncDungeonDynamic(sim);
    }
  }

  private syncTownDynamic(sim: GameSimulation): void {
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
      const sp = this.npcSprites.get(npc.id);
      if (!sp) continue;
      const set = this.assets.get(npc.spriteKey);
      sp.texture = set.frames[Math.floor(sim.simTime * 3.2) % set.frames.length];
      const wx = (npc.tileX + 0.5) * TILE_SIZE;
      const wy = (npc.tileY + 0.5) * TILE_SIZE;
      this.groundFxLayer.ellipse(wx, wy + 13, 17, 7).fill({ color: 0x160e09, alpha: 0.38 });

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
      const pulse = 1 + Math.sin(sim.simTime * 5.5) * 0.08;
      this.groundFxLayer.circle(wx, wy + 6, 34 * pulse).stroke({ color: 0xf6dc8d, width: 2.5, alpha: 0.88 });
      this.groundFxLayer.circle(wx, wy + 6, 28 * pulse).stroke({ color: 0xc89131, width: 1.4, alpha: 0.65 });
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] 交谈 · ${sim.nearbyTownNpc.name}`;
      this.npcInteractPrompt.position.set(wx, wy - 70);
    } else {
      this.npcInteractPrompt.visible = false;
    }
  }

  private syncDungeonDynamic(sim: GameSimulation): void {
    if (!sim.floor) return;
    const grid = sim.floor.grid;

    // 1. Live Rotating Spire Astrolabe Floor Seal (tints dynamically to active layer event!)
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

    // 1.5 Interactive Event-Horizon Black Hole Spire Portal
    const spPortal = sim.spire?.spirePortal;
    if (spPortal?.active) {
      const isWinPortal = spPortal.kind === 'victory';
      const pSet = this.assets.get('portal_blackhole');
      const pf = Math.floor(sim.simTime * 7.5) % pSet.frames.length;
      this.spirePortalSprite.visible = true;
      this.spirePortalSprite.texture = pSet.frames[pf];
      this.spirePortalSprite.tint = isWinPortal ? 0xffe49e : 0xffffff;
      this.spirePortalSprite.position.set(spPortal.x, spPortal.y + Math.sin(sim.simTime * 3.2) * 3);
      const scalePulse = 1 + Math.sin(sim.simTime * 4.2) * 0.04;
      this.spirePortalSprite.scale.set(pSet.baseScale * (isWinPortal ? 1.15 : 1.0) * scalePulse);
      this.spirePortalSprite.zIndex = spPortal.y - 6;

      const glowCol = isWinPortal ? 0xf6dc8d : 0xa855f7;
      const ringCol = isWinPortal ? 0xf59e0b : 0x7c3aed;
      const pPulse = 1 + Math.sin(sim.simTime * 5) * 0.08;
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 52 * pPulse).fill({ color: 0x0b0614, alpha: 0.42 });
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 54 * pPulse).stroke({ color: ringCol, width: 3, alpha: 0.78 });
      this.groundFxLayer.circle(spPortal.x, spPortal.y, 40 * pPulse).stroke({ color: glowCol, width: 1.8, alpha: 0.85 });

      // 8 inward-spiraling gravitational accretion particles
      for (let k = 0; k < 8; k++) {
        const prog = (sim.simTime * 0.75 + k * 0.125) % 1;
        const rad = 64 * (1 - prog * 0.72);
        const ang = sim.simTime * 2.6 + k * ((Math.PI * 2) / 8) + prog * 1.9;
        this.groundFxLayer
          .circle(spPortal.x + Math.cos(ang) * rad, spPortal.y + Math.sin(ang) * rad * 0.78, 2.6 * (1 - prog * 0.4))
          .fill({ color: k % 2 === 0 ? 0xf6dc8d : glowCol, alpha: (1 - prog) * 0.92 });
      }
    } else {
      this.spirePortalSprite.visible = false;
    }

    // Legacy gate fallback (no-op on gate-free Spire Arenas)
    for (const r of sim.floor.rooms) {
      if (r.state !== 'locked') continue;
      for (const g of r.gateTiles) {
        if (grid.get(g.tx, g.ty) !== TileType.GATE) continue;
        const x = g.tx * TILE_SIZE;
        const y = g.ty * TILE_SIZE;
        const pulse = 0.58 + Math.sin(sim.simTime * 8 + g.tx + g.ty) * 0.25;
        this.gateGfx.rect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4).fill({ color: 0xd9a441, alpha: 0.16 * pulse });
        this.gateGfx.rect(x + 5, y + 14, TILE_SIZE - 10, 8).fill({ color: 0x9b2226, alpha: 0.85 });
        this.gateGfx.rect(x + 8, y + 16, TILE_SIZE - 16, 4).fill({ color: 0xf6dc8d, alpha: 0.92 * pulse });
        this.gateGfx.rect(x + 17, y + 12, 6, 12).fill({ color: 0xfff5d6, alpha: 0.8 * pulse });
      }
    }

    // 2. Spawn Portals & AoE Telegraphs
    for (const sp of sim.spawnPortals) {
      const p = 1 - sp.timer / sp.maxTimer;
      const rad = (sp.isBoss ? 58 : 26) * (0.4 + p * 0.72);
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
        sp.anchor.set(0.5, 0.7);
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
        sp.anchor.set(0.5, 0.7);
        sp.scale.set(chestSet.baseScale);
        this.entityLayer.addChild(sp);
        this.chestSprites.set(ch.id, sp);
      }
      sp.texture = ch.opened ? chestSet.frames[1] ?? chestSet.frames[0] : chestSet.frames[0];
      sp.position.set(ch.x, ch.y - (ch.opened ? 0 : Math.sin(ch.bob) * 3));
      sp.zIndex = ch.y;
      if (!ch.opened) {
        this.groundFxLayer.circle(ch.x, ch.y + 4, 30).fill({ color: 0xf1cf7a, alpha: 0.16 });
        this.groundFxLayer.circle(ch.x, ch.y + 4, 30).stroke({ color: 0xf6dc8d, width: 1.5, alpha: 0.55 });
      }
    }

    const shrineSet = this.assets.get('shrine');
    for (const sh of sim.shrines) {
      let sp = this.shrineSprites.get(sh.roomId);
      if (!sp) {
        sp = new Sprite(shrineSet.frames[0]);
        sp.anchor.set(0.5, 0.7);
        sp.scale.set(shrineSet.baseScale);
        this.entityLayer.addChild(sp);
        this.shrineSprites.set(sh.roomId, sp);
      }
      sp.texture = sh.used ? shrineSet.frames[1] ?? shrineSet.frames[0] : shrineSet.frames[0];
      sp.position.set(sh.x, sh.y);
      sp.zIndex = sh.y;
      if (!sh.used) {
        this.groundFxLayer.circle(sh.x, sh.y + 4, 36).fill({ color: 0x66c7e8, alpha: 0.18 });
        this.groundFxLayer.circle(sh.x, sh.y + 4, 36).stroke({ color: 0x8ee4fa, width: 1.5, alpha: 0.55 });
      }
    }

    const interactLbl = sim.getNearbyDungeonInteractLabel();
    if (interactLbl) {
      this.npcInteractPrompt.visible = true;
      this.npcInteractPrompt.text = `[E] ${interactLbl}`;
      this.npcInteractPrompt.position.set(sim.player.x, sim.player.y - 60);
    } else {
      this.npcInteractPrompt.visible = false;
    }

    // 4. Enemies, Boss Arcane Seals & HP Bars
    const activeEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      activeEnemyIds.add(e.id);
      let sp = this.enemySprites.get(e.id);
      const set = this.assets.get(e.spriteKey);
      if (!sp) {
        sp = new Sprite(set.frames[0]);
        sp.anchor.set(0.5, 0.68);
        this.entityLayer.addChild(sp);
        this.enemySprites.set(e.id, sp);
      }
      const fi = Math.floor(e.animTimer) % set.frames.length;
      sp.texture = e.hitFlash > 0 ? set.flashFrames[fi] : set.frames[fi];
      sp.position.set(e.x, e.y);
      const norm = set.scaleNorm;
      const sx = e.scale * norm * (1 + e.squash * 0.22);
      const sy = e.scale * norm * (1 - e.squash * 0.16);
      sp.scale.set(e.facingLeft ? -sx : sx, sy);
      sp.zIndex = e.y;

      this.groundFxLayer
        .ellipse(e.x, e.y + e.radius * 0.72, e.radius * 0.9, e.radius * 0.36)
        .fill({ color: 0x160e09, alpha: 0.42 });

      if (e.isBoss) {
        const sealCol = e.phase >= 2 ? 0xe63946 : 0xf1cf7a;
        const r = e.radius * 1.48;
        const rot = sim.simTime * (e.phase >= 2 ? 1.4 : 0.65);
        this.groundFxLayer.circle(e.x, e.y + 8, r).stroke({ color: sealCol, width: 2.2, alpha: 0.65 });
        this.groundFxLayer.circle(e.x, e.y + 8, r * 0.78).stroke({ color: 0xfff2c2, width: 1.2, alpha: 0.4 });
        for (let k = 0; k < 3; k++) {
          const a1 = rot + (k * Math.PI * 2) / 3;
          const a2 = rot + ((k + 1) * Math.PI * 2) / 3;
          this.groundFxLayer
            .moveTo(e.x + Math.cos(a1) * r, e.y + 8 + Math.sin(a1) * r)
            .lineTo(e.x + Math.cos(a2) * r, e.y + 8 + Math.sin(a2) * r)
            .stroke({ color: sealCol, width: 1.5, alpha: 0.48 });
        }
      } else if (e.elite) {
        this.groundFxLayer.circle(e.x, e.y + 6, e.radius + 7).stroke({ color: 0xf1cf7a, width: 2.2, alpha: 0.8 });
      } else if (sim.spire?.eventType === 'treasure_rush') {
        this.groundFxLayer.circle(e.x, e.y + 6, e.radius + 5).stroke({ color: 0xf6dc8d, width: 1.8, alpha: 0.72 });
      }

      if (e.aiState === 'telegraph' || e.aiState === 'laser_windup' || e.aiState === 'clock_windup') {
        this.groundFxLayer
          .moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 440, e.y + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xe63946, width: 6, alpha: 0.25 });
        this.groundFxLayer
          .moveTo(e.x, e.y)
          .lineTo(e.x + Math.cos(e.aimAngle) * 440, e.y + Math.sin(e.aimAngle) * 440)
          .stroke({ color: 0xf6dc8d, width: 2, alpha: 0.9 });
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.elite ? 48 : 36;
        const bx = e.x - bw / 2;
        const by = e.y - e.radius - 16;
        this.enemyHpGfx.rect(bx - 1.5, by - 1.5, bw + 3, 7).fill({ color: 0x160e09, alpha: 0.92 });
        this.enemyHpGfx
          .rect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4)
          .fill({ color: e.elite ? 0xf1cf7a : 0xc93b3f });
      }
    }
    for (const [id, sp] of this.enemySprites.entries()) {
      if (!activeEnemyIds.has(id)) {
        sp.destroy();
        this.enemySprites.delete(id);
      }
    }
  }
}
