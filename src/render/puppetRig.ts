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

function easeInQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c;
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/** Crisp spring-overshoot easing (Disney anticipation -> snap -> overshoot -> settle!) */
function easeOutBack(t: number, overshoot = 1.55): number {
  const c = Math.max(0, Math.min(1, t));
  const u = c - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * True 60 FPS Hierarchical 11-Bone Skeletal Protagonist Rig (2-Bone Arms + 2-Bone Legs)
 * + 6-Node Verlet MeshRope Cloth Cape!
 *
 * Joint anatomy derived directly from 220px surgical segmentation of our hand-painted protagonist:
 *   - 2-Bone Articulated Arms (Shoulder -> Upper Sleeve -> Elbow Ball Joint -> Gold-Cuff Forearm & Glove)
 *   - 2-Bone Articulated Legs (Hip -> Thigh -> Knee -> Leather Boot) with asymmetric bounce & squash-stretch
 *   - Secondary Follow-Through: delayed head bob, sprint start lean, sudden-stop skid cushion, turnaround squash
 *   - Cascade Breathing Idle (Town relaxed vs. Dungeon martial guard)
 *   - Whip-Crack 3-Hit Melee Choreography (Hips -> Torso -> Shoulder -> Elbow unfold -> Wrist snap + Smear Trail)
 *   - 6-Node Spring-Physics MeshRope Crimson Cape reacting smoothly to inertia, turns, and slashes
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

  private readonly backShoulderPivot = new Container();
  private readonly backElbowPivot = new Container();
  private readonly backThighPivot = new Container();
  private readonly backKneePivot = new Container();
  private readonly frontThighPivot = new Container();
  private readonly frontKneePivot = new Container();
  private readonly torsoPivot = new Container();
  private readonly headPivot = new Container();
  private readonly frontShoulderPivot = new Container();
  private readonly frontElbowPivot = new Container();
  private readonly weaponSocket = new Container();

  private readonly backUpperArmSprite: Sprite;
  private readonly backForearmSprite: Sprite;
  private readonly backThighSprite: Sprite;
  private readonly backBootSprite: Sprite;
  private readonly frontThighSprite: Sprite;
  private readonly frontBootSprite: Sprite;
  private readonly torsoSprite: Sprite;
  private readonly headSprite: Sprite;
  private readonly frontUpperArmSprite: Sprite;
  private readonly frontForearmSprite: Sprite;
  private readonly weaponSprite: Sprite;

  private readonly allBodySprites: Sprite[] = [];
  private readonly dustPuffs: DustPuff[] = [];

  private runPhase = 0;
  private prevSinSign = 1;
  private moveBlend = 0;
  private prevSpeed = 0;
  private skidTimer = 0;
  private prevFaceSign = 1;
  private turnTimer = 0;

  private smoothHipX = 0;
  private smoothHipY = 0;
  private smoothTorsoRot = 0;
  private smoothHeadRot = 0;
  private smoothFrontShoulderRot = 0;
  private smoothFrontElbowRot = -0.26;
  private smoothBackShoulderRot = 0;
  private smoothBackElbowRot = -0.24;
  private smoothWeaponRot = 0.85;
  private smoothWeaponScaleX = 1;
  private smoothFrontThighRot = 0;
  private smoothFrontKneeRot = 0;
  private smoothBackThighRot = 0;
  private smoothBackKneeRot = 0;
  private smoothSquashX = 1;
  private smoothSquashY = 1;

  private lastWeaponKey = '';
  private baseWeaponScale = 1;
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
  private static readonly FRONT_ELBOW_X = -5.65;
  private static readonly FRONT_ELBOW_Y = 20.0;
  private static readonly BACK_ELBOW_X = 4.78;
  private static readonly BACK_ELBOW_Y = 20.0;
  private static readonly PALM_FROM_ELBOW_X = -2.17;
  private static readonly PALM_FROM_ELBOW_Y = 25.2;
  private static readonly FRONT_HIP_X = -11.3;
  private static readonly BACK_HIP_X = 10.4;
  private static readonly LEG_HIP_Y = 5.2;
  private static readonly FRONT_KNEE_X = -6.1;
  private static readonly BACK_KNEE_X = 4.35;
  private static readonly KNEE_Y = 30.4;

  constructor(private readonly assets: AssetRegistry) {
    // 0. Ground-level Footstep & Skid Dust Layer
    this.root.addChild(this.dustGfx);

    // 1. 6-Node Verlet Physics MeshRope Crimson-Gold Cape (layered cleanly behind hero!)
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

    // 2. Full 11-Bone Skeletal Rig Hierarchy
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

    // Back Arm: Shoulder -> Upper Sleeve -> Elbow -> Forearm/Glove
    this.backUpperArmSprite = makeBoneSprite('rig_hero_upperarm_b');
    this.backForearmSprite = makeBoneSprite('rig_hero_forearm_b');
    this.backShoulderPivot.position.set(HeroPuppetRig.BACK_SHOULDER_X, HeroPuppetRig.SHOULDER_Y);
    this.backShoulderPivot.addChild(this.backUpperArmSprite);
    this.backElbowPivot.position.set(HeroPuppetRig.BACK_ELBOW_X, HeroPuppetRig.BACK_ELBOW_Y);
    this.backElbowPivot.addChild(this.backForearmSprite);
    this.backShoulderPivot.addChild(this.backElbowPivot);

    // Back Leg: Hip -> Thigh -> Knee -> Boot
    this.backThighSprite = makeBoneSprite('rig_hero_thigh_b');
    this.backBootSprite = makeBoneSprite('rig_hero_boot_b');
    this.backThighPivot.position.set(HeroPuppetRig.BACK_HIP_X, HeroPuppetRig.LEG_HIP_Y);
    this.backThighPivot.addChild(this.backThighSprite);
    this.backKneePivot.position.set(HeroPuppetRig.BACK_KNEE_X, HeroPuppetRig.KNEE_Y);
    this.backKneePivot.addChild(this.backBootSprite);
    this.backThighPivot.addChild(this.backKneePivot);

    // Front Leg: Hip -> Thigh -> Knee -> Boot
    this.frontThighSprite = makeBoneSprite('rig_hero_thigh_f');
    this.frontBootSprite = makeBoneSprite('rig_hero_boot_f');
    this.frontThighPivot.position.set(HeroPuppetRig.FRONT_HIP_X, HeroPuppetRig.LEG_HIP_Y);
    this.frontThighPivot.addChild(this.frontThighSprite);
    this.frontKneePivot.position.set(HeroPuppetRig.FRONT_KNEE_X, HeroPuppetRig.KNEE_Y);
    this.frontKneePivot.addChild(this.frontBootSprite);
    this.frontThighPivot.addChild(this.frontKneePivot);

    // Torso & Head
    this.torsoSprite = makeBoneSprite('rig_hero_torso');
    this.torsoPivot.addChild(this.torsoSprite);

    this.headSprite = makeBoneSprite('rig_hero_head');
    this.headPivot.position.set(0, HeroPuppetRig.NECK_Y);
    this.headPivot.addChild(this.headSprite);
    this.torsoPivot.addChild(this.headPivot);

    // Back arm follows torso twist behind coat!
    this.torsoPivot.addChildAt(this.backShoulderPivot, 0);

    // Front Arm: Shoulder -> Upper Sleeve -> Elbow -> [Weapon Socket, Forearm/Glove]
    this.frontUpperArmSprite = makeBoneSprite('rig_hero_upperarm_f');
    this.frontForearmSprite = makeBoneSprite('rig_hero_forearm_f');
    this.frontShoulderPivot.position.set(HeroPuppetRig.FRONT_SHOULDER_X, HeroPuppetRig.SHOULDER_Y);
    this.frontShoulderPivot.addChild(this.frontUpperArmSprite);

    this.frontElbowPivot.position.set(HeroPuppetRig.FRONT_ELBOW_X, HeroPuppetRig.FRONT_ELBOW_Y);
    this.weaponSprite = new Sprite(assets.get('wpn_pen_blade').frames[0]);
    this.weaponSprite.anchor.set(0.2, 0.52);
    this.weaponSocket.position.set(HeroPuppetRig.PALM_FROM_ELBOW_X, HeroPuppetRig.PALM_FROM_ELBOW_Y);
    this.weaponSocket.addChild(this.weaponSprite);

    // Weapon hilt sits tucked inside gloved palm cleanly!
    this.frontElbowPivot.addChild(this.weaponSocket);
    this.frontElbowPivot.addChild(this.frontForearmSprite);
    this.frontShoulderPivot.addChild(this.frontElbowPivot);
    this.torsoPivot.addChild(this.frontShoulderPivot);

    this.hipPivot.addChild(this.backThighPivot);
    this.hipPivot.addChild(this.frontThighPivot);
    this.hipPivot.addChild(this.torsoPivot);
    this.rigRoot.addChild(this.swordTrailGfx);
  }

  private spawnFootDust(offsetX: number, dirX: number, count = 4, scale = 1): void {
    for (let i = 0; i < count; i++) {
      this.dustPuffs.push({
        x: offsetX + (Math.random() - 0.5) * 9,
        y: -1 + (Math.random() - 0.5) * 4,
        vx: -dirX * (22 + Math.random() * 32) * scale + (Math.random() - 0.5) * 18,
        vy: -(11 + Math.random() * 18) * scale,
        r: (3.4 + Math.random() * 2.8) * scale,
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
      d.x += d.vx * dt - dxWorld;
      d.y += d.vy * dt - dyWorld;
      d.vx *= Math.pow(0.07, dt);
      const frac = d.life / d.maxLife;
      const rad = d.r * (1.38 - frac * 0.48);
      this.dustGfx.circle(d.x, d.y + 0.8, rad + 1.0).fill({ color: 0x3b2618, alpha: frac * 0.34 });
      this.dustGfx.circle(d.x, d.y, rad).fill({ color: 0xf4e6ca, alpha: frac * 0.72 });
    }
  }

  private stepMeshRopeCape(
    dt: number,
    dxWorld: number,
    dyWorld: number,
    faceSign: number,
    hipOffsetX: number,
    hipOffsetY: number,
    speed: number,
    isDashing: boolean,
    isAttacking: boolean,
    simTime: number,
    skillCast: boolean
  ): void {
    const invScale = 1 / HeroPuppetRig.RIG_SCALE;
    const dxRig = dxWorld * invScale;
    const dyRig = dyWorld * invScale;
    const collarX = faceSign * hipOffsetX - faceSign * 14;
    const collarY = -124 + hipOffsetY;

    if (!this.capeInited || Math.hypot(dxWorld, dyWorld) > 120) {
      this.capeInited = true;
      for (let i = 0; i < this.capePoints.length; i++) {
        this.capePoints[i].set(collarX - faceSign * i * 16, collarY + i * 16);
        this.capeVel[i].x = 0;
        this.capeVel[i].y = 0;
      }
    }

    this.capePoints[0].set(collarX, collarY);

    const speedRatio = Math.min(1, speed / 260);
    const activeMotion = Math.max(speedRatio, isAttacking ? 0.55 : 0, skillCast ? 0.65 : 0);
    const segLen = isDashing ? 28.0 : 21.5 + activeMotion * 4.8;
    const breezeAmp = isDashing ? 13.5 : skillCast ? 15.0 : isAttacking ? 10.5 : 3.0 + speedRatio * 8.5;
    const idleSpring = isDashing || isAttacking ? 0 : Math.min(1, (1 - speedRatio) * 6.8 * dt);

    for (let i = 1; i < this.capePoints.length; i++) {
      const pt = this.capePoints[i];
      const vel = this.capeVel[i];
      const weight = 0.74 + i * 0.08;

      pt.x -= dxRig * weight;
      pt.y -= dyRig * weight;

      const windX =
        -faceSign *
        (88 + speedRatio * 250 + (isAttacking ? 150 : 0) + (isDashing ? 360 : 0) + (skillCast ? 200 : 0));
      const gravityY = (1 - activeMotion * 0.75) * 148 - (isDashing ? 28 : 0);
      const waveY = Math.sin(simTime * (4.8 + activeMotion * 7.2) - i * 0.92) * breezeAmp * 14;

      vel.x = (vel.x + windX * dt) * Math.pow(0.02, dt);
      vel.y = (vel.y + (gravityY + waveY) * dt) * Math.pow(0.02, dt);
      pt.x += vel.x * dt;
      pt.y += vel.y * dt;

      if (idleSpring > 0.001) {
        const restX = collarX - faceSign * i * 16.5;
        const restY = collarY + i * 15.5 + Math.sin(simTime * 3.0 - i * 0.8) * 3.6;
        pt.x += (restX - pt.x) * idleSpring;
        pt.y += (restY - pt.y) * idleSpring;
      }

      const minY = collarY - (isDashing || isAttacking ? 18 : 6);
      if (pt.y < minY) pt.y = minY;
      if (speedRatio < 0.25 && !isAttacking) {
        const forwardExceed = (pt.x - collarX) * faceSign;
        if (forwardExceed > 2) pt.x = collarX + faceSign * 2;
      }
    }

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
    // Crisp turnaround elastic squash whenever flipping left <-> right!
    if (faceSign !== this.prevFaceSign) {
      this.prevFaceSign = faceSign;
      this.turnTimer = 0.11;
    }
    if (this.turnTimer > 0) this.turnTimer = Math.max(0, this.turnTimer - safeDt);

    // Sudden-stop skid deceleration cushion (triggers follow-through lean & dust puff!)
    if (this.prevSpeed > 150 && speed < 35 && !isDashing) {
      this.skidTimer = 0.18;
      this.spawnFootDust(faceSign * 6, faceSign, 5, 1.15);
    }
    if (this.skidTimer > 0) this.skidTimer = Math.max(0, this.skidTimer - safeDt);
    const accelRatio = Math.max(-1, Math.min(1, (speed - this.prevSpeed) / 140));
    this.prevSpeed += (speed - this.prevSpeed) * Math.min(1, safeDt * 14);

    const showHurtFlash = isActiveCombat && p.hurtFlash > 0;
    const showInvulnBlink = isActiveCombat && p.invulnTimer > 0 && !isDashing;
    this.root.alpha = showInvulnBlink && Math.floor(t * 22) % 2 === 0 ? 0.56 : 1;

    const boneTint = showHurtFlash ? 0xffe4b5 : 0xffffff;
    for (const sp of this.allBodySprites) sp.tint = boneTint;
    this.capeRope.tint = showHurtFlash ? 0xffd0b0 : 0xffffff;

    // ==================== 1. FLUID LOCOMOTION, CASCADE BREATHING & SKID ====================
    const targetMoveBlend = isMoving ? 1 : 0;
    this.moveBlend += (targetMoveBlend - this.moveBlend) * Math.min(1, safeDt * 13);

    if (isMoving) {
      const speedNorm = Math.max(0.68, Math.min(1.55, speed / 255));
      this.runPhase += safeDt * (isDashing ? 18.5 : 12.6 * speedNorm);
      const curSign = Math.sin(this.runPhase) >= 0 ? 1 : -1;
      if (curSign !== this.prevSinSign && !isDashing) {
        this.prevSinSign = curSign;
        this.spawnFootDust(curSign * 5, p.vx > 0 ? 1 : p.vx < 0 ? -1 : faceSign, 4, 1.0);
      }
    }

    const sF = Math.sin(this.runPhase);
    const cF = Math.cos(this.runPhase);
    const sB = -sF;
    const cB = -cF;
    // Asymmetric run bounce: crisp foot contact dip + floaty passing apex!
    const aerial = Math.pow(Math.abs(cF), 0.78);
    const runHipY = (4.5 - aerial * 20.5) * this.moveBlend;

    // Living cascade breathing wave (chest -> shoulders +0.35rad -> elbows +0.55rad -> head +0.85rad!)
    const idleFreq = isDungeon ? 4.0 : 2.8;
    const breathChest = Math.sin(t * idleFreq);
    const breathShoulders = Math.sin(t * idleFreq - 0.4);
    const breathElbows = Math.sin(t * idleFreq - 0.65);
    const breathHead = Math.sin(t * idleFreq - 0.92);
    const idleWeight = 1 - this.moveBlend;

    // Skid brake cushion wave (dips softly into knees & leans back slightly on sudden stop!)
    const skidArc = this.skidTimer > 0 ? Math.sin((this.skidTimer / 0.18) * Math.PI) : 0;

    // Base target transforms (blended cleanly between Living Idle & Athletic 2-Bone Run!)
    let targetHipX = (Math.sin(this.runPhase * 2) * 3.5) * this.moveBlend + skidArc * 6;
    let targetHipY =
      runHipY +
      (isDungeon ? 5.5 + breathChest * 2.8 : breathChest * 2.2) * idleWeight +
      skidArc * 9;

    // Subtle stride squash & stretch (contact widens slightly, aerial stretches taller!)
    let targetSquashX = 1 + (0.055 - aerial * 0.1) * this.moveBlend - breathChest * 0.015 * idleWeight + skidArc * 0.06;
    let targetSquashY = 1 + (-0.055 + aerial * 0.1) * this.moveBlend + breathChest * 0.018 * idleWeight - skidArc * 0.06;

    // 2-Bone Legs: athletic full stride with high knee tuck on swing recovery!
    const idleFThigh = isDungeon ? -0.18 : -0.04;
    const idleFKnee = isDungeon ? 0.22 + breathChest * 0.03 : 0.04;
    const idleBThigh = isDungeon ? 0.24 : 0.05;
    const idleBKnee = isDungeon ? 0.2 + breathChest * 0.03 : 0.04;

    let targetFThighRot = lerp(idleFThigh, -sF * 0.72, this.moveBlend) - skidArc * 0.24;
    let targetFKneeRot =
      lerp(idleFKnee, Math.min(1.12, Math.max(0.07, -sF * 0.68 + cF * 0.64 + 0.24) * 0.92), this.moveBlend) +
      skidArc * 0.28;
    let targetBThighRot = lerp(idleBThigh, -sB * 0.72, this.moveBlend) + skidArc * 0.22;
    let targetBKneeRot =
      lerp(idleBKnee, Math.min(1.12, Math.max(0.07, -sB * 0.68 + cB * 0.64 + 0.24) * 0.92), this.moveBlend) +
      skidArc * 0.24;

    // Upper body: athletic lean + double-beat chest rhythm + delayed secondary head bob!
    let targetTorsoRot =
      lerp(isDungeon ? 0.08 + breathChest * 0.02 : breathChest * 0.018, 0.2 + Math.sin(this.runPhase * 2 - 0.35) * 0.055, this.moveBlend) +
      accelRatio * 0.09 -
      skidArc * 0.14;
    let targetHeadRot =
      lerp(breathHead * 0.034, -0.11 + Math.sin(this.runPhase * 2 - 1.1) * 0.068, this.moveBlend) +
      skidArc * 0.09;

    // 2-Bone Athletic Bent-Elbow Running Arms (pumping fists forward-up near chin & driving elbows back!)
    // Negative elbowRot = natural forward elbow flexion!
    const runFrontShoulder = sF * 0.76;
    const runFrontElbow = -1.16 + Math.max(0, -sF) * -0.36; // bends tighter (-1.52) on forward swing, opens (-1.16) driving back!
    const runBackShoulder = sB * 0.76;
    const runBackElbow = -1.16 + Math.max(0, -sB) * -0.36;

    let targetFrontShoulderRot = lerp(0.04 + breathShoulders * 0.04, runFrontShoulder, this.moveBlend);
    let targetFrontElbowRot = lerp(-0.28 + breathElbows * 0.055, runFrontElbow, this.moveBlend);
    let targetBackShoulderRot = lerp(-0.04 - breathShoulders * 0.04, runBackShoulder, this.moveBlend);
    let targetBackElbowRot = lerp(-0.26 + breathElbows * 0.055, runBackElbow, this.moveBlend);
    let targetWeaponRot = 0.85;
    let targetWeaponScaleX = 1.0;

    if (isDashing) {
      // High-speed sleek anime dash dive!
      targetHipX = 10;
      targetHipY = -10;
      targetSquashX = 1.15;
      targetSquashY = 0.87;
      targetTorsoRot = 0.4;
      targetHeadRot = -0.22;
      targetFThighRot = 0.62;
      targetFKneeRot = 0.92;
      targetBThighRot = 0.92;
      targetBKneeRot = 1.02;
      targetFrontShoulderRot = 0.86;
      targetFrontElbowRot = -0.78;
      targetBackShoulderRot = 1.12;
      targetBackElbowRot = -0.42;
    } else if (showHurtFlash) {
      // Crisp hit-recoil flinch
      targetHipX = -10;
      targetHipY = 6;
      targetSquashX = 0.92;
      targetSquashY = 1.08;
      targetTorsoRot = -0.28;
      targetHeadRot = -0.22;
      targetFrontShoulderRot = -0.58;
      targetFrontElbowRot = -1.15;
      targetBackShoulderRot = 0.62;
      targetBackElbowRot = -0.9;
    }

    // ==================== 2. WHIP-CRACK COMBAT CHOREOGRAPHY ====================
    const aimLocal = Math.atan2(Math.sin(p.aimAngle), Math.cos(p.aimAngle) * faceSign);
    const isMelee = sim.build.weaponArchetype === 'pen_blade';
    const isAttacking = isDungeon && p.attackSwingTimer > 0;
    const isSkillCast = isDungeon && p.skillCastTimer > 0;
    let trailKind: 'none' | 'hit1' | 'hit2' | 'hit3' | 'cleave' | 'channel' = 'none';
    let trailProg = 0;

    if (isDungeon) {
      this.weaponSocket.visible = true;
      const wKey = sim.build.weaponSpriteKey;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        const wSet = this.assets.get(wKey);
        this.weaponSprite.texture = wSet.frames[0];
        this.baseWeaponScale = wSet.baseScale / HeroPuppetRig.RIG_SCALE;
        this.weaponSprite.scale.set(this.baseWeaponScale);
      }

      if (isSkillCast) {
        const castProg = 1 - Math.min(1, p.skillCastTimer / 0.36);
        trailProg = castProg;
        if (sim.profile.activeSkillId === 'starfall_cleave' && p.skillCastTimer <= 0.34) {
          // Massive Overhead Sky-Splitter Slam!
          trailKind = 'cleave';
          if (castProg < 0.28) {
            const k = easeInQuad(castProg / 0.28);
            targetHipX = lerp(0, -10, k);
            targetHipY = lerp(4, -14, k);
            targetSquashX = lerp(1, 0.9, k);
            targetSquashY = lerp(1, 1.12, k);
            targetTorsoRot = lerp(0, -0.4, k);
            targetHeadRot = lerp(0, 0.16, k);
            targetFrontShoulderRot = lerp(-0.8, -2.42, k) + aimLocal * 0.25;
            targetFrontElbowRot = lerp(-0.8, -1.05, k);
            targetBackShoulderRot = lerp(0.2, -1.25, k);
            targetBackElbowRot = -0.95;
            targetWeaponRot = 0.6;
          } else {
            const k = easeOutBack(Math.min(1, (castProg - 0.28) / 0.42), 1.4);
            targetHipX = lerp(-10, 24, k);
            targetHipY = lerp(-14, 12, k);
            targetSquashX = lerp(0.9, 1.14, k);
            targetSquashY = lerp(1.12, 0.88, k);
            targetTorsoRot = lerp(-0.4, 0.44, k);
            targetHeadRot = lerp(0.16, -0.22, k);
            targetFrontShoulderRot = lerp(-2.42, -0.32, k) + aimLocal * 0.45;
            targetFrontElbowRot = lerp(-1.05, -0.02, k);
            targetBackShoulderRot = lerp(-1.25, 1.1, k);
            targetBackElbowRot = -0.5;
            targetWeaponRot = lerp(0.6, 1.66, k);
            targetWeaponScaleX = 1.24;
          }
          targetFThighRot = -0.56;
          targetFKneeRot = 0.22;
          targetBThighRot = 0.58;
          targetBKneeRot = 0.44;
        } else {
          // Dramatic Arcane Channeling Pose (Sword raised high skyward, back hand thrust casting!)
          trailKind = 'channel';
          const k = easeOutBack(Math.min(1, castProg * 2.2), 1.2);
          targetHipY = lerp(6, -5, k);
          targetSquashX = 0.94;
          targetSquashY = 1.07;
          targetTorsoRot = lerp(0.05, -0.24, k);
          targetHeadRot = lerp(0, -0.16, k);
          targetFrontShoulderRot = lerp(-0.6, -2.55, k) + aimLocal * 0.18;
          targetFrontElbowRot = lerp(-0.9, -0.22, k);
          targetBackShoulderRot = lerp(0.2, -1.48, k) + aimLocal * 0.25;
          targetBackElbowRot = lerp(-0.95, -0.16, k);
          targetWeaponRot = 1.48;
          targetWeaponScaleX = 1.1;
        }
      } else if (isAttacking && isMelee) {
        // FULL WHIP-CRACK 3-HIT MELEE CHOREOGRAPHY!
        const dur = Math.max(0.12, p.attackDuration || 0.26);
        const prog = 1 - Math.max(0, Math.min(1, p.attackSwingTimer / dur));
        const strikeStep = (p.comboStep + 2) % 3;
        trailProg = prog;

        if (strikeStep === 0) {
          // HIT 1: Forehand Diagonal Overhead Cleave (Crouch Coil -> Explosive Whip Unfold -> Spring Rebound!)
          trailKind = 'hit1';
          if (prog < 0.24) {
            const k = easeInQuad(prog / 0.24);
            targetHipX = lerp(0, -8, k);
            targetHipY = lerp(5, 12, k);
            targetSquashX = lerp(1, 1.08, k);
            targetSquashY = lerp(1, 0.92, k);
            targetTorsoRot = lerp(0.08, -0.38, k);
            targetHeadRot = lerp(0, 0.14, k);
            targetFrontShoulderRot = lerp(-0.45, -2.28, k) + aimLocal * 0.28;
            targetFrontElbowRot = lerp(-0.88, -1.12, k); // tight overhead elbow cock!
            targetBackShoulderRot = lerp(0.32, -0.68, k);
            targetBackElbowRot = lerp(-0.95, -1.25, k);
            targetWeaponRot = lerp(0.95, 0.55, k); // blade lags back during windup!
          } else if (prog < 0.52) {
            const k = easeOutBack((prog - 0.24) / 0.28, 1.45);
            targetHipX = lerp(-8, 20, k);
            targetHipY = lerp(12, 5, k);
            targetSquashX = lerp(1.08, 1.12, Math.sin(((prog - 0.24) / 0.28) * Math.PI));
            targetSquashY = lerp(0.92, 0.9, Math.sin(((prog - 0.24) / 0.28) * Math.PI));
            targetTorsoRot = lerp(-0.38, 0.42, k);
            targetHeadRot = lerp(0.14, -0.2, k);
            targetFrontShoulderRot = lerp(-2.28, -0.44, k) + aimLocal * 0.65;
            targetFrontElbowRot = lerp(-1.12, -0.04, k); // ELBOW SNAPS STRAIGHT!
            targetBackShoulderRot = lerp(-0.68, 1.04, k);
            targetBackElbowRot = lerp(-1.25, -0.58, k);
            targetWeaponRot = lerp(0.55, 1.66, k); // WRIST WHIPS BLADE AHEAD!
            targetWeaponScaleX = 1.18;
          } else {
            const k = easeInOutQuad((prog - 0.52) / 0.48);
            targetHipX = lerp(20, 0, k);
            targetHipY = lerp(5, 5, k);
            targetTorsoRot = lerp(0.42, 0.1, k);
            targetHeadRot = lerp(-0.2, 0, k);
            targetFrontShoulderRot = lerp(-0.44, -0.45, k) + aimLocal * 0.35;
            targetFrontElbowRot = lerp(-0.04, -0.88, k);
            targetBackShoulderRot = lerp(1.04, 0.32, k);
            targetBackElbowRot = lerp(-0.58, -0.95, k);
            targetWeaponRot = lerp(1.66, 0.95, k);
          }
          if (!isMoving) {
            const lunge = prog < 0.24 ? 0.35 : prog < 0.65 ? 1.0 : 0.5;
            targetFThighRot = -0.48 * lunge;
            targetFKneeRot = 0.22 * lunge;
            targetBThighRot = 0.52 * lunge;
            targetBKneeRot = 0.36 * lunge;
          }
        } else if (strikeStep === 1) {
          // HIT 2: Low-to-High Rising Backhand Uppercut Slash (Deep Crouch -> Spring Hop Skyward -> Soft Land!)
          trailKind = 'hit2';
          if (prog < 0.2) {
            const k = easeInQuad(prog / 0.2);
            targetHipX = lerp(6, -6, k);
            targetHipY = lerp(6, 15, k);
            targetSquashX = 1.09;
            targetSquashY = 0.91;
            targetTorsoRot = lerp(0.24, 0.38, k);
            targetHeadRot = -0.14;
            targetFrontShoulderRot = lerp(-0.3, 0.24, k) + aimLocal * 0.3;
            targetFrontElbowRot = lerp(-0.5, -0.68, k);
            targetBackShoulderRot = 0.88;
            targetBackElbowRot = -0.72;
            targetWeaponRot = 1.58;
          } else if (prog < 0.5) {
            const k = easeOutBack((prog - 0.2) / 0.3, 1.5);
            targetHipX = lerp(-6, 16, k);
            targetHipY = lerp(15, -14, k); // springs UPWARD off ground!
            targetSquashX = 0.92;
            targetSquashY = 1.1;
            targetTorsoRot = lerp(0.38, -0.32, k);
            targetHeadRot = lerp(-0.14, 0.16, k);
            targetFrontShoulderRot = lerp(0.24, -2.48, k) + aimLocal * 0.5;
            targetFrontElbowRot = lerp(-0.68, -0.06, k); // snaps open skyward!
            targetBackShoulderRot = lerp(0.88, -0.82, k);
            targetBackElbowRot = lerp(-0.72, -1.12, k);
            targetWeaponRot = lerp(1.58, 1.16, k);
            targetWeaponScaleX = 1.16;
          } else {
            const k = easeInOutQuad((prog - 0.5) / 0.5);
            // Soft landing cushion bounce!
            const landDip = Math.sin(k * Math.PI) * 8;
            targetHipX = lerp(16, 0, k);
            targetHipY = lerp(-14, 5, k) + landDip;
            targetTorsoRot = lerp(-0.32, 0.08, k);
            targetHeadRot = lerp(0.16, 0, k);
            targetFrontShoulderRot = lerp(-2.48, -0.45, k) + aimLocal * 0.32;
            targetFrontElbowRot = lerp(-0.06, -0.88, k);
            targetBackShoulderRot = lerp(-0.82, 0.32, k);
            targetBackElbowRot = lerp(-1.12, -0.95, k);
            targetWeaponRot = lerp(1.16, 0.95, k);
          }
          if (!isMoving) {
            targetFThighRot = prog < 0.5 ? -0.42 : -0.24;
            targetFKneeRot = prog < 0.2 ? 0.45 : prog < 0.5 ? 0.14 : 0.28;
            targetBThighRot = prog < 0.5 ? 0.46 : 0.28;
            targetBKneeRot = prog < 0.2 ? 0.42 : 0.3;
          }
        } else {
          // HIT 3: Heavy Gilded Iaido Lunge Thrust Finisher (Deep Waist Coil -> Rocket Lunge Punch -> Recoil!)
          trailKind = 'hit3';
          if (prog < 0.28) {
            const k = easeInQuad(prog / 0.28);
            targetHipX = lerp(0, -14, k);
            targetHipY = lerp(5, 16, k);
            targetSquashX = lerp(1, 1.1, k);
            targetSquashY = lerp(1, 0.89, k);
            targetTorsoRot = lerp(0.08, -0.34, k);
            targetHeadRot = lerp(0, 0.14, k);
            targetFrontShoulderRot = lerp(-0.4, 0.98, k); // arm pulled far back!
            targetFrontElbowRot = lerp(-0.88, -1.52, k); // razor-tight Iaido elbow coil!
            targetBackShoulderRot = lerp(0.3, -0.95, k); // back hand points forward!
            targetBackElbowRot = lerp(-0.95, -0.52, k);
            targetWeaponRot = 1.48;
          } else if (prog < 0.58) {
            const k = easeOutBack((prog - 0.28) / 0.3, 1.25);
            const microVib = prog < 0.44 ? Math.sin(prog * 140) * 2.2 : 0;
            targetHipX = lerp(-14, 30, k) + microVib;
            targetHipY = lerp(16, 6, k);
            targetSquashX = 1.15;
            targetSquashY = 0.88;
            targetTorsoRot = lerp(-0.34, 0.46, k);
            targetHeadRot = lerp(0.14, -0.22, k);
            targetFrontShoulderRot = lerp(0.98, aimLocal - Math.PI / 2, k);
            targetFrontElbowRot = lerp(-1.52, 0.0, k); // FULL STRAIGHT-ARM LANCE EXTENSION!
            targetBackShoulderRot = lerp(-0.95, 1.18, k);
            targetBackElbowRot = lerp(-0.52, -0.32, k);
            targetWeaponRot = Math.PI / 2;
            targetWeaponScaleX = 1.24;
          } else {
            const k = easeInOutQuad((prog - 0.58) / 0.42);
            targetHipX = lerp(30, 0, k);
            targetHipY = lerp(6, 5, k);
            targetTorsoRot = lerp(0.46, 0.08, k);
            targetHeadRot = lerp(-0.22, 0, k);
            targetFrontShoulderRot = lerp(aimLocal - Math.PI / 2, -0.45, k);
            targetFrontElbowRot = lerp(0.0, -0.88, k);
            targetBackShoulderRot = lerp(1.18, 0.32, k);
            targetBackElbowRot = lerp(-0.32, -0.95, k);
            targetWeaponRot = lerp(Math.PI / 2, 0.95, k);
          }
          if (!isMoving) {
            const lunge = prog < 0.28 ? 0.5 : prog < 0.65 ? 1.0 : 0.45;
            targetFThighRot = -0.68 * lunge;
            targetFKneeRot = 0.2 * lunge;
            targetBThighRot = 0.68 * lunge;
            targetBKneeRot = 0.32 * lunge;
          }
        }
      } else if (!isMelee) {
        // RANGED WEAPONS: Organic 2-bone elbow aim + snappy shoulder/elbow recoil kick!
        const recoilKick = p.recoil * 0.055;
        targetFrontShoulderRot = aimLocal - Math.PI / 2 + 0.16 - recoilKick;
        targetFrontElbowRot = -0.16 - recoilKick * 1.4;
        targetWeaponRot = Math.PI / 2 + 0.04;
        targetTorsoRot += -recoilKick * 0.48;
        targetHeadRot += aimLocal * 0.16;
        if (!isMoving) {
          targetBackShoulderRot = -0.38 - recoilKick * 0.45;
          targetBackElbowRot = -0.95;
        }
      } else {
        // DUNGEON MELEE MARTIAL READY GUARD (bent-elbow diagonal guard while moving or idling!)
        const swingGuard = Math.sin(t * 4.0) * 0.06;
        targetFrontShoulderRot = lerp(-0.45 + swingGuard, -0.35 + sF * 0.26, this.moveBlend) + aimLocal * 0.28;
        targetFrontElbowRot = lerp(-0.88 + swingGuard * 0.6, -1.04, this.moveBlend);
        targetWeaponRot = 0.95;
        targetHeadRot += aimLocal * 0.15;
        if (!isMoving) {
          targetBackShoulderRot = 0.32 - swingGuard * 0.5;
          targetBackElbowRot = -0.95;
        }
      }
    } else {
      // TOWN PLAZA: Weapon cleanly holstered; BOTH 2-bone sleeved arms hang & pump athletically!
      this.weaponSocket.visible = false;
    }

    // ==================== 3. SNAP-RESPONSIVE INTERPOLATION & APPLY ====================
    // Zero sluggish damping on attack/skill whips; silky fluid interpolation on locomotion & idle!
    const combatSnap = isAttacking || isSkillCast;
    const upperBlend = Math.min(1, safeDt * (combatSnap ? 95 : 19));
    const hipBlend = Math.min(1, safeDt * (combatSnap ? 52 : 18));
    const legBlend = Math.min(1, safeDt * (combatSnap ? 28 : 22));

    this.smoothHipX += (targetHipX - this.smoothHipX) * hipBlend;
    this.smoothHipY += (targetHipY - this.smoothHipY) * hipBlend;
    this.smoothTorsoRot += (targetTorsoRot - this.smoothTorsoRot) * upperBlend;
    this.smoothHeadRot += (targetHeadRot - this.smoothHeadRot) * Math.min(1, safeDt * 22);
    this.smoothFrontShoulderRot += (targetFrontShoulderRot - this.smoothFrontShoulderRot) * upperBlend;
    this.smoothFrontElbowRot += (targetFrontElbowRot - this.smoothFrontElbowRot) * upperBlend;
    this.smoothBackShoulderRot += (targetBackShoulderRot - this.smoothBackShoulderRot) * Math.min(1, safeDt * (combatSnap ? 65 : 19));
    this.smoothBackElbowRot += (targetBackElbowRot - this.smoothBackElbowRot) * Math.min(1, safeDt * (combatSnap ? 65 : 19));
    this.smoothWeaponRot += (targetWeaponRot - this.smoothWeaponRot) * upperBlend;
    this.smoothWeaponScaleX += (targetWeaponScaleX - this.smoothWeaponScaleX) * Math.min(1, safeDt * 35);

    this.smoothFrontThighRot += (targetFThighRot - this.smoothFrontThighRot) * legBlend;
    this.smoothFrontKneeRot += (targetFKneeRot - this.smoothFrontKneeRot) * legBlend;
    this.smoothBackThighRot += (targetBThighRot - this.smoothBackThighRot) * legBlend;
    this.smoothBackKneeRot += (targetBKneeRot - this.smoothBackKneeRot) * legBlend;
    this.smoothSquashX += (targetSquashX - this.smoothSquashX) * Math.min(1, safeDt * 20);
    this.smoothSquashY += (targetSquashY - this.smoothSquashY) * Math.min(1, safeDt * 20);

    // Apply elastic turnaround horizontal squash (0.78 -> 1.04 -> 1.0)
    const turnScaleX =
      this.turnTimer > 0 ? 1 - Math.sin((this.turnTimer / 0.11) * Math.PI) * 0.22 : 1.0;

    this.rigRoot.scale.set(
      faceSign * HeroPuppetRig.RIG_SCALE * this.smoothSquashX * turnScaleX,
      HeroPuppetRig.RIG_SCALE * this.smoothSquashY
    );

    this.hipPivot.position.set(this.smoothHipX, HeroPuppetRig.BASE_HIP_Y + this.smoothHipY);
    this.torsoPivot.rotation = this.smoothTorsoRot;
    this.headPivot.rotation = this.smoothHeadRot;
    this.frontShoulderPivot.rotation = this.smoothFrontShoulderRot;
    this.frontElbowPivot.rotation = this.smoothFrontElbowRot;
    this.backShoulderPivot.rotation = this.smoothBackShoulderRot;
    this.backElbowPivot.rotation = this.smoothBackElbowRot;
    this.weaponSprite.rotation = this.smoothWeaponRot;
    this.weaponSprite.scale.set(this.baseWeaponScale * this.smoothWeaponScaleX, this.baseWeaponScale);

    this.frontThighPivot.rotation = this.smoothFrontThighRot;
    this.frontKneePivot.rotation = this.smoothFrontKneeRot;
    this.backThighPivot.rotation = this.smoothBackThighRot;
    this.backKneePivot.rotation = this.smoothBackKneeRot;

    // ==================== 3b. MULTI-LAYERED SWORD SMEAR TRAIL & CHANNEL GLOW ====================
    this.swordTrailGfx.clear();
    if (trailKind === 'hit1' || trailKind === 'hit2' || trailKind === 'hit3' || trailKind === 'cleave') {
      const startP = trailKind === 'hit3' ? 0.25 : 0.18;
      const endP = trailKind === 'hit3' ? 0.72 : 0.74;
      if (trailProg > startP && trailProg < endP) {
        const intensity = Math.sin(((trailProg - startP) / (endP - startP)) * Math.PI);
        const cx = this.smoothHipX + HeroPuppetRig.FRONT_SHOULDER_X + 20;
        const cy = HeroPuppetRig.BASE_HIP_Y + this.smoothHipY + HeroPuppetRig.SHOULDER_Y;
        const isGold = trailKind === 'hit3' || trailKind === 'cleave';
        const radOuter = isGold ? 168 : 138;
        const radInner = isGold ? 96 : 82;
        const trailCol = isGold ? 0xf6dc8d : 0x7ce8ff;
        const aStart = trailKind === 'hit2' ? aimLocal + 1.25 : aimLocal - 1.72;
        const aEnd = trailKind === 'hit2' ? aimLocal - 1.55 : aimLocal + 1.15;
        const steps = 12;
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
        this.swordTrailGfx.poly(poly).fill({ color: trailCol, alpha: 0.46 * intensity });
        this.swordTrailGfx.poly(poly).stroke({ color: 0xffffff, width: 3.5, alpha: 0.78 * intensity });

        // Hit 3 Finisher piercing lance starburst flash!
        if (trailKind === 'hit3') {
          const tx = cx + Math.cos(aimLocal) * 145;
          const ty = cy + Math.sin(aimLocal) * 145;
          this.swordTrailGfx
            .moveTo(cx + Math.cos(aimLocal) * 35, cy + Math.sin(aimLocal) * 35)
            .lineTo(tx, ty)
            .stroke({ color: 0xfff6d0, width: 7 * intensity, alpha: 0.85 * intensity });
        }
      }
    } else if (trailKind === 'channel') {
      const gx = this.smoothHipX + HeroPuppetRig.FRONT_SHOULDER_X + 22;
      const gy = HeroPuppetRig.BASE_HIP_Y + this.smoothHipY + HeroPuppetRig.SHOULDER_Y - 62;
      const pulse = 1 + Math.sin(t * 28) * 0.2;
      this.swordTrailGfx.circle(gx, gy, 38 * pulse).fill({ color: 0xf6dc8d, alpha: 0.28 });
      this.swordTrailGfx.circle(gx, gy, 18 * pulse).fill({ color: 0xffffff, alpha: 0.7 });
    }

    // ==================== 4. UPDATE VERLET CAPE & FOOTSTEP DUST ====================
    this.stepMeshRopeCape(
      safeDt,
      dxWorld,
      dyWorld,
      faceSign,
      this.smoothHipX,
      this.smoothHipY,
      speed,
      isDashing,
      isAttacking,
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
