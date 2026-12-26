import { Container, Graphics, MeshRope, Point, RopeGeometry, Sprite } from 'pixi.js';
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

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

function easeOutCubic(t: number): number {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * True 60 FPS Hierarchical 2-Bone Skeletal Protagonist Rig + 6-Node Verlet MeshRope Cloth Cape!
 *
 * Joint anatomy is derived directly from our 220px surgical segmentation of the hand-painted
 * Academy Trainee artwork (zero missing arms, zero seams, zero PPT switching!):
 *   - 2-Bone Articulated Legs (Hip -> Thigh -> Knee -> Leather Boot) with real elliptical running stride
 *   - Always-present Front & Back Sleeved Arms with rounded ball-joint shoulders
 *   - 6-Node Spring-Physics MeshRope Crimson Cape reacting smoothly to movement velocity, turns, and slashes
 *   - Footstep Dust Puffs triggered on every boot strike
 *   - Full 3-Hit Melee Combo Choreography (Forehand Down-Slash -> Backhand Up-Sweep -> Heavy Lunge Finisher)
 *   - 360-Degree Collinear Aiming + Recoil Kick for Ranged Weapons (Cube Gun / Alch Cannon / Star Staff)
 */
export class HeroPuppetRig {
  readonly root = new Container();

  private readonly dustGfx = new Graphics();
  private readonly swordTrailGfx = new Graphics();
  private readonly capeRope: MeshRope;
  private readonly capePoints: Point[];
  private readonly capeVel: Array<{ x: number; y: number }>;

  private readonly rigRoot = new Container();
  private readonly hipPivot = new Container();

  private readonly backArmPivot = new Container();
  private readonly backThighPivot = new Container();
  private readonly backKneePivot = new Container();
  private readonly frontThighPivot = new Container();
  private readonly frontKneePivot = new Container();
  private readonly torsoPivot = new Container();
  private readonly headPivot = new Container();
  private readonly frontArmPivot = new Container();
  private readonly weaponSocket = new Container();

  private readonly backArmSprite: Sprite;
  private readonly backThighSprite: Sprite;
  private readonly backBootSprite: Sprite;
  private readonly frontThighSprite: Sprite;
  private readonly frontBootSprite: Sprite;
  private readonly torsoSprite: Sprite;
  private readonly headSprite: Sprite;
  private readonly frontArmSprite: Sprite;
  private readonly weaponSprite: Sprite;

  private readonly allBodySprites: Sprite[] = [];
  private readonly dustPuffs: DustPuff[] = [];

  private runPhase = 0;
  private prevSinSign = 1;
  private moveBlend = 0;
  private smoothTorsoRot = 0;
  private smoothHeadRot = 0;
  private smoothFrontArmRot = 0;
  private smoothBackArmRot = 0;
  private lastWeaponKey = '';
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private capeInited = false;

  // Exact scale mapping 220px Retina rig textures -> ~79px crisp world height matching Town NPCs!
  private static readonly RIG_SCALE = 0.36;
  // Exact anatomical bone offsets in 220px rig pixel space (s = 220 / 506 = 0.4347826)
  private static readonly BASE_HIP_Y = -73.9;
  private static readonly NECK_Y = -70.4;
  private static readonly SHOULDER_Y = -42.6;
  private static readonly FRONT_SHOULDER_X = -22.6;
  private static readonly BACK_SHOULDER_X = 22.6;
  private static readonly FRONT_HIP_X = -11.3;
  private static readonly BACK_HIP_X = 10.4;
  private static readonly LEG_HIP_Y = 5.2;
  private static readonly FRONT_KNEE_X = -6.1;
  private static readonly BACK_KNEE_X = 4.35;
  private static readonly KNEE_Y = 30.4;
  private static readonly PALM_X = -7.8;
  private static readonly PALM_Y = 42.0;

  constructor(private readonly assets: AssetRegistry) {
    // 0. Ground-level Footstep Dust Layer (local to root, counter-shifted by world delta)
    this.root.addChild(this.dustGfx);

    // 1. 6-Node Verlet Physics MeshRope Crimson-Gold Cape (layered cleanly behind hero!)
    // Use textureScale: 0 so PixiJS v8 maps UV strictly [0..1] across the atlas sub-texture without repeat bleed,
    // and scale capeRope by RIG_SCALE so 160x72 Retina cloth dimensions match the 220px rig 1:1!
    this.capePoints = Array.from({ length: 6 }, (_, i) => new Point(-14 - i * 20, -124 + i * 16));
    this.capeVel = Array.from({ length: 6 }, () => ({ x: 0, y: 0 }));
    const capeSet = assets.get('rig_hero_cape');
    this.capeRope = new MeshRope({
      texture: capeSet.frames[0],
      points: this.capePoints,
      textureScale: 0,
    });
    this.capeRope.scale.set(HeroPuppetRig.RIG_SCALE);
    this.capeRope.autoUpdate = false;
    this.root.addChild(this.capeRope);

    // 2. Skeletal Rig Hierarchy
    this.root.addChild(this.rigRoot);
    this.rigRoot.scale.set(HeroPuppetRig.RIG_SCALE);
    this.hipPivot.position.set(0, HeroPuppetRig.BASE_HIP_Y);
    this.rigRoot.addChild(this.hipPivot);

    const makeBoneSprite = (key: string): Sprite => {
      const set = assets.get(key);
      const sp = new Sprite(set.frames[0]);
      sp.anchor.set(set.anchorX, set.anchorY);
      this.allBodySprites.push(sp);
      return sp;
    };

    // Layer order (back -> front):
    //   Back Arm -> Back Leg (Thigh+Boot) -> Front Leg (Thigh+Boot) -> Torso -> Head -> Front Arm (+ Weapon)
    this.backArmSprite = makeBoneSprite('rig_hero_arm_back');
    this.backArmPivot.position.set(HeroPuppetRig.BACK_SHOULDER_X, HeroPuppetRig.SHOULDER_Y);
    this.backArmPivot.addChild(this.backArmSprite);

    this.backThighSprite = makeBoneSprite('rig_hero_thigh_b');
    this.backBootSprite = makeBoneSprite('rig_hero_boot_b');
    this.backThighPivot.position.set(HeroPuppetRig.BACK_HIP_X, HeroPuppetRig.LEG_HIP_Y);
    this.backThighPivot.addChild(this.backThighSprite);
    this.backKneePivot.position.set(HeroPuppetRig.BACK_KNEE_X, HeroPuppetRig.KNEE_Y);
    this.backKneePivot.addChild(this.backBootSprite);
    this.backThighPivot.addChild(this.backKneePivot);

    this.frontThighSprite = makeBoneSprite('rig_hero_thigh_f');
    this.frontBootSprite = makeBoneSprite('rig_hero_boot_f');
    this.frontThighPivot.position.set(HeroPuppetRig.FRONT_HIP_X, HeroPuppetRig.LEG_HIP_Y);
    this.frontThighPivot.addChild(this.frontThighSprite);
    this.frontKneePivot.position.set(HeroPuppetRig.FRONT_KNEE_X, HeroPuppetRig.KNEE_Y);
    this.frontKneePivot.addChild(this.frontBootSprite);
    this.frontThighPivot.addChild(this.frontKneePivot);

    this.torsoSprite = makeBoneSprite('rig_hero_torso');
    this.torsoPivot.addChild(this.torsoSprite);

    this.headSprite = makeBoneSprite('rig_hero_head');
    this.headPivot.position.set(0, HeroPuppetRig.NECK_Y);
    this.headPivot.addChild(this.headSprite);
    this.torsoPivot.addChild(this.headPivot);

    // Back arm moves with torso twist!
    this.torsoPivot.addChildAt(this.backArmPivot, 0);

    // Front arm & child Weapon Socket (attached directly to gloved palm!)
    this.frontArmSprite = makeBoneSprite('rig_hero_arm_front');
    this.frontArmPivot.position.set(HeroPuppetRig.FRONT_SHOULDER_X, HeroPuppetRig.SHOULDER_Y);

    this.weaponSprite = new Sprite(assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.2, 0.52);
    this.weaponSocket.position.set(HeroPuppetRig.PALM_X, HeroPuppetRig.PALM_Y);
    this.weaponSocket.addChild(this.weaponSprite);

    // Weapon sits cleanly tucked into the front gloved hand
    this.frontArmPivot.addChild(this.weaponSocket);
    this.frontArmPivot.addChild(this.frontArmSprite);
    this.torsoPivot.addChild(this.frontArmPivot);

    this.hipPivot.addChild(this.backThighPivot);
    this.hipPivot.addChild(this.frontThighPivot);
    this.hipPivot.addChild(this.torsoPivot);
    this.rigRoot.addChild(this.swordTrailGfx);
  }

  private spawnFootDust(offsetX: number, dirX: number): void {
    for (let i = 0; i < 4; i++) {
      this.dustPuffs.push({
        x: offsetX + (Math.random() - 0.5) * 8,
        y: -1 + (Math.random() - 0.5) * 4,
        vx: -dirX * (22 + Math.random() * 28) + (Math.random() - 0.5) * 16,
        vy: -(10 + Math.random() * 18),
        r: 3.4 + Math.random() * 2.8,
        life: 0.32 + Math.random() * 0.14,
        maxLife: 0.46,
      });
    }
  }

  private stepDust(dt: number, dxWorld: number, dyWorld: number): void {
    this.dustGfx.clear();
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.dustPuffs.splice(i, 1);
        continue;
      }
      // Keep dust anchored in world space even as root moves!
      d.x += d.vx * dt - dxWorld;
      d.y += d.vy * dt - dyWorld;
      d.vx *= Math.pow(0.08, dt);
      const frac = d.life / d.maxLife;
      const rad = d.r * (1.35 - frac * 0.45);
      this.dustGfx.circle(d.x, d.y + 0.8, rad + 1.0).fill({ color: 0x3b2618, alpha: frac * 0.34 });
      this.dustGfx.circle(d.x, d.y, rad).fill({ color: 0xf4e6ca, alpha: frac * 0.72 });
    }
  }

  private stepMeshRopeCape(
    dt: number,
    dxWorld: number,
    dyWorld: number,
    faceSign: number,
    strideBobRig: number,
    speed: number,
    isDashing: boolean,
    simTime: number,
    skillCast: boolean
  ): void {
    // All capePoints operate in 220px rig pixel space (scaled cleanly by capeRope.scale = RIG_SCALE)
    const invScale = 1 / HeroPuppetRig.RIG_SCALE;
    const dxRig = dxWorld * invScale;
    const dyRig = dyWorld * invScale;
    const collarX = -faceSign * 14;
    const collarY = -124 + strideBobRig;

    if (!this.capeInited || Math.hypot(dxWorld, dyWorld) > 120) {
      this.capeInited = true;
      for (let i = 0; i < this.capePoints.length; i++) {
        this.capePoints[i].set(collarX - faceSign * i * 15, collarY + i * 17);
        this.capeVel[i].x = 0;
        this.capeVel[i].y = 0;
      }
    }

    this.capePoints[0].set(collarX, collarY);

    const speedRatio = Math.min(1, speed / 260);
    const segLen = isDashing ? 27.5 : 21.5 + speedRatio * 4.5;
    const breezeAmp = isDashing ? 12.5 : skillCast ? 14.0 : 3.2 + speedRatio * 8.2;
    const idleSpring = isDashing ? 0 : Math.min(1, (1 - speedRatio) * 6.8 * dt);

    // 1. Apply velocity lag (world delta shifts trailing nodes backward!), natural gravity, idle drape & breeze wave
    for (let i = 1; i < this.capePoints.length; i++) {
      const pt = this.capePoints[i];
      const vel = this.capeVel[i];
      const weight = 0.72 + i * 0.08;

      // Trailing inertia from hero movement
      pt.x -= dxRig * weight;
      pt.y -= dyRig * weight;

      // Natural back-of-shoulder wind bias + rich idle drape
      const windX = -faceSign * (85 + speedRatio * 240 + (isDashing ? 350 : 0) + (skillCast ? 190 : 0));
      const gravityY = (1 - speedRatio * 0.76) * 145 - (isDashing ? 28 : 0);
      const waveY = Math.sin(simTime * (4.6 + speedRatio * 6.5) - i * 0.95) * breezeAmp * 14;

      vel.x = (vel.x + windX * dt) * Math.pow(0.02, dt);
      vel.y = (vel.y + (gravityY + waveY) * dt) * Math.pow(0.02, dt);
      pt.x += vel.x * dt;
      pt.y += vel.y * dt;

      // Smooth idle drape relaxation so cape ALWAYS drapes down-behind at rest (never curls above head or forward!)
      if (idleSpring > 0.001) {
        const restX = collarX - faceSign * i * 16.5;
        const restY = collarY + i * 15.5 + Math.sin(simTime * 3.2 - i * 0.8) * 3.5;
        pt.x += (restX - pt.x) * idleSpring;
        pt.y += (restY - pt.y) * idleSpring;
      }

      // Guardrails: never rise awkwardly above ears, and when idle stay behind shoulder line
      const minY = collarY - (isDashing ? 18 : 6);
      if (pt.y < minY) pt.y = minY;
      if (speedRatio < 0.25) {
        const forwardExceed = (pt.x - collarX) * faceSign;
        if (forwardExceed > 2) pt.x = collarX + faceSign * 2;
      }
    }

    // 2. Iterative distance-constraint solver (3 passes -> silk never stretches or kinks!)
    for (let pass = 0; pass < 3; pass++) {
      this.capePoints[0].set(collarX, collarY);
      for (let i = 1; i < this.capePoints.length; i++) {
        const prev = this.capePoints[i - 1];
        const cur = this.capePoints[i];
        let vx = cur.x - prev.x;
        let vy = cur.y - prev.y;
        const d = Math.hypot(vx, vy) || 0.001;
        if (d < 0.1) {
          vx = -faceSign;
          vy = 0.6;
        }
        cur.x = prev.x + (vx / d) * segLen;
        cur.y = prev.y + (vy / d) * segLen;
      }
    }

    // Push updated ribbon vertices immediately before PixiJS collects the frame batch
    (this.capeRope.geometry as RopeGeometry).update();
  }

  sync(sim: GameSimulation, dt: number): void {
    const p = sim.player;
    const t = sim.simTime;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    const dxWorld = this.capeInited ? p.x - this.lastPlayerX : 0;
    const dyWorld = this.capeInited ? p.y - this.lastPlayerY : 0;
    this.lastPlayerX = p.x;
    this.lastPlayerY = p.y;

    const speed = Math.hypot(p.vx, p.vy);
    const isMoving = speed > 14 || p.dashTime > 0;
    const isDashing = p.dashTime > 0;
    const isDungeon = sim.sceneMode === 'dungeon';
    const isActiveCombat = isDungeon && sim.state === 'dungeon_playing';

    this.root.position.set(p.x, p.y + 14);
    this.root.zIndex = p.y;

    const faceSign = p.facingLeft ? -1 : 1;
    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.56 : 1;

    // Hurt flash tint across all skeletal bones
    const boneTint = showHurtFlash ? 0xffe4b5 : 0xffffff;
    for (const sp of this.allBodySprites) sp.tint = boneTint;
    this.capeRope.tint = showHurtFlash ? 0xffd0b0 : 0xffffff;

    // ==================== 1. LOCOMOTION & 2-BONE ELLIPTICAL STRIDE ====================
    const targetMoveBlend = isMoving ? 1 : 0;
    this.moveBlend += (targetMoveBlend - this.moveBlend) * Math.min(1, safeDt * 14);

    if (isMoving) {
      const speedNorm = Math.max(0.65, Math.min(1.55, speed / 260));
      this.runPhase += safeDt * (isDashing ? 18 : 11.8 * speedNorm);
      const curSign = Math.sin(this.runPhase) >= 0 ? 1 : -1;
      if (curSign !== this.prevSinSign && !isDashing) {
        this.prevSinSign = curSign;
        this.spawnFootDust(curSign * 5, p.vx > 0 ? 1 : p.vx < 0 ? -1 : faceSign);
      }
    }

    const sF = Math.sin(this.runPhase);
    const cF = Math.cos(this.runPhase);
    const sB = -sF;
    const cB = -cF;
    const strideBobRig = isDashing ? -12 : -Math.abs(cF) * 12 * this.moveBlend;
    const breath = Math.sin(t * 3.1) * 0.018 * (1 - this.moveBlend * 0.7);

    // Biomechanical 2-bone human running stride:
    //   - Forward reach (s > 0): thigh forward (-36deg), knee straight/extended (+5deg) ready for heel strike
    //   - Stance push-off (s ~ 0, c < 0): leg solidly planted straight under hip
    //   - Back kick & forward swing recovery (s < 0 or c > 0): knee bends crisply backward (+42..55deg)!
    let fThighRot = -sF * 0.64 * this.moveBlend;
    let fKneeRot = Math.min(1.05, Math.max(0.06, -sF * 0.65 + cF * 0.58 + 0.22) * 0.88) * this.moveBlend;
    let bThighRot = -sB * 0.64 * this.moveBlend;
    let bKneeRot = Math.min(1.05, Math.max(0.06, -sB * 0.65 + cB * 0.58 + 0.22) * 0.88) * this.moveBlend;

    if (isDashing) {
      // Sleek forward dive: legs swept dynamically behind!
      fThighRot = 0.65;
      fKneeRot = 0.85;
      bThighRot = 0.88;
      bKneeRot = 0.95;
    }

    // ==================== 2. UPPER BODY & COMBAT CHOREOGRAPHY ====================
    let targetTorsoRot = 0.14 * this.moveBlend;
    let targetHeadRot = -0.07 * this.moveBlend + Math.sin(t * 2.8) * 0.024;
    // Natural walking arm swing (opposite phase to same-side leg — BOTH arms always visible & swinging!)
    let targetFrontArmRot = sF * 0.65 * this.moveBlend + Math.sin(t * 2.8) * 0.035;
    let targetBackArmRot = sB * 0.68 * this.moveBlend - Math.sin(t * 2.8) * 0.035;
    let weaponLocalRot = 0.65;

    if (isDashing) {
      targetTorsoRot = 0.32;
      targetHeadRot = -0.16;
      targetFrontArmRot = 0.85;
      targetBackArmRot = 1.05;
    } else if (showHurtFlash) {
      targetTorsoRot = -0.24;
      targetHeadRot = -0.18;
      targetFrontArmRot = -0.5;
      targetBackArmRot = 0.55;
    }

    // Local aim angle relative to hero facing direction (in [-PI/2, +PI/2] forward hemisphere!)
    const aimLocal = Math.atan2(Math.sin(p.aimAngle), Math.cos(p.aimAngle) * faceSign);
    const isMelee = sim.build.weaponArchetype === 'pen_blade';
    const isAttacking = isDungeon && p.attackSwingTimer > 0;
    const isSkillCast = isDungeon && p.skillCastTimer > 0;

    if (isDungeon) {
      this.weaponSocket.visible = true;
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.weaponSprite.texture = wSet.frames[0];
        // Scale weapon cleanly inside 220px rig coordinate space!
        const sW = wSet.baseScale / HeroPuppetRig.RIG_SCALE;
        this.weaponSprite.scale.set(sW);
      }

      if (isSkillCast) {
        // Dramatic Skill / Ultimate Cast Choreography!
        const castProg = 1 - Math.min(1, p.skillCastTimer / 0.36);
        if (sim.profile.activeSkillId === 'starfall_cleave' && p.skillCastTimer <= 0.34) {
          // Heavy Overhead Cleave Slam
          const whip = easeOutCubic(Math.min(1, castProg * 1.45));
          targetTorsoRot = lerp(-0.26, 0.32, whip);
          targetHeadRot = lerp(0.12, -0.16, whip);
          targetFrontArmRot = lerp(-2.55, -0.28, whip) + aimLocal * 0.35;
          targetBackArmRot = lerp(-1.85, 0.72, whip);
          weaponLocalRot = lerp(0.7, 1.45, whip);
          fThighRot = -0.45;
          bThighRot = 0.48;
          bKneeRot = 0.35;
        } else {
          // Dramatic Arcane Channeling Raise (Singularity Well / Aegis Pulse / Ultimate)
          targetTorsoRot = -0.2;
          targetHeadRot = -0.14;
          targetFrontArmRot = -2.65 + aimLocal * 0.2;
          targetBackArmRot = -1.78 + aimLocal * 0.25;
          weaponLocalRot = 1.38;
        }
      } else if (isAttacking && isMelee) {
        // FULL 3-HIT MELEE COMBO CHOREOGRAPHY!
        const dur = Math.max(0.08, p.attackDuration || 0.2);
        const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
        // Current active strike step is (comboStep + 2) % 3 since weaponSystem already advanced comboStep
        const strikeStep = (p.comboStep + 2) % 3;

        if (strikeStep === 0) {
          // HIT 1: Forehand Overhead Down-Slash (High Overhead Anticipation -> Explosive Whip -> Follow-Through!)
          if (prog < 0.22) {
            const k = easeInOutQuad(prog / 0.22);
            targetTorsoRot = lerp(0.05, -0.26, k);
            targetFrontArmRot = lerp(-1.1, -2.92, k) + aimLocal * 0.35;
            targetBackArmRot = lerp(0.2, -0.68, k);
            weaponLocalRot = 1.05;
          } else if (prog < 0.58) {
            const k = easeOutCubic((prog - 0.22) / 0.36);
            targetTorsoRot = lerp(-0.26, 0.3, k);
            targetHeadRot = lerp(0.1, -0.15, k);
            targetFrontArmRot = lerp(-2.92, -0.2, k) + aimLocal * 0.65;
            targetBackArmRot = lerp(-0.68, 0.82, k);
            weaponLocalRot = lerp(1.05, 1.48, k);
          } else {
            const k = (prog - 0.58) / 0.42;
            targetTorsoRot = lerp(0.3, 0.08, k);
            targetFrontArmRot = lerp(-0.2, -0.95, k) + aimLocal * 0.45;
            targetBackArmRot = lerp(0.82, 0.25, k);
            weaponLocalRot = lerp(1.48, 0.88, k);
          }
          // Wide heroic fighting lunge stance on feet!
          if (!isMoving) {
            fThighRot = -0.38;
            fKneeRot = 0.14;
            bThighRot = 0.42;
            bKneeRot = 0.28;
          }
        } else if (strikeStep === 1) {
          // HIT 2: Backhand Upward Rising Sweep!
          if (prog < 0.2) {
            const k = prog / 0.2;
            targetTorsoRot = lerp(0.2, 0.26, k);
            targetFrontArmRot = lerp(-0.3, -0.05, k) + aimLocal * 0.4;
            targetBackArmRot = 0.65;
            weaponLocalRot = 1.25;
          } else if (prog < 0.58) {
            const k = easeOutCubic((prog - 0.2) / 0.38);
            targetTorsoRot = lerp(0.26, -0.2, k);
            targetHeadRot = lerp(-0.1, 0.12, k);
            targetFrontArmRot = lerp(-0.05, -2.42, k) + aimLocal * 0.55;
            targetBackArmRot = lerp(0.65, -0.58, k);
            weaponLocalRot = lerp(1.25, 1.52, k);
          } else {
            const k = (prog - 0.58) / 0.42;
            targetTorsoRot = lerp(-0.2, 0.05, k);
            targetFrontArmRot = lerp(-2.42, -1.15, k) + aimLocal * 0.4;
            targetBackArmRot = lerp(-0.58, 0.15, k);
            weaponLocalRot = lerp(1.52, 0.85, k);
          }
          if (!isMoving) {
            fThighRot = -0.32;
            fKneeRot = 0.16;
            bThighRot = 0.36;
            bKneeRot = 0.24;
          }
        } else {
          // HIT 3: Heavy Finisher Lunge Thrust / Gilded Cleave!
          if (prog < 0.24) {
            const k = easeInOutQuad(prog / 0.24);
            targetTorsoRot = lerp(0, -0.28, k);
            targetFrontArmRot = lerp(-1.2, 0.72, k);
            targetBackArmRot = -0.85;
            weaponLocalRot = 1.4;
          } else if (prog < 0.62) {
            const k = easeOutCubic((prog - 0.24) / 0.38);
            targetTorsoRot = lerp(-0.28, 0.36, k);
            targetHeadRot = lerp(0.14, -0.18, k);
            targetFrontArmRot = lerp(0.72, aimLocal - Math.PI / 2, k);
            targetBackArmRot = lerp(-0.85, 0.95, k);
            weaponLocalRot = 1.56;
          } else {
            const k = (prog - 0.62) / 0.38;
            targetTorsoRot = lerp(0.36, 0.08, k);
            targetFrontArmRot = lerp(aimLocal - Math.PI / 2, -1.0, k);
            targetBackArmRot = lerp(0.95, 0.2, k);
            weaponLocalRot = lerp(1.56, 0.85, k);
          }
          if (!isMoving) {
            fThighRot = -0.52;
            fKneeRot = 0.12;
            bThighRot = 0.54;
            bKneeRot = 0.38;
          }
        }
      } else if (!isMelee) {
        // RANGED WEAPONS (Cube Gun / Alch Cannon / Star Staff): Exact 360-deg forearm aiming + crisp recoil snap!
        const recoilKick = p.recoil * 0.058;
        targetFrontArmRot = aimLocal - Math.PI / 2 - recoilKick;
        weaponLocalRot = Math.PI / 2;
        targetTorsoRot += -recoilKick * 0.45;
        targetHeadRot += aimLocal * 0.16;
        if (!isMoving) {
          targetBackArmRot = -0.55 - recoilKick * 0.4;
        }
      } else {
        // Dungeon Melee Ready Guard (holding glowing blade confidently at the ready!)
        targetFrontArmRot = -0.92 + aimLocal * 0.35 + Math.sin(t * 3.8) * 0.05;
        weaponLocalRot = 0.88;
        targetHeadRot += aimLocal * 0.14;
      }
    } else {
      // Town Plaza: Weapon cleanly holstered; BOTH sleeved arms hang & swing naturally!
      this.weaponSocket.visible = false;
    }

    // ==================== 3. SMOOTH SPRING INTERPOLATION & APPLY ====================
    // Zero sluggish lag on melee combo & skill keyframes so overhead windups & follow-throughs read crisply!
    const snapRate = isAttacking || isSkillCast ? 85 : 18;
    const blend = Math.min(1, safeDt * snapRate);
    this.smoothTorsoRot += (targetTorsoRot - this.smoothTorsoRot) * blend;
    this.smoothHeadRot += (targetHeadRot - this.smoothHeadRot) * Math.min(1, safeDt * 22);
    this.smoothFrontArmRot += (targetFrontArmRot - this.smoothFrontArmRot) * blend;
    this.smoothBackArmRot += (targetBackArmRot - this.smoothBackArmRot) * Math.min(1, safeDt * (isAttacking || isSkillCast ? 55 : 20));

    // ==================== 3b. LOCAL SWORD SWING TRAIL & SKILL CHANNEL GLOW ====================
    this.swordTrailGfx.clear();
    if (isDungeon && isAttacking && isMelee) {
      const dur = Math.max(0.08, p.attackDuration || 0.24);
      const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
      const strikeStep = (p.comboStep + 2) % 3;
      if (prog > 0.14 && prog < 0.78) {
        const intensity = Math.sin(((prog - 0.14) / 0.64) * Math.PI);
        const cx = HeroPuppetRig.FRONT_SHOULDER_X + 18;
        const cy = HeroPuppetRig.BASE_HIP_Y + HeroPuppetRig.SHOULDER_Y + strideBobRig;
        const radOuter = strikeStep === 2 ? 156 : 132;
        const radInner = strikeStep === 2 ? 96 : 84;
        const trailCol = strikeStep === 2 ? 0xf6dc8d : 0x7ce8ff;
        const aStart = strikeStep === 1 ? aimLocal + 1.15 : aimLocal - 1.55;
        const aEnd = strikeStep === 1 ? aimLocal - 1.35 : aimLocal + 1.05;
        const steps = 10;
        const poly: number[] = [];
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const a = lerp(aStart, aEnd, u);
          poly.push(cx + Math.cos(a) * radOuter, cy + Math.sin(a) * radOuter);
        }
        for (let k = steps; k >= 0; k--) {
          const u = k / steps;
          const a = lerp(aStart, aEnd, u);
          const taper = Math.sin(u * Math.PI);
          const rIn = lerp(radOuter - 4, radInner, taper);
          poly.push(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
        }
        this.swordTrailGfx.poly(poly).fill({ color: trailCol, alpha: 0.42 * intensity });
        this.swordTrailGfx.poly(poly).stroke({ color: 0xffffff, width: 3.2, alpha: 0.68 * intensity });
      }
    } else if (isDungeon && isSkillCast) {
      const gx = HeroPuppetRig.FRONT_SHOULDER_X + 24;
      const gy = HeroPuppetRig.BASE_HIP_Y + HeroPuppetRig.SHOULDER_Y - 58;
      const pulse = 1 + Math.sin(t * 28) * 0.2;
      this.swordTrailGfx.circle(gx, gy, 34 * pulse).fill({ color: 0xf6dc8d, alpha: 0.26 });
      this.swordTrailGfx.circle(gx, gy, 18 * pulse).fill({ color: 0xffffff, alpha: 0.65 });
    }

    const stretchX = isDashing ? 1.12 : 1 - breath * 0.45;
    const stretchY = isDashing ? 0.9 : 1 + breath;
    this.rigRoot.scale.set(
      faceSign * HeroPuppetRig.RIG_SCALE * stretchX,
      HeroPuppetRig.RIG_SCALE * stretchY
    );

    this.hipPivot.y = HeroPuppetRig.BASE_HIP_Y + strideBobRig;
    this.torsoPivot.rotation = this.smoothTorsoRot;
    this.headPivot.rotation = this.smoothHeadRot;
    this.frontArmPivot.rotation = this.smoothFrontArmRot;
    this.backArmPivot.rotation = this.smoothBackArmRot;
    this.weaponSprite.rotation = weaponLocalRot;

    this.frontThighPivot.rotation = fThighRot;
    this.frontKneePivot.rotation = fKneeRot;
    this.backThighPivot.rotation = bThighRot;
    this.backKneePivot.rotation = bKneeRot;

    // ==================== 4. UPDATE VERLET CAPE & FOOTSTEP DUST ====================
    this.stepMeshRopeCape(
      safeDt,
      dxWorld,
      dyWorld,
      faceSign,
      strideBobRig,
      speed,
      isDashing,
      t,
      isSkillCast
    );
    this.stepDust(safeDt, dxWorld, dyWorld);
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
