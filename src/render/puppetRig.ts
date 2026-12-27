import { Container, Graphics, Sprite } from 'pixi.js';
import { EnemyEntity } from '../sim/ai/brains';
import { GameSimulation } from '../sim/simulation';
import { AssetRegistry } from './assetRegistry';
import { HeroPaletteFilter } from './heroPaletteFilter';

const FLYING_ENEMY_KEYS = new Set([
  'origami',
  'coil_sentinel',
  'hourglass_wraith',
  'boss_grimoire',
  'boss_clock',
]);

const IDLE_BLINK_SEQ = [0, 1, 2, 1, 0, 1, 2, 3];

interface PixelDustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: number;
  glow: boolean;
}

const CLIP_HEAD_CUT_Y: Record<string, number> = {
  hero_idle: 0.33,
  hero_run: 0.35,
  hero_atk1: 0.38,
  hero_atk2: 0.36,
  hero_atk3: 0.37,
  hero_dash: 0.36,
  hero_cast: 0.46,
};

function snapPx(v: number): number {
  return Math.round(v);
}

/**
 * V6 Phase-1 Equipment-Aware 20-Frame 32-Bit HD-Pixel Protagonist Rig:
 *   - Real-time PixiJS v8 GLSL Palette-Swap Filter for Body Robes & Armor Sets across all 20 frames
 *     (protecting face, eyes, hair, and #141024 ink outlines!) + dynamic melee blade energy tinting
 *   - Always-visible carried weapon in BOTH Academy Town Hall and Dungeons with 4 differentiated
 *     archetype stances & combat feedback (Pen-Blade, Cube-Gun, Alch-Cannon, Star-Staff)
 *   - Tier/Rarity/Enhancement weapon sparkles, Boots-driven sprint dust sparks, and Set Mastery aura
 */
export class HeroPuppetRig {
  readonly root = new Container();

  private readonly auraBackGfx = new Graphics();
  private readonly dustGfx = new Graphics();
  private readonly muzzleGfx = new Graphics();
  private readonly bodySprite: Sprite;
  private readonly heldWeaponSprite: Sprite;
  private readonly paletteFilter: HeroPaletteFilter | null = null;

  private readonly dustPuffs: PixelDustPuff[] = [];
  private runTime = 0;
  private prevRunFrame = -1;
  private prevSpeed = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private posInited = false;
  private lastWeaponKey = '';
  private sparkleCd = 0;
  private filterActive = false;

  constructor(private readonly assets: AssetRegistry) {
    this.root.addChild(this.auraBackGfx);
    this.root.addChild(this.dustGfx);

    const idleSet = assets.get('hero_idle');
    this.bodySprite = new Sprite(idleSet.frames[0]);
    this.bodySprite.anchor.set(idleSet.anchorX, idleSet.anchorY);
    this.bodySprite.scale.set(idleSet.baseScale);
    this.root.addChild(this.bodySprite);

    try {
      this.paletteFilter = new HeroPaletteFilter();
    } catch {
      this.paletteFilter = null;
    }

    const wSet = assets.get('wpn_pen_blade');
    this.heldWeaponSprite = new Sprite(wSet.frames[0]);
    this.heldWeaponSprite.anchor.set(wSet.anchorX, wSet.anchorY);
    this.heldWeaponSprite.scale.set(wSet.baseScale);
    this.heldWeaponSprite.visible = false;
    this.root.addChild(this.heldWeaponSprite);
    this.root.addChild(this.muzzleGfx);
  }

  private spawnPixelDust(
    offsetX: number,
    dirX: number,
    count = 3,
    color = 0xf4e6ca,
    glow = false,
    offsetY = -2
  ): void {
    for (let i = 0; i < count; i++) {
      this.dustPuffs.push({
        x: offsetX + (Math.random() - 0.5) * 8,
        y: offsetY + (Math.random() - 0.5) * 4,
        vx: -dirX * (22 + Math.random() * 28) + (Math.random() - 0.5) * 14,
        vy: -(12 + Math.random() * 18),
        size: Math.random() < 0.5 ? 3 : 4,
        life: 0.26 + Math.random() * 0.14,
        maxLife: 0.4,
        color,
        glow,
      });
    }
  }

  private stepPixelDust(dt: number, dxWorld: number, dyWorld: number): void {
    this.dustGfx.clear();
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.dustPuffs.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt - dxWorld;
      d.y += d.vy * dt - dyWorld;
      d.vx *= Math.pow(0.08, dt);
      const frac = d.life / d.maxLife;
      const sz = frac > 0.35 ? d.size : 2;
      const sx = snapPx(d.x - sz * 0.5);
      const sy = snapPx(d.y - sz * 0.5);
      if (d.glow) {
        this.dustGfx.rect(sx - 1, sy - 1, sz + 2, sz + 2).fill({ color: d.color, alpha: frac * 0.42 });
        this.dustGfx.rect(sx, sy, sz, sz).fill({ color: 0xfff8dc, alpha: frac * 0.92 });
      } else {
        this.dustGfx.rect(sx, sy + 2, sz, sz).fill({ color: 0x141024, alpha: frac * 0.38 });
        this.dustGfx.rect(sx, sy, sz, sz).fill({ color: d.color, alpha: frac * 0.78 });
      }
    }
  }

  private drawMasteryAura(t: number, auraTier: 0 | 1 | 2, auraColor: number): void {
    this.auraBackGfx.clear();
    if (auraTier === 0) return;

    // Subtle grounded mastery crest ring for Tier-2 (4pc Set / +8 / Legendary)
    if (auraTier >= 2) {
      const pulse = 1 + Math.sin(t * 3.4) * 0.05;
      this.auraBackGfx
        .ellipse(0, -1, 22 * pulse, 8.5 * pulse)
        .stroke({ color: auraColor, width: 1.4, alpha: 0.34 });
    }

    // Restrained pixel-snapped rising stardust motes orbiting the Hero silhouette
    const moteCount = auraTier >= 2 ? 5 : 3;
    for (let i = 0; i < moteCount; i++) {
      const phase = (t * 0.42 + i / moteCount) % 1;
      const ang = t * 1.35 + i * ((Math.PI * 2) / moteCount);
      const rx = 18 + (i % 2) * 5;
      const mx = snapPx(Math.cos(ang) * rx);
      const my = snapPx(-6 - phase * 58);
      const fade = Math.sin(phase * Math.PI);
      this.auraBackGfx.rect(mx - 2, my - 2, 4, 4).fill({ color: auraColor, alpha: fade * 0.35 });
      this.auraBackGfx.rect(mx - 1, my - 1, 2, 2).fill({ color: 0xfff8dc, alpha: fade * 0.85 });
    }
  }

  sync(sim: GameSimulation, dt: number, renderX = sim.player.x, renderY = sim.player.y, animT = sim.simTime): void {
    const p = sim.player;
    const vis = sim.build.visualLoadout;
    const t = animT;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    const dxWorld = this.posInited ? renderX - this.lastPlayerX : 0;
    const dyWorld = this.posInited ? renderY - this.lastPlayerY : 0;
    this.lastPlayerX = renderX;
    this.lastPlayerY = renderY;
    this.posInited = true;

    const speed = Math.hypot(p.vx, p.vy);
    const isMoving = speed > 14;
    const isDashing = p.dashTime > 0;
    const isDungeon = sim.sceneMode === 'dungeon';
    const isActiveCombat = isDungeon && sim.state === 'dungeon_playing';
    const archetype = sim.build.weaponArchetype;
    const isMelee = archetype === 'pen_blade';
    const isAttacking = isDungeon && p.attackSwingTimer > 0;
    const isSkillCast = isDungeon && p.skillCastTimer > 0;
    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;

    this.root.position.set(renderX, renderY + 14);
    this.root.zIndex = renderY;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.52 : 1;

    const faceSign = p.facingLeft ? -1 : 1;
    const dustCol = vis.hasEnhancedTrail ? vis.trailColor : 0xf4e6ca;

    if (this.prevSpeed > 150 && speed < 35 && !isDashing) {
      this.spawnPixelDust(faceSign * 6, faceSign, 4, dustCol, vis.hasEnhancedTrail);
    }
    this.prevSpeed += (speed - this.prevSpeed) * Math.min(1, safeDt * 14);

    // ==================== SELECT V6 PIXEL ANIMATION CLIP & FRAME ====================
    let clipKey = 'hero_idle';
    let frameIdx = 0;

    if (isDashing) {
      clipKey = 'hero_dash';
      frameIdx = 0;
      if (Math.random() < safeDt * 24) {
        this.spawnPixelDust(-faceSign * 8, faceSign, 1, vis.trailColor, true);
      }
    } else if (isSkillCast) {
      clipKey = 'hero_cast';
      frameIdx = 0;
    } else if (isAttacking && isMelee) {
      const strikeStep = (p.comboStep + 2) % 3;
      clipKey = strikeStep === 0 ? 'hero_atk1' : strikeStep === 1 ? 'hero_atk2' : 'hero_atk3';
      const dur = Math.max(0.14, p.attackDuration || 0.26);
      const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
      const windupCut = strikeStep === 2 ? 0.3 : 0.25;
      frameIdx = prog < windupCut ? 0 : 1;
      if (frameIdx === 1 && this.prevRunFrame !== -10 - strikeStep) {
        this.prevRunFrame = -10 - strikeStep;
        this.spawnPixelDust(
          -faceSign * 6,
          faceSign,
          strikeStep === 2 ? 6 : 3,
          vis.weaponAccentColor,
          vis.weaponRarity !== 'common' || strikeStep === 2
        );
      }
    } else if (isMoving) {
      clipKey = 'hero_run';
      const speedNorm = Math.max(0.75, Math.min(1.45, speed / 245));
      this.runTime += safeDt * 12.0 * speedNorm;
      frameIdx = Math.floor(this.runTime) % 8;
      // Symmetric footstep dust on left/right stride contact frames (0 & 4)
      if ((frameIdx === 0 || frameIdx === 4) && frameIdx !== this.prevRunFrame) {
        this.prevRunFrame = frameIdx;
        this.spawnPixelDust(
          -faceSign * 6,
          p.vx > 0 ? 1 : p.vx < 0 ? -1 : faceSign,
          3,
          dustCol,
          vis.hasEnhancedTrail
        );
      }
    } else {
      clipKey = 'hero_idle';
      frameIdx = IDLE_BLINK_SEQ[Math.floor(t * 5.5) % IDLE_BLINK_SEQ.length];
      this.prevRunFrame = -1;
    }

    const set = this.assets.get(clipKey);
    const safeIdx = Math.min(set.frames.length - 1, Math.max(0, frameIdx));
    const anc = set.frameAnchors[safeIdx] ?? { ax: set.anchorX, ay: set.anchorY };
    this.bodySprite.texture = showHurtFlash ? set.flashFrames[safeIdx] : set.frames[safeIdx];
    this.bodySprite.anchor.set(anc.ax, anc.ay);
    this.bodySprite.scale.set(faceSign * set.baseScale, set.baseScale);
    this.bodySprite.tint = showHurtFlash ? 0xffe4b5 : 0xffffff;

    // ==================== LIVE GLSL PALETTE-SWAP FILTER (ROBES / SETS / BLADE ENERGY) ====================
    if (this.paletteFilter) {
      const headCutY = CLIP_HEAD_CUT_Y[clipKey] ?? 0.35;
      const isBladeSwing = clipKey === 'hero_atk1' || clipKey === 'hero_atk2' || clipKey === 'hero_atk3';
      const shouldTintBlade = isBladeSwing && (vis.weaponRarity !== 'common' || vis.weaponTier >= 4);
      const wantFilter =
        !showHurtFlash &&
        this.paletteFilter.configure(vis.paletteId, headCutY, shouldTintBlade, vis.weaponAccentColor);
      if (wantFilter !== this.filterActive) {
        this.filterActive = wantFilter;
        this.bodySprite.filters = wantFilter ? [this.paletteFilter] : null;
      }
    }

    // ==================== ALWAYS-VISIBLE CARRIED WEAPON & 4-ARCHETYPE COMBAT RIG ====================
    this.muzzleGfx.clear();
    const hideForBakedPose = isSkillCast || isDashing || (isMelee && isAttacking);
    this.heldWeaponSprite.visible = !hideForBakedPose;

    if (!hideForBakedPose) {
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.heldWeaponSprite.texture = wSet.frames[0];
        this.heldWeaponSprite.anchor.set(wSet.anchorX, wSet.anchorY);
        this.heldWeaponSprite.scale.set(wSet.baseScale);
      }
      const wSet = this.assets.get(wKey);
      const strideBob = isMoving ? (frameIdx % 2 === 0 ? 0 : -2) : Math.sin(t * 2.6) * 0.9;
      const strideSway = isMoving ? Math.sin(this.runTime * Math.PI * 0.25) * 0.14 : Math.sin(t * 2.2) * 0.04;

      let wx = faceSign * 8;
      let wy = -28 + strideBob;
      let wRot = 0;
      let flipY = p.facingLeft;
      let tipDist = 36;
      const wScale = wSet.baseScale * (isDungeon ? 1.0 : 0.92);

      if (!isDungeon) {
        // Academy Town Hall: Natural differentiated carry stances for all 4 weapon archetypes!
        if (archetype === 'pen_blade') {
          wx = faceSign * 9;
          wy = -24 + strideBob;
          wRot = (faceSign > 0 ? -0.42 : Math.PI + 0.42) + strideSway * faceSign;
          tipDist = 38;
        } else if (archetype === 'cube_gun') {
          wx = faceSign * 9;
          wy = -27 + strideBob;
          wRot = (faceSign > 0 ? 0.08 : Math.PI - 0.08) + strideSway * 0.5;
          tipDist = 32;
        } else if (archetype === 'alch_cannon') {
          wx = faceSign * 6;
          wy = -24 + strideBob;
          wRot = (faceSign > 0 ? -0.1 : Math.PI + 0.1) + strideSway * 0.4;
          tipDist = 36;
        } else {
          // star_staff: upright tilted mage staff stance
          wx = faceSign * 11;
          wy = -27 + strideBob;
          wRot = (faceSign > 0 ? -1.04 : Math.PI + 1.04) + strideSway * 0.6;
          tipDist = 42;
        }
      } else {
        // Dungeon Combat: Archetype-specific aiming, recoil kick, heavy cannon pitch, & staff thrust!
        const quantAim = Math.round(p.aimAngle / (Math.PI / 16)) * (Math.PI / 16);
        if (archetype === 'pen_blade') {
          // Ready melee guard between swings
          wx = faceSign * 9;
          wy = -26 + strideBob;
          wRot = (faceSign > 0 ? -0.58 : Math.PI + 0.58) + strideSway * faceSign;
          tipDist = 38;
        } else if (archetype === 'cube_gun') {
          const recoilPx = p.recoil * 1.45;
          wx = faceSign * 5 - Math.cos(quantAim) * recoilPx;
          wy = -31 - Math.sin(quantAim) * recoilPx + strideBob;
          wRot = quantAim;
          tipDist = 34;
        } else if (archetype === 'alch_cannon') {
          // Heavy cannon kickback + upward muzzle pitch!
          const recoilPx = p.recoil * 2.15;
          const kickPitch = -faceSign * Math.min(0.28, p.recoil * 0.032);
          wx = faceSign * 4 - Math.cos(quantAim) * recoilPx;
          wy = -28 - Math.sin(quantAim) * recoilPx + strideBob;
          wRot = quantAim + kickPitch;
          tipDist = 40;
        } else {
          // star_staff: rhythmic forward cast thrust & subtle arcane sweep!
          const castProg =
            isAttacking && p.attackDuration > 0
              ? Math.sin((1 - Math.max(0, Math.min(1, p.attackSwingTimer / p.attackDuration))) * Math.PI)
              : 0;
          const thrustPx = castProg * 8.5 - p.recoil * 0.4;
          const sweepRad = faceSign * castProg * 0.24;
          wx = faceSign * 6 + Math.cos(quantAim) * thrustPx;
          wy = -31 + Math.sin(quantAim) * thrustPx + strideBob;
          wRot = quantAim + sweepRad;
          tipDist = 46;
        }
      }

      this.heldWeaponSprite.position.set(wx, wy);
      this.heldWeaponSprite.rotation = wRot;
      this.heldWeaponSprite.scale.set(wScale, flipY ? -wScale : wScale);
      this.heldWeaponSprite.tint = showHurtFlash ? 0xffe4b5 : vis.weaponSpriteTint;

      const tipX = wx + Math.cos(wRot) * tipDist;
      const tipY = wy + Math.sin(wRot) * tipDist;

      // Subtle living glint at the Star Staff orb tip (both Town & Dungeon!)
      if (archetype === 'star_staff') {
        const pulse = 0.55 + Math.sin(t * 5.2) * 0.3;
        const tx = snapPx(tipX);
        const ty = snapPx(tipY);
        this.muzzleGfx.rect(tx - 4, ty - 4, 8, 8).fill({ color: vis.weaponAccentColor, alpha: 0.28 * pulse });
        this.muzzleGfx.rect(tx - 2, ty - 2, 4, 4).fill({ color: 0xfff8dc, alpha: 0.8 * pulse });
      }

      // Weapon Enhancement / High-Rarity pixel sparkles (+4 or Epic/Legendary!)
      if (vis.weaponEnhance >= 4 || vis.weaponRarity === 'epic' || vis.weaponRarity === 'legendary') {
        this.sparkleCd -= safeDt;
        if (this.sparkleCd <= 0) {
          this.sparkleCd = vis.weaponEnhance >= 8 || vis.weaponRarity === 'legendary' ? 0.16 : 0.28;
          this.spawnPixelDust(
            tipX + (Math.random() - 0.5) * 10,
            faceSign * 0.2,
            1,
            vis.weaponAccentColor,
            true,
            tipY + (Math.random() - 0.5) * 8
          );
        }
      }

      // Differentiated Combat Muzzle / Cast VFX per Ranged Weapon Archetype!
      if (isDungeon && p.muzzleFlash > 0) {
        const mx = snapPx(tipX);
        const my = snapPx(tipY);
        if (archetype === 'cube_gun') {
          // Snappy cross-star laser flash
          this.muzzleGfx.rect(mx - 6, my - 6, 12, 12).fill({ color: vis.weaponAccentColor, alpha: 0.72 });
          this.muzzleGfx.rect(mx - 11, my - 2, 22, 4).fill({ color: 0xf6dc8d, alpha: 0.92 });
          this.muzzleGfx.rect(mx - 2, my - 11, 4, 22).fill({ color: 0xf6dc8d, alpha: 0.92 });
          this.muzzleGfx.rect(mx - 4, my - 4, 8, 8).fill({ color: 0xffffff, alpha: 0.98 });
        } else if (archetype === 'alch_cannon') {
          // Heavy fiery blast flash + pixel smoke puff!
          this.muzzleGfx.circle(mx, my, 13).fill({ color: 0xf97316, alpha: 0.62 });
          this.muzzleGfx.circle(mx, my, 8).fill({ color: vis.weaponAccentColor, alpha: 0.85 });
          this.muzzleGfx.rect(mx - 5, my - 5, 10, 10).fill({ color: 0xfff8dc, alpha: 0.98 });
          if (Math.random() < 0.6) {
            this.spawnPixelDust(tipX, -Math.cos(wRot) * 1.4, 2, 0xc7bba6, false, tipY);
          }
        } else if (archetype === 'star_staff') {
          // Concentric arcane casting seal ring at the staff crystal!
          this.muzzleGfx.circle(mx, my, 12).stroke({ color: vis.weaponAccentColor, width: 2.2, alpha: 0.92 });
          this.muzzleGfx.circle(mx, my, 6).fill({ color: vis.weaponAccentColor, alpha: 0.65 });
          this.muzzleGfx.rect(mx - 3, my - 3, 6, 6).fill({ color: 0xffffff, alpha: 0.98 });
        }
      }
    }

    this.drawMasteryAura(t, vis.auraTier, vis.auraColor);
    this.stepPixelDust(safeDt, dxWorld, dyWorld);
  }
}

/**
 * Crisp 1:1 HD-Pixel Animator for Town NPCs, Companion Pets, 9 Dungeon Monsters, and 4 Giant Bosses.
 * Preserves exact pixel sharpness (zero rotation blur!), adds subtle pixel-snapped breathing/floating
 * liveliness, telegraph tremor, hit-flash, and Boss orbiting starlight/clockwork indicators.
 */
export class ArticulatedSpriteRig {
  readonly root = new Container();
  readonly sprite: Sprite;
  readonly auraGfx = new Graphics();
  private readonly seedOffset: number;
  private lastX = 0;
  private lastY = 0;
  private hasPos = false;

  constructor(
    private readonly assets: AssetRegistry,
    private readonly spriteKey: string,
    seed = 0,
    anchorYOverride?: number
  ) {
    this.seedOffset = seed;
    const set = assets.get(spriteKey);
    this.sprite = new Sprite(set.frames[0]);
    this.sprite.anchor.set(set.anchorX, anchorYOverride ?? set.anchorY);
    this.sprite.scale.set(set.baseScale);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.sprite);
  }

  syncNpc(x: number, y: number, simTime: number, nearby: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const idx = Math.floor(simTime * (nearby ? 5.5 : 3.2) + this.seedOffset) % set.frames.length;
    this.sprite.texture = set.frames[idx];
    this.root.position.set(snapPx(x), snapPx(y));
    this.root.zIndex = y;
    this.sprite.scale.set(set.baseScale);
    this.sprite.rotation = 0;
    const bobAmp = nearby ? 2.5 : 1.0;
    this.sprite.y = snapPx(-Math.abs(Math.sin(simTime * (nearby ? 4.8 : 2.2) + this.seedOffset)) * bobAmp);
  }

  syncPet(x: number, y: number, facingLeft: boolean, animTime: number, isFlying: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const idx = Math.floor(animTime * (isFlying ? 7.5 : 6.0)) % set.frames.length;
    this.sprite.texture = set.frames[idx];
    const s = set.baseScale;
    this.root.position.set(x, y);
    this.root.zIndex = y;
    this.sprite.rotation = 0;
    this.sprite.scale.set(facingLeft ? -s : s, s);
    this.sprite.y = isFlying
      ? -8 + Math.sin(animTime * 5.0) * 4
      : -Math.abs(Math.sin(animTime * 4.5)) * 2;
  }

  syncEnemy(e: EnemyEntity, simTime: number, renderX = e.x, renderY = e.y): void {
    const set = this.assets.get(e.spriteKey);
    const isFlying = FLYING_ENEMY_KEYS.has(e.spriteKey);
    const isWindup =
      e.aiState === 'telegraph' ||
      e.aiState === 'aiming' ||
      e.aiState === 'laser_windup' ||
      e.aiState === 'clock_windup';
    const isCharging = e.aiState === 'charging';
    const isStaggered = e.staggerTimer > 0;

    const frameIdx = isStaggered
      ? 0
      : Math.floor((simTime + this.seedOffset) * (isFlying ? 6 : 5)) % set.frames.length;
    this.sprite.texture = e.hitFlash > 0 ? set.flashFrames[frameIdx] : set.frames[frameIdx];

    let shakeX = 0;
    let offsetY = 0;
    if (isStaggered) {
      shakeX = Math.floor(simTime * 24) % 2 === 0 ? -2 : 2;
      offsetY = 2;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xd8c8a8;
    } else if (isWindup) {
      shakeX = Math.floor(simTime * 28) % 2 === 0 ? -2 : 2;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xffd0b0;
    } else if (isCharging) {
      this.sprite.tint = 0xffffff;
      offsetY = snapPx(-Math.abs(Math.sin((simTime + this.seedOffset) * 14)) * 3);
    } else {
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : e.elite ? 0xffe4a0 : 0xffffff;
      if (isFlying) {
        offsetY = snapPx(-7 + Math.sin((simTime + this.seedOffset) * 3.8) * 5);
      } else {
        const moving = Math.hypot(e.x - e.prevX, e.y - e.prevY) > 0.25;
        offsetY = moving
          ? -Math.abs(Math.sin((simTime + this.seedOffset) * 9)) * 2.5
          : Math.sin((simTime + this.seedOffset) * 2.6) * 1.0;
      }
    }
    this.lastX = renderX;
    this.lastY = renderY;
    this.hasPos = true;

    this.root.position.set(renderX + shakeX, renderY);
    this.root.zIndex = renderY;

    const s = set.baseScale;
    this.sprite.scale.set(e.facingLeft ? -s : s, s);
    this.sprite.rotation = 0;
    this.sprite.y = offsetY;

    this.auraGfx.clear();
    if (e.isBoss) {
      const t = simTime + this.seedOffset;
      if (isStaggered) {
        for (let k = 0; k < 4; k++) {
          const a = t * 5.2 + (k / 4) * Math.PI * 2;
          const ox = snapPx(Math.cos(a) * 38);
          const oy = snapPx(-e.radius * 1.55 + Math.sin(a) * 10);
          this.auraGfx.rect(ox - 4, oy - 4, 8, 8).fill({ color: 0xf6dc8d, alpha: 0.95 });
          this.auraGfx.rect(ox - 2, oy - 2, 4, 4).fill({ color: 0xffffff, alpha: 1 });
        }
      } else if (e.spriteKey === 'boss_clock') {
        const r = e.radius * 1.48;
        for (let h = 0; h < 12; h++) {
          const a = t * 0.55 + (h / 12) * Math.PI * 2;
          const ox = snapPx(Math.cos(a) * r);
          const oy = snapPx(-e.radius * 0.7 + Math.sin(a) * r);
          this.auraGfx.rect(ox - 2, oy - 2, 4, 4).fill({ color: 0xf6dc8d, alpha: 0.72 });
        }
      } else if (e.spriteKey === 'boss_grimoire') {
        for (let k = 0; k < 5; k++) {
          const a = t * 1.6 + (k / 5) * Math.PI * 2;
          const ox = snapPx(Math.cos(a) * (e.radius * 1.4));
          const oy = snapPx(-e.radius * 0.55 + Math.sin(a) * (e.radius * 0.55));
          this.auraGfx.rect(ox - 3, oy - 3, 6, 6).fill({ color: 0x38d9ff, alpha: 0.8 });
          this.auraGfx.rect(ox - 1, oy - 1, 2, 2).fill({ color: 0xffffff, alpha: 0.95 });
        }
      }
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
