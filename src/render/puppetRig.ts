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

interface PixelDustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

/** Snaps world coordinates cleanly onto the unified 2x integer pixel grid (zero shimmer, zero mixels!). */
function snap2(v: number): number {
  return Math.round(v * 0.5) * 2;
}

/**
 * True Frame-by-Frame 41-Frame 3-Head-Tall JRPG HD-Pixel Protagonist Rig (Route A + Style 2):
 *   - ZERO paper-doll skeletal joint rotation! 100% hand-crafted pixel sprite frames at exact 2x integer scale!
 *   - 4-frame Town Idle (chest breathing, scarf wave, eye blink)
 *   - 8-frame Sea-of-Stars Athletic Run Cycle (bent-elbow pump, lifted boots, flowing crimson cape + pixel dust)
 *   - 4-frame Dungeon Martial Guard (holding glowing astral broadsword)
 *   - 4-frame Anime Dash Blink (with crisp horizontal pixel speed lines!)
 *   - 3x4-frame Melee Combo with Hand-Pixelled Smear Arcs (Overhead Cleave -> Rising Uppercut -> Gilded Lance Finisher!)
 *   - 3-frame Skyward Skill Cast (pulsing pixel starlight rune orb)
 *   - Clean 2x Pixel Ranged Weapon Socket for Gun / Alchemy Cannon / Star Staff!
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
    this.rangedWeaponSprite.anchor.set(0.22, 0.52);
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
        size: Math.random() < 0.5 ? 4 : 6, // Strict 2x pixel blocks (4px or 6px)!
        life: 0.28 + Math.random() * 0.14,
        maxLife: 0.42,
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
      const sx = snap2(d.x - sz * 0.5);
      const sy = snap2(d.y - sz * 0.5);
      // Crisp 2x pixel shadow + warm parchment-dust square!
      this.dustGfx.rect(sx, sy + 2, sz, sz).fill({ color: 0x261a26, alpha: frac * 0.36 });
      this.dustGfx.rect(sx, sy, sz, sz).fill({ color: 0xf4e6ca, alpha: frac * 0.78 });
    }
  }

  sync(sim: GameSimulation, dt: number): void {
    const p = sim.player;
    const t = sim.simTime;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    const dxWorld = this.posInited ? p.x - this.lastPlayerX : 0;
    const dyWorld = this.posInited ? p.y - this.lastPlayerY : 0;
    this.lastPlayerX = p.x;
    this.lastPlayerY = p.y;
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

    // Exact 2x integer pixel world snap (zero sub-pixel shimmer!)
    this.root.position.set(snap2(p.x), snap2(p.y + 14));
    this.root.zIndex = p.y;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.52 : 1;

    const faceSign = p.facingLeft ? -1 : 1;

    // Sudden-stop skid dust puff!
    if (this.prevSpeed > 150 && speed < 35 && !isDashing) {
      this.spawnPixelDust(faceSign * 6, faceSign, 4);
    }
    this.prevSpeed += (speed - this.prevSpeed) * Math.min(1, safeDt * 14);

    // ==================== SELECT TRUE PIXEL-ART ANIMATION CLIP & FRAME ====================
    let clipKey = 'hero_idle';
    let frameIdx = 0;

    if (showHurtFlash && !isAttacking && !isSkillCast && !isDashing) {
      clipKey = 'hero_hurt';
      frameIdx = p.hurtFlash > 0.08 ? 0 : 1;
    } else if (isDashing) {
      clipKey = isDungeon && isMelee ? 'hero_dash' : 'hero_dash_u';
      const dashProg = 1 - Math.min(1, p.dashTime / 0.18);
      frameIdx = Math.min(3, Math.floor(dashProg * 4));
      if (Math.random() < safeDt * 24) {
        this.spawnPixelDust(-faceSign * 8, faceSign, 1);
      }
    } else if (isSkillCast) {
      clipKey = 'hero_cast';
      const castProg = 1 - Math.min(1, p.skillCastTimer / 0.36);
      frameIdx = Math.min(2, Math.floor(castProg * 3));
    } else if (isAttacking && isMelee) {
      // Exact 3-hit hand-pixelled smear combo!
      const strikeStep = (p.comboStep + 2) % 3;
      clipKey = strikeStep === 0 ? 'hero_atk1' : strikeStep === 1 ? 'hero_atk2' : 'hero_atk3';
      const dur = Math.max(0.12, p.attackDuration || 0.26);
      const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
      // Weighted comic timing: crisp anticipation (0..18%) -> BIG PIXEL SMEAR (18..54%) -> impact (54..78%) -> recover!
      frameIdx = prog < 0.18 ? 0 : prog < 0.54 ? 1 : prog < 0.78 ? 2 : 3;
      if (frameIdx === 1 && this.prevRunFrame !== -10 - strikeStep) {
        this.prevRunFrame = -10 - strikeStep;
        this.spawnPixelDust(-faceSign * 6, faceSign, strikeStep === 2 ? 5 : 3);
      }
    } else if (isMoving) {
      clipKey = isDungeon && isMelee ? 'hero_run_sword' : 'hero_run';
      const speedNorm = Math.max(0.72, Math.min(1.5, speed / 250));
      this.runTime += safeDt * 12.2 * speedNorm;
      frameIdx = Math.floor(this.runTime) % 8;
      // Kick up crisp 2x pixel dust right on foot contact frames (0 & 4)!
      if ((frameIdx === 0 || frameIdx === 4) && frameIdx !== this.prevRunFrame) {
        this.prevRunFrame = frameIdx;
        this.spawnPixelDust(-faceSign * 6, p.vx > 0 ? 1 : p.vx < 0 ? -1 : faceSign, 3);
      }
    } else if (isDungeon && isMelee) {
      clipKey = 'hero_guard';
      frameIdx = Math.floor(t * 5.2) % 4;
      this.prevRunFrame = -1;
    } else {
      clipKey = 'hero_idle';
      // Natural JRPG idle rhythm: gentle breathing with occasional blink on frame 3!
      const cyc = Math.floor(t * 3.8) % 12;
      frameIdx = cyc === 11 ? 3 : cyc % 3;
      this.prevRunFrame = -1;
    }

    const set = this.assets.get(clipKey);
    const safeIdx = Math.min(set.frames.length - 1, Math.max(0, frameIdx));
    this.bodySprite.texture = showHurtFlash ? set.flashFrames[safeIdx] : set.frames[safeIdx];
    this.bodySprite.anchor.set(set.anchorX, set.anchorY);
    this.bodySprite.scale.set(faceSign * set.baseScale, set.baseScale);
    this.bodySprite.tint = showHurtFlash ? 0xffe4b5 : 0xffffff;

    // ==================== PIXEL RANGED WEAPON OVERLAY (GUN / CANNON / STAFF) ====================
    this.muzzleGfx.clear();
    const showRangedOverlay = isDungeon && !isMelee && !isSkillCast && !isDashing;
    this.rangedWeaponSprite.visible = showRangedOverlay;
    if (showRangedOverlay) {
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.rangedWeaponSprite.texture = wSet.frames[0];
        this.rangedWeaponSprite.scale.set(wSet.baseScale);
      }
      const wSet = this.assets.get(wKey);
      const recoilPx = Math.round(p.recoil * 1.4);
      const bx = faceSign * 4 - Math.cos(p.aimAngle) * recoilPx;
      const by = -28 - Math.sin(p.aimAngle) * recoilPx + (isMoving ? (frameIdx % 2 === 0 ? 0 : -2) : 0);
      this.rangedWeaponSprite.position.set(snap2(bx), snap2(by));
      // Quantize weapon aim rotation to crisp 15-degree pixel increments so it stays sharp!
      const quantAim = Math.round(p.aimAngle / (Math.PI / 12)) * (Math.PI / 12);
      this.rangedWeaponSprite.rotation = quantAim;
      this.rangedWeaponSprite.scale.set(wSet.baseScale, p.facingLeft ? -wSet.baseScale : wSet.baseScale);
      this.rangedWeaponSprite.tint = showHurtFlash ? 0xffe4b5 : 0xffffff;

      // Crisp 2x pixel muzzle starburst on firing frame!
      if (p.muzzleFlash > 0) {
        const mx = snap2(bx + Math.cos(quantAim) * 42);
        const my = snap2(by + Math.sin(quantAim) * 42);
        this.muzzleGfx.rect(mx - 6, my - 6, 12, 12).fill({ color: 0x66c7e8, alpha: 0.72 });
        this.muzzleGfx.rect(mx - 10, my - 2, 20, 4).fill({ color: 0xf6dc8d, alpha: 0.92 });
        this.muzzleGfx.rect(mx - 2, my - 10, 4, 20).fill({ color: 0xf6dc8d, alpha: 0.92 });
        this.muzzleGfx.rect(mx - 4, my - 4, 8, 8).fill({ color: 0xffffff, alpha: 0.98 });
      }
    }

    this.stepPixelDust(safeDt, dxWorld, dyWorld);
  }
}

/**
 * True 4-Frame Pixel-Grid Animator for NPCs, Pets, Monsters, and Epic Octopath-Tier Chapter Bosses!
 * Strict 2x integer pixel scale, zero blurry continuous rotation, pixel-snapped positions,
 * pixel telegraph tremble, Boss Stagger pixel stars, and Boss arcane clock/rune pixel orbits!
 */
export class ArticulatedSpriteRig {
  readonly root = new Container();
  readonly sprite: Sprite;
  readonly auraGfx = new Graphics();
  private readonly seedOffset: number;

  constructor(
    private readonly assets: AssetRegistry,
    private readonly spriteKey: string,
    seed = 0,
    anchorY = 0.84
  ) {
    this.seedOffset = seed;
    const set = assets.get(spriteKey);
    this.sprite = new Sprite(set.frames[0]);
    this.sprite.anchor.set(0.5, anchorY);
    this.sprite.scale.set(set.baseScale);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.sprite);
  }

  syncNpc(x: number, y: number, simTime: number, nearby: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const fps = nearby ? 6.0 : 3.6;
    const idx = Math.floor(simTime * fps + this.seedOffset) % set.frames.length;
    this.sprite.texture = set.frames[idx];
    this.root.position.set(snap2(x), snap2(y));
    this.root.zIndex = y;
    this.sprite.scale.set(set.baseScale);
    this.sprite.rotation = 0;
    this.sprite.y = nearby ? -snap2(Math.abs(Math.sin(simTime * 5.0)) * 3) : 0;
  }

  syncPet(x: number, y: number, facingLeft: boolean, simTime: number, isFlying: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const idx = Math.floor(simTime * (isFlying ? 7.5 : 6.5)) % set.frames.length;
    this.sprite.texture = set.frames[idx];
    const s = set.baseScale;
    this.root.position.set(snap2(x), snap2(y));
    this.root.zIndex = y;
    this.sprite.rotation = 0;
    this.sprite.scale.set(facingLeft ? -s : s, s);
    this.sprite.y = isFlying ? snap2(-8 + Math.sin(simTime * 5.2) * 4) : 0;
  }

  syncEnemy(e: EnemyEntity, simTime: number): void {
    const set = this.assets.get(e.spriteKey);
    const isFlying = FLYING_ENEMY_KEYS.has(e.spriteKey);
    const isWindup =
      e.aiState === 'telegraph' ||
      e.aiState === 'aiming' ||
      e.aiState === 'laser_windup' ||
      e.aiState === 'clock_windup';
    const isCharging = e.aiState === 'charging';
    const isStaggered = e.staggerTimer > 0;

    const fps = isCharging ? 10 : isWindup ? 9 : isFlying ? 7 : 5.5;
    const frameIdx = isStaggered
      ? 0
      : Math.floor((simTime + this.seedOffset) * fps) % set.frames.length;
    this.sprite.texture = e.hitFlash > 0 ? set.flashFrames[frameIdx] : set.frames[frameIdx];

    // Pixel-snapped vibration on Boss stagger / windup telegraph (zero blurry rotation!)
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
    } else {
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : e.elite ? 0xffe4a0 : 0xffffff;
      if (isFlying) {
        offsetY = snap2(-6 + Math.sin((simTime + this.seedOffset) * 4.2) * 4);
      }
    }

    this.root.position.set(snap2(e.x) + shakeX, snap2(e.y));
    this.root.zIndex = e.y;

    // Exact 2x integer pixel scale (zero mixels!)
    const s = set.baseScale;
    this.sprite.scale.set(e.facingLeft ? -s : s, s);
    this.sprite.rotation = 0;
    this.sprite.y = offsetY;

    // Crisp 2x Pixel-Block Boss Orbiting Stars & Stagger Indicators
    this.auraGfx.clear();
    if (e.isBoss) {
      const t = simTime + this.seedOffset;
      if (isStaggered) {
        for (let k = 0; k < 4; k++) {
          const a = t * 5.2 + (k / 4) * Math.PI * 2;
          const ox = snap2(Math.cos(a) * 34);
          const oy = snap2(-e.radius * 1.45 + Math.sin(a) * 10);
          this.auraGfx.rect(ox - 4, oy - 4, 8, 8).fill({ color: 0xf6dc8d, alpha: 0.95 });
          this.auraGfx.rect(ox - 2, oy - 2, 4, 4).fill({ color: 0xffffff, alpha: 1 });
        }
      } else if (e.spriteKey === 'boss_clock') {
        const r = e.radius * 1.42;
        for (let h = 0; h < 12; h++) {
          const a = t * 0.55 + (h / 12) * Math.PI * 2;
          const ox = snap2(Math.cos(a) * r);
          const oy = snap2(-e.radius * 0.65 + Math.sin(a) * r);
          this.auraGfx.rect(ox - 2, oy - 2, 4, 4).fill({ color: 0xf6dc8d, alpha: 0.72 });
        }
      } else if (e.spriteKey === 'boss_grimoire') {
        for (let k = 0; k < 5; k++) {
          const a = t * 1.6 + (k / 5) * Math.PI * 2;
          const ox = snap2(Math.cos(a) * (e.radius * 1.35));
          const oy = snap2(-e.radius * 0.5 + Math.sin(a) * (e.radius * 0.55));
          this.auraGfx.rect(ox - 3, oy - 3, 6, 6).fill({ color: 0x66c7e8, alpha: 0.78 });
          this.auraGfx.rect(ox - 1, oy - 1, 2, 2).fill({ color: 0xffffff, alpha: 0.95 });
        }
      }
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
