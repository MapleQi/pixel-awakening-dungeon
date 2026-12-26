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

/**
 * 60 FPS Cohesive Hand-Painted Protagonist Rig:
 * Combines 3 full-body hand-painted chibi poses (Idle, Energetic Run Stride, Fierce Battle Stance)
 * with smooth 60 FPS stride bounce, velocity lean, subtle chest breathing, dash stretch,
 * and a dedicated 360-degree weapon pivot anchored cleanly at his extended front hand!
 */
export class HeroPuppetRig {
  readonly root = new Container();
  private readonly bodySprite: Sprite;
  private readonly weaponPivot = new Container();
  private readonly weaponSprite: Sprite;

  private runPhase = 0;
  private smoothLean = 0;
  private weaponFlipY = 1;
  private lastWeaponKey = '';

  constructor(private readonly assets: AssetRegistry) {
    this.bodySprite = new Sprite(assets.get('hero_idle').frames[0]);
    this.bodySprite.anchor.set(0.5, 0.88);
    this.root.addChild(this.bodySprite);

    this.weaponSprite = new Sprite(assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.22, 0.52);
    this.weaponPivot.addChild(this.weaponSprite);
    this.root.addChild(this.weaponPivot);
  }

  sync(sim: GameSimulation, dt: number): void {
    const p = sim.player;
    const t = sim.simTime;
    const speed = Math.hypot(p.vx, p.vy);
    const isMoving = speed > 14 || p.dashTime > 0;
    const isDashing = p.dashTime > 0;
    const isDungeon = sim.sceneMode === 'dungeon';
    const isActiveCombat = isDungeon && sim.state === 'dungeon_playing';
    const isCombatPose = isDungeon && (p.attackSwingTimer > 0 || p.skillCastTimer > 0 || p.attackCd > 0.05);

    this.root.position.set(p.x, p.y + 14);
    this.root.zIndex = p.y;

    const faceSign = p.facingLeft ? -1 : 1;
    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.58 : 1;

    if (isMoving) {
      this.runPhase += dt * (isDashing ? 18 : 10.5);
    } else {
      this.runPhase = 0;
    }

    // Select crisp full-body hand-painted pose
    let poseKey: 'hero_idle' | 'hero_run' | 'hero_combat' = 'hero_idle';
    if (isDashing || isCombatPose) {
      poseKey = 'hero_combat';
    } else if (isMoving) {
      // Crisp passing/stride alternation driven smoothly by runPhase
      poseKey = Math.sin(this.runPhase) >= -0.15 ? 'hero_run' : 'hero_idle';
    }

    const poseSet = this.assets.get(poseKey);
    this.bodySprite.texture = showHurtFlash ? poseSet.flashFrames[0] : poseSet.frames[0];
    this.bodySprite.tint = 0xffffff;

    // Subtle 60 FPS breathing / run stride bounce / dash stretch (no rubbery distortion!)
    const baseS = poseSet.baseScale;
    let sx = baseS;
    let sy = baseS;
    let offsetY = 0;

    if (isDashing) {
      sx = baseS * 1.12;
      sy = baseS * 0.9;
      offsetY = -3;
    } else if (isMoving) {
      const hop = Math.abs(Math.sin(this.runPhase));
      offsetY = -hop * 4.5;
      sx = baseS * (1 - hop * 0.028);
      sy = baseS * (1 + hop * 0.032);
    } else {
      const breath = Math.sin(t * 3.0) * 0.015;
      sx = baseS * (1 - breath * 0.45);
      sy = baseS * (1 + breath);
    }

    const targetLean = isDashing
      ? 0.16 * faceSign
      : showHurtFlash
        ? -0.14 * faceSign
        : isMoving
          ? 0.06 * faceSign
          : 0;
    this.smoothLean += (targetLean - this.smoothLean) * Math.min(1, dt * 16);

    this.bodySprite.scale.set(faceSign * sx, sy);
    this.bodySprite.rotation = this.smoothLean;
    this.bodySprite.y = offsetY;

    // Held Weapon (Visible in Dungeon combat, cleanly holstered in Academy Town Plaza!)
    if (isDungeon) {
      this.weaponPivot.visible = true;
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.weaponSprite.texture = wSet.frames[0];
      }

      const cosAim = Math.cos(p.aimAngle);
      if (cosAim < -0.16) this.weaponFlipY = -1;
      else if (cosAim > 0.16) this.weaponFlipY = 1;

      const isBlade = sim.build.weaponArchetype === 'pen_blade';
      const swingProg = p.attackSwingTimer > 0 ? 1 - Math.min(1, p.attackSwingTimer / 0.22) : 0;
      const swingOffset =
        p.attackSwingTimer > 0
          ? isBlade
            ? p.attackSwingDir * (-0.92 + swingProg * 1.84)
            : -0.16 * (1 - swingProg) * this.weaponFlipY
          : p.skillCastTimer > 0
            ? -0.7 * this.weaponFlipY
            : Math.sin(t * 4.0) * 0.035;

      const recoilDist = isBlade ? 0 : p.recoil * 1.3;
      const reach = 15 - recoilDist;
      this.weaponPivot.position.set(
        Math.cos(p.aimAngle) * reach + faceSign * 4,
        -24 + offsetY * 0.7 + Math.sin(p.aimAngle) * (reach * 0.68)
      );
      this.weaponPivot.rotation = p.aimAngle + swingOffset;

      const wSet = this.assets.get(wKey);
      this.weaponSprite.scale.set(wSet.baseScale, wSet.baseScale * this.weaponFlipY);
    } else {
      this.weaponPivot.visible = false;
    }
  }
}

/**
 * 60 FPS Articulated Rig for NPCs, Pets, Monsters, and Sculpted Chapter Bosses.
 * Drives subtle breathing, stride sway, hovering sine motion, telegraph windup swells,
 * Boss Stagger wobble, and Boss orbiting arcane clock/rune rings!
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
    anchorY = 0.76
  ) {
    this.seedOffset = seed;
    const set = assets.get(spriteKey);
    this.sprite = new Sprite(set.frames[0]);
    this.sprite.anchor.set(0.5, anchorY);
    this.root.addChild(this.auraGfx);
    this.root.addChild(this.sprite);
  }

  syncNpc(x: number, y: number, simTime: number, nearby: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const breath = Math.sin(simTime * 2.5 + this.seedOffset) * 0.014;
    const sway = Math.sin(simTime * 1.7 + this.seedOffset) * 0.014;
    const s = set.baseScale * (nearby ? 1.05 : 1.0);
    this.root.position.set(x, y);
    this.root.zIndex = y;
    this.sprite.scale.set(s * (1 - breath * 0.4), s * (1 + breath));
    this.sprite.rotation = sway;
    this.sprite.y = nearby ? -Math.abs(Math.sin(simTime * 5.0)) * 2.6 : 0;
  }

  syncPet(x: number, y: number, facingLeft: boolean, simTime: number, isFlying: boolean): void {
    const set = this.assets.get(this.spriteKey);
    const s = set.baseScale;
    this.root.position.set(x, y);
    this.root.zIndex = y;
    if (isFlying) {
      this.sprite.y = -10 + Math.sin(simTime * 5.5) * 5.5;
      this.sprite.rotation = Math.cos(simTime * 5.5) * 0.08 * (facingLeft ? -1 : 1);
      this.sprite.scale.set(facingLeft ? -s : s, s);
    } else {
      const hop = Math.abs(Math.sin(simTime * 7.2));
      this.sprite.y = -hop * 5.0;
      this.sprite.rotation = Math.sin(simTime * 7.2) * 0.06;
      this.sprite.scale.set((facingLeft ? -s : s) * (1 - hop * 0.03), s * (1 + hop * 0.04));
    }
  }

  syncEnemy(e: EnemyEntity, simTime: number): void {
    const set = this.assets.get(e.spriteKey);
    this.sprite.texture = e.hitFlash > 0 ? set.flashFrames[0] : set.frames[0];
    this.root.position.set(e.x, e.y);
    this.root.zIndex = e.y;

    const isFlying = FLYING_ENEMY_KEYS.has(e.spriteKey);
    const isWindup =
      e.aiState === 'telegraph' ||
      e.aiState === 'aiming' ||
      e.aiState === 'laser_windup' ||
      e.aiState === 'clock_windup';
    const isCharging = e.aiState === 'charging';
    const isStaggered = e.staggerTimer > 0;

    const baseS = e.scale * set.scaleNorm;
    const sq = e.squash;
    const t = simTime + this.seedOffset;

    let sx = baseS * (1 + sq * 0.42);
    let sy = baseS * (1 - sq * 0.32);
    let rot = 0;
    let offsetY = 0;

    if (isStaggered) {
      rot = Math.sin(t * 22) * 0.12;
      offsetY = 4;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xd8c8a8;
    } else if (isWindup) {
      const pulse = 1 + Math.sin(t * 28) * 0.07;
      sx *= 1.1 * pulse;
      sy *= 0.91 * pulse;
      rot = (e.facingLeft ? 1 : -1) * 0.13;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xffd0b0;
    } else if (isCharging) {
      sx *= 1.16;
      sy *= 0.87;
      rot = (e.facingLeft ? -1 : 1) * 0.16;
      this.sprite.tint = 0xffffff;
    } else {
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : e.elite ? 0xffe4a0 : 0xffffff;
      if (isFlying) {
        offsetY = -8 + Math.sin(t * 4.4) * 6.0;
        rot = Math.cos(t * 3.1) * 0.055;
        const breathe = Math.sin(t * 3.5) * 0.025;
        sx *= 1 - breathe * 0.4;
        sy *= 1 + breathe;
      } else {
        const stride = Math.sin(t * 7.8);
        offsetY = -Math.abs(stride) * 4.0;
        rot = stride * 0.07;
        sx *= 1 - Math.abs(stride) * 0.03;
        sy *= 1 + Math.abs(stride) * 0.035;
      }
    }

    this.sprite.scale.set(e.facingLeft ? -sx : sx, sy);
    this.sprite.rotation = rot;
    this.sprite.y = offsetY;

    // 60 FPS Boss Orbiting Arcane Rings & Stagger Stars
    this.auraGfx.clear();
    if (e.isBoss) {
      if (isStaggered) {
        for (let k = 0; k < 4; k++) {
          const a = t * 5.2 + (k / 4) * Math.PI * 2;
          const ox = Math.cos(a) * 34;
          const oy = -e.radius * 1.45 + Math.sin(a) * 10;
          this.auraGfx.circle(ox, oy, 4.5).fill({ color: 0xf6dc8d, alpha: 0.95 });
          this.auraGfx.circle(ox, oy, 7.5).stroke({ color: 0xffffff, width: 1.5, alpha: 0.55 });
        }
      } else if (e.spriteKey === 'boss_clock') {
        const r = e.radius * 1.42;
        this.auraGfx.circle(0, -e.radius * 0.65, r).stroke({ color: 0xf6dc8d, width: 2.2, alpha: 0.45 });
        for (let h = 0; h < 12; h++) {
          const a = t * 0.55 + (h / 12) * Math.PI * 2;
          this.auraGfx
            .moveTo(Math.cos(a) * (r - 6), -e.radius * 0.65 + Math.sin(a) * (r - 6))
            .lineTo(Math.cos(a) * (r + 5), -e.radius * 0.65 + Math.sin(a) * (r + 5))
            .stroke({ color: 0xf6dc8d, width: 2, alpha: 0.6 });
        }
      } else if (e.spriteKey === 'boss_grimoire') {
        for (let k = 0; k < 5; k++) {
          const a = t * 1.6 + (k / 5) * Math.PI * 2;
          const ox = Math.cos(a) * (e.radius * 1.35);
          const oy = -e.radius * 0.5 + Math.sin(a) * (e.radius * 0.55);
          this.auraGfx.circle(ox, oy, 3.6).fill({ color: 0x66c7e8, alpha: 0.72 });
        }
      }
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
