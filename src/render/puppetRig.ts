import { Container, Graphics, Sprite } from 'pixi.js';
import { EnemyEntity } from '../sim/ai/brains';
import { GameSimulation } from '../sim/simulation';
import { AssetRegistry } from './assetRegistry';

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
}

function snapPx(v: number): number {
  return Math.round(v);
}

/**
 * V6 20-Frame 32-Bit HD-Pixel Protagonist Rig (Midnight-Navy Starlight Spellsword):
 *   - 4-frame breathing Idle with natural occasional eye blink
 *   - 8-frame mannequin-guided true left/right alternating Run cycle with depth-shaded far limbs + footstep dust
 *   - 3x2-frame Hand-Crafted Starlight Smear Combo (Overhead Cleave -> Rising Uppercut -> Blazing Golden Lance Thrust)
 *   - Dedicated horizontal blade-trailing Blink Dash + skyward Arcane Skill Cast pose
 *   - Per-frame anchor locking (`frameAnchors[idx]`) so wide smear crescents never shift the hero horizontally!
 */
export class HeroPuppetRig {
  readonly root = new Container();

  private readonly dustGfx = new Graphics();
  private readonly muzzleGfx = new Graphics();
  private readonly bodySprite: Sprite;
  private readonly rangedWeaponSprite: Sprite;

  private readonly dustPuffs: PixelDustPuff[] = [];
  private runTime = 0;
  private prevRunFrame = -1;
  private prevSpeed = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private posInited = false;
  private lastWeaponKey = '';

  constructor(private readonly assets: AssetRegistry) {
    this.root.addChild(this.dustGfx);

    const idleSet = assets.get('hero_idle');
    this.bodySprite = new Sprite(idleSet.frames[0]);
    this.bodySprite.anchor.set(idleSet.anchorX, idleSet.anchorY);
    this.bodySprite.scale.set(idleSet.baseScale);
    this.root.addChild(this.bodySprite);

    const wSet = assets.get('wpn_cube_gun');
    this.rangedWeaponSprite = new Sprite(wSet.frames[0]);
    this.rangedWeaponSprite.anchor.set(wSet.anchorX, wSet.anchorY);
    this.rangedWeaponSprite.scale.set(wSet.baseScale);
    this.rangedWeaponSprite.visible = false;
    this.root.addChild(this.rangedWeaponSprite);
    this.root.addChild(this.muzzleGfx);
  }

  private spawnPixelDust(offsetX: number, dirX: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      this.dustPuffs.push({
        x: offsetX + (Math.random() - 0.5) * 8,
        y: -2 + (Math.random() - 0.5) * 4,
        vx: -dirX * (22 + Math.random() * 28) + (Math.random() - 0.5) * 14,
        vy: -(12 + Math.random() * 18),
        size: Math.random() < 0.5 ? 3 : 4,
        life: 0.26 + Math.random() * 0.14,
        maxLife: 0.4,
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
      this.dustGfx.rect(sx, sy + 2, sz, sz).fill({ color: 0x141024, alpha: frac * 0.38 });
      this.dustGfx.rect(sx, sy, sz, sz).fill({ color: 0xf4e6ca, alpha: frac * 0.78 });
    }
  }

  sync(sim: GameSimulation, dt: number, renderX = sim.player.x, renderY = sim.player.y, animT = sim.simTime): void {
    const p = sim.player;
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
    const isMelee = sim.build.weaponArchetype === 'pen_blade';
    const isAttacking = isDungeon && p.attackSwingTimer > 0;
    const isSkillCast = isDungeon && p.skillCastTimer > 0;
    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;

    this.root.position.set(renderX, renderY + 14);
    this.root.zIndex = renderY;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.52 : 1;

    const faceSign = p.facingLeft ? -1 : 1;

    if (this.prevSpeed > 150 && speed < 35 && !isDashing) {
      this.spawnPixelDust(faceSign * 6, faceSign, 4);
    }
    this.prevSpeed += (speed - this.prevSpeed) * Math.min(1, safeDt * 14);

    // ==================== SELECT V6 PIXEL ANIMATION CLIP & FRAME ====================
    let clipKey = 'hero_idle';
    let frameIdx = 0;

    if (isDashing) {
      clipKey = 'hero_dash';
      frameIdx = 0;
      if (Math.random() < safeDt * 24) {
        this.spawnPixelDust(-faceSign * 8, faceSign, 1);
      }
    } else if (isSkillCast) {
      clipKey = 'hero_cast';
      frameIdx = 0;
    } else if (isAttacking && isMelee) {
      const strikeStep = (p.comboStep + 2) % 3;
      clipKey = strikeStep === 0 ? 'hero_atk1' : strikeStep === 1 ? 'hero_atk2' : 'hero_atk3';
      const dur = Math.max(0.14, p.attackDuration || 0.26);
      const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
      const windupCut = strikeStep === 2 ? 0.30 : 0.25;
      frameIdx = prog < windupCut ? 0 : 1;
      if (frameIdx === 1 && this.prevRunFrame !== -10 - strikeStep) {
        this.prevRunFrame = -10 - strikeStep;
        this.spawnPixelDust(-faceSign * 6, faceSign, strikeStep === 2 ? 6 : 3);
      }
    } else if (isMoving) {
      clipKey = 'hero_run';
      const speedNorm = Math.max(0.75, Math.min(1.45, speed / 245));
      this.runTime += safeDt * 12.0 * speedNorm;
      frameIdx = Math.floor(this.runTime) % 8;
      // Symmetric footstep dust on left/right stride contact frames (0 & 4)
      if ((frameIdx === 0 || frameIdx === 4) && frameIdx !== this.prevRunFrame) {
        this.prevRunFrame = frameIdx;
        this.spawnPixelDust(-faceSign * 6, p.vx > 0 ? 1 : p.vx < 0 ? -1 : faceSign, 3);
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

    // ==================== RANGED WEAPON OVERLAY (GUN / CANNON / STAFF) ====================
    this.muzzleGfx.clear();
    const showRangedOverlay = isDungeon && !isMelee && !isSkillCast && !isDashing;
    this.rangedWeaponSprite.visible = showRangedOverlay;
    if (showRangedOverlay) {
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.rangedWeaponSprite.texture = wSet.frames[0];
        this.rangedWeaponSprite.anchor.set(wSet.anchorX, wSet.anchorY);
        this.rangedWeaponSprite.scale.set(wSet.baseScale);
      }
      const wSet = this.assets.get(wKey);
      const recoilPx = Math.round(p.recoil * 1.4);
      const bx = faceSign * 4 - Math.cos(p.aimAngle) * recoilPx;
      const by = -32 - Math.sin(p.aimAngle) * recoilPx + (isMoving ? (frameIdx % 2 === 0 ? 0 : -2) : 0);
      this.rangedWeaponSprite.position.set(snapPx(bx), snapPx(by));
      const quantAim = Math.round(p.aimAngle / (Math.PI / 12)) * (Math.PI / 12);
      this.rangedWeaponSprite.rotation = quantAim;
      this.rangedWeaponSprite.scale.set(wSet.baseScale, p.facingLeft ? -wSet.baseScale : wSet.baseScale);
      this.rangedWeaponSprite.tint = showHurtFlash ? 0xffe4b5 : 0xffffff;

      if (p.muzzleFlash > 0) {
        const mx = snapPx(bx + Math.cos(quantAim) * 40);
        const my = snapPx(by + Math.sin(quantAim) * 40);
        this.muzzleGfx.rect(mx - 6, my - 6, 12, 12).fill({ color: 0x38d9ff, alpha: 0.72 });
        this.muzzleGfx.rect(mx - 10, my - 2, 20, 4).fill({ color: 0xf6dc8d, alpha: 0.92 });
        this.muzzleGfx.rect(mx - 2, my - 10, 4, 20).fill({ color: 0xf6dc8d, alpha: 0.92 });
        this.muzzleGfx.rect(mx - 4, my - 4, 8, 8).fill({ color: 0xffffff, alpha: 0.98 });
      }
    }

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
