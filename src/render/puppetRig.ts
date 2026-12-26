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
 * True 60 FPS Hierarchical 2D Puppet Rig for the Protagonist:
 * Assembles the 5 hand-painted modular pieces (Cape, Back Boot, Front Boot, Torso, Gloved Arm + Held Weapon, Head)
 * into a living skeletal Container with spring-physics cape billow, alternating 2-leg run stride,
 * chest breathing, torso attack twist, and 3-phase weapon slash/recoil animation!
 */
export class HeroPuppetRig {
  readonly root = new Container();
  private readonly bodyRig = new Container();
  private readonly capePivot = new Container();
  private readonly backLegPivot = new Container();
  private readonly frontLegPivot = new Container();
  private readonly torsoPivot = new Container();
  private readonly headPivot = new Container();
  private readonly weaponPivot = new Container();

  private readonly capeSprite: Sprite;
  private readonly backBootSprite: Sprite;
  private readonly frontBootSprite: Sprite;
  private readonly torsoSprite: Sprite;
  private readonly headSprite: Sprite;
  private readonly handSprite: Sprite;
  private readonly weaponSprite: Sprite;

  private walkPhase = 0;
  private capeAngle = 0;
  private smoothLean = 0;
  private weaponFlipY = 1;
  private lastWeaponKey = '';

  constructor(private readonly assets: AssetRegistry) {
    this.root.addChild(this.bodyRig);

    // 1. Flowing Crimson Cape (backmost layer behind torso)
    this.capeSprite = new Sprite(assets.get('hero_cape').frames[0]);
    this.capeSprite.anchor.set(0.68, 0.14);
    this.capeSprite.scale.set(0.42);
    this.capePivot.position.set(-4, -22);
    this.capePivot.addChild(this.capeSprite);
    this.bodyRig.addChild(this.capePivot);

    // 2. Back Leg / Boot
    this.backBootSprite = new Sprite(assets.get('hero_boot').frames[0]);
    this.backBootSprite.anchor.set(0.45, 0.12);
    this.backBootSprite.scale.set(0.32);
    this.backBootSprite.tint = 0xd6c7b8;
    this.backLegPivot.position.set(-5, -10);
    this.backLegPivot.addChild(this.backBootSprite);
    this.bodyRig.addChild(this.backLegPivot);

    // 3. Front Leg / Boot
    this.frontBootSprite = new Sprite(assets.get('hero_boot').frames[0]);
    this.frontBootSprite.anchor.set(0.45, 0.12);
    this.frontBootSprite.scale.set(0.33);
    this.frontLegPivot.position.set(5, -9);
    this.frontLegPivot.addChild(this.frontBootSprite);
    this.bodyRig.addChild(this.frontLegPivot);

    // 4. Midnight-Navy Scholar Coat Torso
    this.torsoSprite = new Sprite(assets.get('hero_torso').frames[0]);
    this.torsoSprite.anchor.set(0.5, 0.72);
    this.torsoSprite.scale.set(0.38);
    this.torsoPivot.position.set(0, -10);
    this.torsoPivot.addChild(this.torsoSprite);
    this.bodyRig.addChild(this.torsoPivot);

    // 5. Expressive Chibi Head (attached to torsoPivot so it breathes & leans naturally)
    this.headSprite = new Sprite(assets.get('hero_head').frames[0]);
    this.headSprite.anchor.set(0.5, 0.84);
    this.headSprite.scale.set(0.44);
    this.headPivot.position.set(1, -24);
    this.headPivot.addChild(this.headSprite);
    this.torsoPivot.addChild(this.headPivot);

    // 6. Weapon Arm & Gloved Hand (mounted on root so it aims cleanly 360 deg without inheriting body flip)
    this.weaponSprite = new Sprite(assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.22, 0.52);
    this.weaponPivot.addChild(this.weaponSprite);

    this.handSprite = new Sprite(assets.get('hero_hand').frames[0]);
    this.handSprite.anchor.set(0.28, 0.42);
    this.handSprite.scale.set(0.29);
    this.weaponPivot.addChild(this.handSprite);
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

    this.root.position.set(p.x, p.y + 12);
    this.root.zIndex = p.y;

    const faceSign = p.facingLeft ? -1 : 1;
    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.58 : 1;

    // Flash tint on active combat hit ONLY
    const tint = showHurtFlash ? 0xffe4b5 : 0xffffff;
    this.headSprite.tint = tint;
    this.torsoSprite.tint = tint;
    this.capeSprite.tint = tint;
    this.frontBootSprite.tint = tint;
    this.backBootSprite.tint = showHurtFlash ? 0xffe4b5 : 0xd6c7b8;
    this.handSprite.tint = tint;

    // 1. Walk Cycle Phase & 2-Leg Stride
    if (isMoving) {
      this.walkPhase += dt * (isDashing ? 20 : 12.5);
    } else {
      // Gently relax stride back to neutral standing pose
      this.walkPhase *= Math.pow(0.01, dt);
    }

    const strideSin = isMoving ? Math.sin(this.walkPhase) : 0;
    const strideLift = isMoving ? Math.abs(Math.cos(this.walkPhase)) : 0;

    this.frontLegPivot.rotation = strideSin * 0.56;
    this.frontLegPivot.y = -9 - Math.max(0, strideSin) * 4.5;
    this.backLegPivot.rotation = -strideSin * 0.56;
    this.backLegPivot.y = -10 - Math.max(0, -strideSin) * 4.5;

    // 2. Torso Breathing, Run Bounce, Lean, Dash Stretch & Attack Twist
    const breath = Math.sin(t * 3.4) * 0.025;
    const runBounce = isMoving ? -strideLift * 3.8 : Math.sin(t * 3.4) * 0.9;
    const targetLean = isDashing
      ? 0.28
      : isMoving
        ? 0.11
        : p.skillCastTimer > 0
          ? -0.14
          : showHurtFlash
            ? -0.22
            : 0;
    this.smoothLean += (targetLean - this.smoothLean) * Math.min(1, dt * 16);

    const stretchX = isDashing ? 1.18 : 1 - breath * 0.5;
    const stretchY = isDashing ? 0.86 : 1 + breath;
    this.bodyRig.scale.set(faceSign * stretchX, stretchY);
    this.torsoPivot.y = -10 + runBounce;
    this.torsoPivot.rotation = this.smoothLean + (p.attackSwingTimer > 0 ? p.attackSwingDir * 0.14 : 0);

    // 3. Expressive Head Micro-Tilt & Cast Lift
    this.headPivot.rotation =
      -this.smoothLean * 0.45 +
      Math.sin(t * 3.4 - 0.6) * 0.03 +
      (p.skillCastTimer > 0 ? -0.12 : 0);
    this.headPivot.y = -24 + (isMoving ? strideLift * 0.8 : 0);

    // 4. Spring-Physics Flowing Crimson Cape!
    const targetCape = isDashing
      ? 0.68
      : isMoving
        ? 0.34 + Math.sin(this.walkPhase * 1.1 - 0.8) * 0.14
        : 0.04 + Math.sin(t * 2.6) * 0.06;
    this.capeAngle += (targetCape - this.capeAngle) * Math.min(1, dt * 11);
    this.capePivot.rotation = this.capeAngle;
    this.capePivot.y = -22 + runBounce * 0.8;
    this.capeSprite.scale.set(isDashing ? 0.5 : 0.42 + (isMoving ? 0.04 : 0), 0.42);

    // 5. Held Weapon & Gloved Hand (Full 360-degree aim + 3-phase slash swing + recoil!)
    if (isDungeon) {
      this.weaponPivot.visible = true;
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.weaponSprite.texture = wSet.frames[0];
        this.weaponSprite.scale.set(wSet.baseScale);
      }

      // Hysteresis vertical flip prevents jitter near straight up/down aim
      const cosAim = Math.cos(p.aimAngle);
      if (cosAim < -0.16) this.weaponFlipY = -1;
      else if (cosAim > 0.16) this.weaponFlipY = 1;

      const isBlade = sim.build.weaponArchetype === 'pen_blade';
      const swingProg = p.attackSwingTimer > 0 ? 1 - Math.min(1, p.attackSwingTimer / 0.22) : 0;
      const swingOffset =
        p.attackSwingTimer > 0
          ? isBlade
            ? p.attackSwingDir * (-0.95 + swingProg * 1.9)
            : -0.18 * (1 - swingProg) * this.weaponFlipY
          : p.skillCastTimer > 0
            ? -0.75 * this.weaponFlipY
            : Math.sin(t * 4.2) * 0.04;

      const recoilDist = isBlade ? 0 : p.recoil * 1.4;
      const reach = 13 - recoilDist;
      this.weaponPivot.position.set(
        Math.cos(p.aimAngle) * reach,
        -22 + runBounce * 0.6 + Math.sin(p.aimAngle) * (reach * 0.72)
      );
      this.weaponPivot.rotation = p.aimAngle + swingOffset;

      const wSet = this.assets.get(wKey);
      this.weaponSprite.scale.set(wSet.baseScale, wSet.baseScale * this.weaponFlipY);
      this.handSprite.scale.set(0.28, 0.28 * this.weaponFlipY);
      this.handSprite.position.set(2, 2 * this.weaponFlipY);
    } else {
      // Relaxed Town idle arm (no weapon drawn in Academy Plaza)
      this.weaponPivot.visible = false;
    }
  }
}

/**
 * 60 FPS Articulated Rig for NPCs, Pets, Monsters, and Sculpted Chapter Bosses.
 * Drives smooth breathing, stride sway, hovering sine motion, telegraph windup swells,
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
    const breath = Math.sin(simTime * 2.8 + this.seedOffset) * 0.025;
    const sway = Math.sin(simTime * 1.9 + this.seedOffset) * 0.028;
    const s = set.baseScale * (nearby ? 1.06 : 1.0);
    this.root.position.set(x, y);
    this.root.zIndex = y;
    this.sprite.scale.set(s * (1 - breath * 0.45), s * (1 + breath));
    this.sprite.rotation = sway;
    this.sprite.y = nearby ? -Math.abs(Math.sin(simTime * 5.2)) * 3.2 : 0;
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
      this.sprite.y = -hop * 5.2;
      this.sprite.rotation = Math.sin(simTime * 7.2) * 0.07;
      this.sprite.scale.set((facingLeft ? -s : s) * (1 - hop * 0.04), s * (1 + hop * 0.05));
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

    let sx = baseS * (1 + sq * 0.45);
    let sy = baseS * (1 - sq * 0.35);
    let rot = 0;
    let offsetY = 0;

    if (isStaggered) {
      // Staggered Boss trembles & tilts dizzily!
      rot = Math.sin(t * 22) * 0.12;
      offsetY = 4;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xd8c8a8;
    } else if (isWindup) {
      // Dramatic coiled windup swell before lunge / beam!
      const pulse = 1 + Math.sin(t * 28) * 0.08;
      sx *= 1.12 * pulse;
      sy *= 0.9 * pulse;
      rot = (e.facingLeft ? 1 : -1) * 0.14;
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : 0xffd0b0;
    } else if (isCharging) {
      sx *= 1.18;
      sy *= 0.86;
      rot = (e.facingLeft ? -1 : 1) * 0.18;
      this.sprite.tint = 0xffffff;
    } else {
      this.sprite.tint = e.hitFlash > 0 ? 0xffffff : e.elite ? 0xffe4a0 : 0xffffff;
      if (isFlying) {
        offsetY = -8 + Math.sin(t * 4.4) * 6.5;
        rot = Math.cos(t * 3.1) * 0.06;
        const breathe = Math.sin(t * 3.5) * 0.03;
        sx *= 1 - breathe * 0.4;
        sy *= 1 + breathe;
      } else {
        const stride = Math.sin(t * 7.8);
        offsetY = -Math.abs(stride) * 4.2;
        rot = stride * 0.075;
        sx *= 1 - Math.abs(stride) * 0.035;
        sy *= 1 + Math.abs(stride) * 0.04;
      }
    }

    this.sprite.scale.set(e.facingLeft ? -sx : sx, sy);
    this.sprite.rotation = rot;
    this.sprite.y = offsetY;

    // 60 FPS Boss Orbiting Arcane Rings & Stagger Stars
    this.auraGfx.clear();
    if (e.isBoss) {
      if (isStaggered) {
        // Golden stun stars orbiting above staggered Boss!
        for (let k = 0; k < 4; k++) {
          const a = t * 5.2 + (k / 4) * Math.PI * 2;
          const ox = Math.cos(a) * 34;
          const oy = -e.radius * 1.45 + Math.sin(a) * 10;
          this.auraGfx.circle(ox, oy, 4.5).fill({ color: 0xf6dc8d, alpha: 0.95 });
          this.auraGfx.circle(ox, oy, 7.5).stroke({ color: 0xffffff, width: 1.5, alpha: 0.55 });
        }
      } else if (e.spriteKey === 'boss_clock') {
        // Rotating golden cathedral clock halo behind Final Chrono-Clockwork Fiend!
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
        // Orbiting sapphire-gold arcane sigil shards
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
