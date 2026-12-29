import { part } from './inlay';
import { equippedSwordArt, type SwordArt } from '../../content/weapons/swordArts';
import * as THREE from 'three';
import { WeaponArchetype } from '../../sim/core/types';
import { GameSimulation } from '../../sim/simulation';
import {
  createAcademyDefaultMcSkinCanvas,
  disposeMinecraftSkin,
  McSkinPreferences,
  MinecraftSkinBundle,
  parseMinecraftSkin,
} from './mcSkinLoader';
import {
  buildAllSculptedWeapons,
  buildFittedMcArmorSet,
  buildSnugHeadgear,
  getFittedArmorMaterials,
  SculptedWeaponAssembly,
} from './voxelEquipment';
import { buildMergedSculpt, disposeSubtreeGeometries } from './voxelOpt';
import { createEnchantGlintMaterial, VOXEL_OUTFITS, VoxelOutfitId } from './voxelTextures';

export type VoxelWeaponId = WeaponArchetype;
export type VoxelHeadgearId = 'none' | 'hat_helm' | 'hat_scholar' | 'hat_goggles' | 'hat_crown';
export type VoxelArmorSetId = 'none' | VoxelOutfitId;

export interface VoxelHeroConfig {
  armorId: VoxelArmorSetId;
  weaponId: VoxelWeaponId;
  swordArt?: SwordArt;
  headgearId: VoxelHeadgearId;
  enchantTier: 0 | 1 | 2;
  accentColor: number;
  showSkinOverlay: boolean;
}

const U = 0.0625;

function makeCastMesh(geo: THREE.BufferGeometry, mat: THREE.Material, castShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

/**
 * Resolves the live 3D visual loadout directly from `GameSimulation` equipped items + player's MC skin preferences.
 */
export function resolveHeroVoxelConfig(sim: GameSimulation, skinPrefs: McSkinPreferences): VoxelHeroConfig {
  const eq = sim.profile.equipped;
  const vis = sim.build.visualLoadout;

  let armorId: VoxelArmorSetId = 'none';
  if (!skinPrefs.hideOuterArmor && (eq.body || eq.feet || eq.legs)) {
    armorId = vis.paletteId;
  }

  let headgearId: VoxelHeadgearId = 'none';
  if (!skinPrefs.hideOuterArmor && eq.head) {
    const tid = eq.head.templateId;
    if (tid === 'head_t1') headgearId = 'hat_scholar';
    else if (tid === 'head_t2') headgearId = 'hat_helm';
    else headgearId = 'hat_scholar';
  }

  return {
    armorId,
    weaponId: sim.build.weaponArchetype,
    swordArt: equippedSwordArt(sim.profile),
    headgearId,
    enchantTier: vis.auraTier,
    accentColor: vis.weaponAccentColor,
    showSkinOverlay: skinPrefs.showOverlay,
  };
}

/**
 * Production 2-Segment Bent-Elbow / Bent-Knee Minecraft Dungeons Hero Rig:
 * - Native 64x64 / 64x32 / 128x128 MC Skin UV mapping with Steve/Alex auto-detection
 * - Form-fitting Minecraft-style outer RPG armor & snug headgear
 * - Sculpted merged 3D weapons with local-space (`vLocalPos`) Enchantment Glint
 * - Zero-lunge 3-hit sword combo, dead-level forward gun & cannon stances, 3-segment cloth cape
 */
export class VoxelHeroRig {
  readonly root = new THREE.Group();
  private readonly bodyScale = new THREE.Group();
  private readonly hipPivot = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly headgearSlot = new THREE.Group();

  private readonly capeSeg1Pivot = new THREE.Group();
  private readonly capeSeg2Pivot = new THREE.Group();
  private readonly capeSeg3Pivot = new THREE.Group();
  private readonly capeMeshes: THREE.Mesh[] = [];

  private readonly rightArmPivot = new THREE.Group();
  private readonly rightElbowPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly leftElbowPivot = new THREE.Group();
  private readonly weaponGripPivot = new THREE.Group();
  private readonly heavySword = part('academy.heavy', b => b
    .box(0x4a3025,0,0,0,0.09,0.09,0.44).box(0xc78928,0,0,0.17,0.15,0.57,0.13)
    .box(0x576a76,0,0,0.81,0.12,0.39,1.2).box(0xc5d5db,0,-0.19,0.84,0.11,0.065,1.13)
    .box(0xfcc964,0,0,0.76,0.15,0.061,1.14).box(0xc5d5db,0,0,1.47,0.105,0.28,0.13));
  private readonly windSword = part('academy.wind', b => b
    .box(0x503221,0,0,0,0.08,0.08,0.37).box(0x68bda2,0,0,0.12,0.09,0.42,0.075)
    .box(0xd2f9e2,0,0,0.7,0.06,0.135,1.08).box(0x338571,0,0,0.69,0.08,0.055,1.03)
    .box(0xd2f9e2,0,0,1.27,0.05,0.075,0.13));
  private readonly offGrip = new THREE.Group();
  private readonly daggers = [-1,1].map(side => part('academy.dagger'+side, b => {
    b.box(0x542331,0,0,-0.025,0.084,0.084,0.31).box(0xe7a446,0,0,0.1,0.096,0.35,0.08)
      .box(0xffdd79,0,0,-0.186,0.106,0.106,0.08).box(0xc8f8ff,0,0,0.4,0.065,0.15,0.55)
      .box(0x357c9b,0,0,0.39,0.084,0.061,0.5).box(0xe3fffc,0,0,0.718,0.055,0.079,0.12)
      .box(side===1 ? 0x227693 : 0xa74639,0,0,0.118,0.127,0.142,0.12,0.785);
  }));

  private readonly rightLegPivot = new THREE.Group();
  private readonly rightKneePivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly leftKneePivot = new THREE.Group();

  private readonly headSkinMesh: THREE.Mesh;
  private readonly hatOverlayMesh: THREE.Mesh;
  private readonly torsoSkinMesh: THREE.Mesh;
  private readonly jacketOverlayMesh: THREE.Mesh;

  private readonly rUpperArmMesh: THREE.Mesh;
  private readonly rUpperSleeveMesh: THREE.Mesh;
  private readonly rForearmMesh: THREE.Mesh;
  private readonly rLowerSleeveMesh: THREE.Mesh;

  private readonly lUpperArmMesh: THREE.Mesh;
  private readonly lUpperSleeveMesh: THREE.Mesh;
  private readonly lForearmMesh: THREE.Mesh;
  private readonly lLowerSleeveMesh: THREE.Mesh;

  private readonly rThighMesh: THREE.Mesh;
  private readonly rUpperPantsMesh: THREE.Mesh;
  private readonly rShinMesh: THREE.Mesh;
  private readonly rLowerPantsMesh: THREE.Mesh;

  private readonly lThighMesh: THREE.Mesh;
  private readonly lUpperPantsMesh: THREE.Mesh;
  private readonly lShinMesh: THREE.Mesh;
  private readonly lLowerPantsMesh: THREE.Mesh;

  private readonly torsoArmorMount = new THREE.Group();
  private readonly rightPauldronMount = new THREE.Group();
  private readonly leftPauldronMount = new THREE.Group();
  private readonly rightBracerMount = new THREE.Group();
  private readonly leftBracerMount = new THREE.Group();
  private readonly rightThighArmorMount = new THREE.Group();
  private readonly leftThighArmorMount = new THREE.Group();
  private readonly rightGreaveMount = new THREE.Group();
  private readonly leftGreaveMount = new THREE.Group();

  private chronosRingA: THREE.Object3D | null = null;
  private chronosRingB: THREE.Object3D | null = null;

  private readonly grimoireGroup = new THREE.Group();
  private readonly auraGroup = new THREE.Group();
  private readonly auraRingOuter: THREE.Mesh;
  private readonly auraRingInner: THREE.Mesh;
  private readonly shieldBubble: THREE.Mesh;

  private readonly headgearMeshes: Record<Exclude<VoxelHeadgearId, 'none'>, THREE.Group>;
  private readonly crownGem: THREE.Object3D;
  private readonly hatTassel: THREE.Object3D;
  private readonly weapons: Record<VoxelWeaponId, SculptedWeaponAssembly>;
  private readonly gunMuzzleFlash: THREE.Group;
  private readonly staffChargeOrb: THREE.Group;
  readonly enchantMat: THREE.ShaderMaterial;

  private skinData!: MinecraftSkinBundle;
  private currentArmor: VoxelArmorSetId = 'academy_default';
  private currentWeapon: VoxelWeaponId = 'sword';
  private currentHeadgear: VoxelHeadgearId = 'none';
  private currentShowOverlay = true;

  // Live synced state
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  yaw = 0;
  aimYaw = 0;
  attackTimer = 0;
  attackDuration = 0.25;
  swingDir: 1 | -1 = 1;
  comboStep: 0 | 1 | 2 | 3 = 0;
  recoil = 0;
  muzzleFlash = 0;
  staffChargeProg = 0; // 0 = idle, 0.01..1.0 = raising & condensing orb!
  dashTimer = 0;
  skillTimer = 0;
  frenzyActive = false;
  hitFlash = 0;
  hasShield = false;

  private runPhase = 0;
  private lastStepIndex = 0;
  private moveBlend = 0;
  private capeAngle = 0.14;
  private capeVel = 0;
  private squashX = 1;
  private squashY = 1;

  onFootstep?: (x: number, z: number) => void;

  constructor() {
    this.enchantMat = createEnchantGlintMaterial();
    const initialSkin = parseMinecraftSkin(createAcademyDefaultMcSkinCanvas());
    this.skinData = initialSkin;

    this.root.add(this.auraGroup);
    this.root.add(this.bodyScale);
    this.bodyScale.add(this.hipPivot);
    this.hipPivot.position.set(0, 12 * U, 0);

    const g = initialSkin.geometries;

    // 1. 2-Segment Bent-Knee Legs
    this.rThighMesh = makeCastMesh(g.rLegUpper, initialSkin.baseMat);
    this.rThighMesh.position.set(0, -3 * U, 0);
    this.rUpperPantsMesh = new THREE.Mesh(g.rPantsUpper, initialSkin.overlayMat);
    this.rUpperPantsMesh.position.set(0, -3 * U, 0);
    this.rightKneePivot.position.set(0, -6 * U, 0);
    this.rShinMesh = makeCastMesh(g.rLegLower, initialSkin.baseMat);
    this.rShinMesh.position.set(0, -3 * U, 0);
    this.rLowerPantsMesh = new THREE.Mesh(g.rPantsLower, initialSkin.overlayMat);
    this.rLowerPantsMesh.position.set(0, -3 * U, 0);
    this.rightKneePivot.add(this.rShinMesh, this.rLowerPantsMesh, this.rightGreaveMount);
    this.rightLegPivot.position.set(-2.05 * U, 0, 0);
    this.rightLegPivot.add(this.rThighMesh, this.rUpperPantsMesh, this.rightThighArmorMount, this.rightKneePivot);

    this.lThighMesh = makeCastMesh(g.lLegUpper, initialSkin.baseMat);
    this.lThighMesh.position.set(0, -3 * U, 0);
    this.lUpperPantsMesh = new THREE.Mesh(g.lPantsUpper, initialSkin.overlayMat);
    this.lUpperPantsMesh.position.set(0, -3 * U, 0);
    this.leftKneePivot.position.set(0, -6 * U, 0);
    this.lShinMesh = makeCastMesh(g.lLegLower, initialSkin.baseMat);
    this.lShinMesh.position.set(0, -3 * U, 0);
    this.lLowerPantsMesh = new THREE.Mesh(g.lPantsLower, initialSkin.overlayMat);
    this.lLowerPantsMesh.position.set(0, -3 * U, 0);
    this.leftKneePivot.add(this.lShinMesh, this.lLowerPantsMesh, this.leftGreaveMount);
    this.leftLegPivot.position.set(2.05 * U, 0, 0);
    this.leftLegPivot.add(this.lThighMesh, this.lUpperPantsMesh, this.leftThighArmorMount, this.leftKneePivot);

    this.hipPivot.add(this.rightLegPivot, this.leftLegPivot);

    // 2. Torso
    this.torsoSkinMesh = makeCastMesh(g.torso, initialSkin.baseMat);
    this.torsoSkinMesh.position.set(0, 6 * U, 0);
    this.jacketOverlayMesh = new THREE.Mesh(g.jacket, initialSkin.overlayMat);
    this.jacketOverlayMesh.position.set(0, 6 * U, 0);
    this.torsoPivot.add(this.torsoSkinMesh, this.jacketOverlayMesh, this.torsoArmorMount);
    this.hipPivot.add(this.torsoPivot);

    // 3. 2-Segment Bent-Elbow Arms
    this.rUpperArmMesh = makeCastMesh(g.rArmUpper, initialSkin.baseMat);
    this.rUpperArmMesh.position.set(0, -2.0 * U, 0);
    this.rUpperSleeveMesh = new THREE.Mesh(g.rSleeveUpper, initialSkin.overlayMat);
    this.rUpperSleeveMesh.position.set(0, -2.0 * U, 0);
    this.rightElbowPivot.position.set(0, -4.9 * U, 0);
    this.rForearmMesh = makeCastMesh(g.rArmLower, initialSkin.baseMat);
    this.rForearmMesh.position.set(0, -2.8 * U, 0);
    this.rLowerSleeveMesh = new THREE.Mesh(g.rSleeveLower, initialSkin.overlayMat);
    this.rLowerSleeveMesh.position.set(0, -2.8 * U, 0);
    this.weaponGripPivot.position.set(0, -4.6 * U, 1.45 * U);
    this.rightElbowPivot.add(this.rForearmMesh, this.rLowerSleeveMesh, this.rightBracerMount, this.weaponGripPivot);
    this.rightArmPivot.position.set(-6.05 * U, 10.3 * U, 0);
    this.rightArmPivot.add(this.rUpperArmMesh, this.rUpperSleeveMesh, this.rightPauldronMount, this.rightElbowPivot);

    this.lUpperArmMesh = makeCastMesh(g.lArmUpper, initialSkin.baseMat);
    this.lUpperArmMesh.position.set(0, -2.0 * U, 0);
    this.lUpperSleeveMesh = new THREE.Mesh(g.lSleeveUpper, initialSkin.overlayMat);
    this.lUpperSleeveMesh.position.set(0, -2.0 * U, 0);
    this.leftElbowPivot.position.set(0, -4.9 * U, 0);
    this.lForearmMesh = makeCastMesh(g.lArmLower, initialSkin.baseMat);
    this.lForearmMesh.position.set(0, -2.8 * U, 0);
    this.lLowerSleeveMesh = new THREE.Mesh(g.lSleeveLower, initialSkin.overlayMat);
    this.lLowerSleeveMesh.position.set(0, -2.8 * U, 0);
    this.leftElbowPivot.add(this.lForearmMesh, this.lLowerSleeveMesh, this.leftBracerMount);
    this.leftArmPivot.position.set(6.05 * U, 10.3 * U, 0);
    this.leftArmPivot.add(this.lUpperArmMesh, this.lUpperSleeveMesh, this.leftPauldronMount, this.leftElbowPivot);

    this.torsoPivot.add(this.rightArmPivot, this.leftArmPivot);

    // 4. Head + 2nd Hat Layer + Snug Headgear
    this.headPivot.position.set(0, 12.05 * U, 0);
    this.headSkinMesh = makeCastMesh(g.head, initialSkin.baseMat);
    this.headSkinMesh.position.set(0, 4 * U, 0);
    this.hatOverlayMesh = new THREE.Mesh(g.hat, initialSkin.overlayMat);
    this.hatOverlayMesh.position.set(0, 4 * U, 0);
    this.headPivot.add(this.headSkinMesh, this.hatOverlayMesh);

    this.headgearSlot.position.set(0, 8.2 * U, 0);
    this.headPivot.add(this.headgearSlot);
    this.torsoPivot.add(this.headPivot);

    const builtHats = buildSnugHeadgear();
    this.headgearMeshes = {
      hat_helm: builtHats.hat_helm,
      hat_scholar: builtHats.hat_scholar,
      hat_goggles: builtHats.hat_goggles,
      hat_crown: builtHats.hat_crown,
    };
    this.crownGem = builtHats.crownGem;
    this.hatTassel = builtHats.hatTassel;
    for (const m of Object.values(this.headgearMeshes)) {
      m.visible = false;
      this.headgearSlot.add(m);
    }

    // 5. 3-Segment Rippling Cloth Cape
    const initPal = getFittedArmorMaterials('academy_default');
    const segH = 4.9 * U;
    const segGeo = new THREE.BoxGeometry(9.0 * U, segH, 0.65 * U);

    const seg1 = makeCastMesh(segGeo, initPal.capeOuter, true);
    seg1.position.set(0, -segH * 0.5, -0.32 * U);
    this.capeSeg1Pivot.position.set(0, 11.4 * U, -2.65 * U);
    this.capeSeg1Pivot.add(seg1);

    const seg2 = makeCastMesh(segGeo, initPal.capeOuter, false);
    seg2.position.set(0, -segH * 0.5, 0);
    this.capeSeg2Pivot.position.set(0, -segH, -0.36 * U);
    this.capeSeg2Pivot.add(seg2);
    this.capeSeg1Pivot.add(this.capeSeg2Pivot);

    const seg3 = makeCastMesh(segGeo, initPal.capeOuter, false);
    seg3.position.set(0, -segH * 0.5, 0);
    this.capeSeg3Pivot.position.set(0, -segH, 0);
    this.capeSeg3Pivot.add(seg3);
    this.capeSeg2Pivot.add(this.capeSeg3Pivot);

    this.capeMeshes.push(seg1, seg2, seg3);
    this.torsoPivot.add(this.capeSeg1Pivot);

    // 6. Sculpted Merged 3D Weapons & Floating Grimoire + Gun Muzzle Flash & Staff Charge Orb
    this.offGrip.position.copy(this.weaponGripPivot.position);
    this.leftElbowPivot.add(this.offGrip);
    this.weaponGripPivot.add(this.daggers[0],this.heavySword,this.windSword);
    this.offGrip.add(this.daggers[1]);
    this.weapons = buildAllSculptedWeapons(this.enchantMat);
    this.weapons.sword.root.add(part('sword.ember.inlay', b => {
      for (let i=0;i<6;i++) b.box(i%2 ? 0x931e22 : 0x6d1824,0,i%2 ? 0.027 : -0.027,0.24+i*0.075,0.079,0.042,0.095, i%2 ? 0.47 : -0.47);
    }));
    for (const [id, w] of Object.entries(this.weapons)) {
      w.root.visible = id === this.currentWeapon;
      this.weaponGripPivot.add(w.root);
    }

    // Gun 3D Muzzle Flash Star attached to barrel tip
    this.gunMuzzleFlash = new THREE.Group();
    this.gunMuzzleFlash.position.copy(this.weapons.gun.tipLocal).add(new THREE.Vector3(0, 0, 0.06));
    const mfCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff8d6,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mfOuterMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mfCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mfCoreMat);
    const mfSpikeH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.08), mfOuterMat);
    const mfSpikeV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.08), mfOuterMat);
    const mfCone = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), mfOuterMat);
    mfCone.position.z = 0.1;
    this.gunMuzzleFlash.add(mfCore, mfSpikeH, mfSpikeV, mfCone);
    this.gunMuzzleFlash.visible = false;
    this.weapons.gun.root.add(this.gunMuzzleFlash);

    // Staff 3D Condensing Arcane Orb attached to staff tip
    this.staffChargeOrb = new THREE.Group();
    this.staffChargeOrb.position.copy(this.weapons.staff.tipLocal).add(new THREE.Vector3(0, 0, 0.06));
    const scCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      new THREE.MeshBasicMaterial({
        color: 0xfdf4ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const scHalo = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.staffChargeOrb.add(scCore, scHalo);
    this.staffChargeOrb.visible = false;
    this.weapons.staff.root.add(this.staffChargeOrb);

    const coverMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.78 });
    const pageMat = new THREE.MeshStandardMaterial({
      color: 0xfdf3d7,
      emissive: 0x38d9ff,
      emissiveIntensity: 0.55,
      roughness: 0.65,
    });
    const bookMesh = buildMergedSculpt(
      [
        { geo: new THREE.BoxGeometry(0.24, 0.04, 0.3), mat: pageMat, pos: [-0.12, 0.02, 0], rot: [0, 0, 0.28] },
        { geo: new THREE.BoxGeometry(0.24, 0.04, 0.3), mat: pageMat, pos: [0.12, 0.02, 0], rot: [0, 0, -0.28] },
        { geo: new THREE.BoxGeometry(0.26, 0.03, 0.33), mat: coverMat, pos: [-0.12, -0.01, 0], rot: [0, 0, 0.28] },
        { geo: new THREE.BoxGeometry(0.26, 0.03, 0.33), mat: coverMat, pos: [0.12, -0.01, 0], rot: [0, 0, -0.28] },
      ],
      { castShadow: false, receiveShadow: false }
    );
    this.grimoireGroup.add(bookMesh);
    this.grimoireGroup.visible = false;
    this.torsoPivot.add(this.grimoireGroup);

    // 7. Ground Mastery Aura & Arcane Shield Dome
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0xf7c954,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.auraRingOuter = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.64, 24), ringMatA);
    this.auraRingOuter.rotation.x = -Math.PI * 0.5;
    this.auraRingOuter.position.y = 0.03;
    this.auraRingInner = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.44, 18), ringMatB);
    this.auraRingInner.rotation.x = -Math.PI * 0.5;
    this.auraRingInner.position.y = 0.035;
    this.auraGroup.add(this.auraRingOuter, this.auraRingInner);
    this.auraGroup.visible = false;

    this.shieldBubble = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.82, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.shieldBubble.position.y = 1.02;
    this.shieldBubble.visible = false;
    this.root.add(this.shieldBubble);

    this.applySkinData(initialSkin, false);
    this.rebuildOuterArmor('academy_default');
  }

  getSkinSummary(): { isSlim: boolean; isLegacy64x32: boolean } {
    return { isSlim: this.skinData.isSlim, isLegacy64x32: this.skinData.isLegacy64x32 };
  }

  setMinecraftSkin(source: HTMLImageElement | HTMLCanvasElement): MinecraftSkinBundle {
    const oldSkin = this.skinData;
    const parsed = parseMinecraftSkin(source);
    this.applySkinData(parsed, true);
    if (oldSkin && oldSkin !== parsed) disposeMinecraftSkin(oldSkin);
    return parsed;
  }

  private applySkinData(skin: MinecraftSkinBundle, checkArmorSlim: boolean): void {
    const prevSlim = this.skinData?.isSlim;
    this.skinData = skin;
    const g = skin.geometries;
    const basePairs: Array<[THREE.Mesh, THREE.BoxGeometry]> = [
      [this.headSkinMesh, g.head],
      [this.torsoSkinMesh, g.torso],
      [this.rUpperArmMesh, g.rArmUpper],
      [this.rForearmMesh, g.rArmLower],
      [this.lUpperArmMesh, g.lArmUpper],
      [this.lForearmMesh, g.lArmLower],
      [this.rThighMesh, g.rLegUpper],
      [this.rShinMesh, g.rLegLower],
      [this.lThighMesh, g.lLegUpper],
      [this.lShinMesh, g.lLegLower],
    ];
    for (const [m, geo] of basePairs) {
      m.geometry = geo;
      m.material = skin.baseMat;
    }

    const ovPairs: Array<[THREE.Mesh, THREE.BoxGeometry]> = [
      [this.hatOverlayMesh, g.hat],
      [this.jacketOverlayMesh, g.jacket],
      [this.rUpperSleeveMesh, g.rSleeveUpper],
      [this.rLowerSleeveMesh, g.rSleeveLower],
      [this.lUpperSleeveMesh, g.lSleeveUpper],
      [this.lLowerSleeveMesh, g.lSleeveLower],
      [this.rUpperPantsMesh, g.rPantsUpper],
      [this.rLowerPantsMesh, g.rPantsLower],
      [this.lUpperPantsMesh, g.lPantsUpper],
      [this.lLowerPantsMesh, g.lPantsLower],
    ];
    for (const [m, geo] of ovPairs) {
      m.geometry = geo;
      m.material = skin.overlayMat;
    }

    const armPivotX = skin.isSlim ? 5.55 * U : 6.05 * U;
    this.rightArmPivot.position.x = -armPivotX;
    this.leftArmPivot.position.x = armPivotX;

    this.syncOverlayVisibility();
    if (checkArmorSlim && prevSlim !== undefined && prevSlim !== skin.isSlim && this.currentArmor !== 'none') {
      this.rebuildOuterArmor(this.currentArmor);
    }
  }

  private syncOverlayVisibility(): void {
    const on = this.currentShowOverlay;
    this.hatOverlayMesh.visible = on && this.skinData.hasHat;
    this.jacketOverlayMesh.visible = on && this.skinData.hasJacket;
    this.rUpperSleeveMesh.visible = on && this.skinData.hasRightSleeve;
    this.rLowerSleeveMesh.visible = on && this.skinData.hasRightSleeve;
    this.lUpperSleeveMesh.visible = on && this.skinData.hasLeftSleeve;
    this.lLowerSleeveMesh.visible = on && this.skinData.hasLeftSleeve;
    this.rUpperPantsMesh.visible = on && this.skinData.hasRightPants;
    this.rLowerPantsMesh.visible = on && this.skinData.hasRightPants;
    this.lUpperPantsMesh.visible = on && this.skinData.hasLeftPants;
    this.lLowerPantsMesh.visible = on && this.skinData.hasLeftPants;
  }

  private clearArmorMount(g: THREE.Group): void {
    for (const child of g.children) {
      disposeSubtreeGeometries(child);
    }
    while (g.children.length > 0) g.remove(g.children[0]);
  }

  private rebuildOuterArmor(armorId: VoxelArmorSetId): void {
    this.clearArmorMount(this.torsoArmorMount);
    this.clearArmorMount(this.rightPauldronMount);
    this.clearArmorMount(this.leftPauldronMount);
    this.clearArmorMount(this.rightBracerMount);
    this.clearArmorMount(this.leftBracerMount);
    this.clearArmorMount(this.rightThighArmorMount);
    this.clearArmorMount(this.leftThighArmorMount);
    this.clearArmorMount(this.rightGreaveMount);
    this.clearArmorMount(this.leftGreaveMount);
    this.chronosRingA = null;
    this.chronosRingB = null;

    if (armorId === 'none') {
      this.capeSeg1Pivot.visible = false;
      return;
    }

    this.capeSeg1Pivot.visible = true;
    const pal = getFittedArmorMaterials(armorId);
    for (const cm of this.capeMeshes) cm.material = pal.capeOuter;

    const pieces = buildFittedMcArmorSet(armorId, this.skinData.isSlim);
    this.torsoArmorMount.add(pieces.torsoGroup);
    this.rightPauldronMount.add(pieces.rightUpperArm);
    this.leftPauldronMount.add(pieces.leftUpperArm);
    this.rightBracerMount.add(pieces.rightForearm);
    this.leftBracerMount.add(pieces.leftForearm);
    this.rightThighArmorMount.add(pieces.rightThigh);
    this.leftThighArmorMount.add(pieces.leftThigh);
    this.rightGreaveMount.add(pieces.rightShin);
    this.leftGreaveMount.add(pieces.leftShin);

    this.chronosRingA = pieces.chronosRingA ?? null;
    this.chronosRingB = pieces.chronosRingB ?? null;
  }

  triggerSquash(sx: number, sy: number): void {
    this.squashX = sx;
    this.squashY = sy;
  }

  getWeaponTipWorld(): THREE.Vector3 {
    const w = this.weapons[this.currentWeapon];
    this.root.updateMatrixWorld(true);
    return w.tipLocal.clone().applyMatrix4(w.root.matrixWorld);
  }

  applyConfig(cfg: VoxelHeroConfig): void {
    if (this.currentArmor !== cfg.armorId) {
      this.currentArmor = cfg.armorId;
      this.rebuildOuterArmor(cfg.armorId);
    }
    if (this.currentShowOverlay !== cfg.showSkinOverlay) {
      this.currentShowOverlay = cfg.showSkinOverlay;
      this.syncOverlayVisibility();
    }
    if (this.currentWeapon !== cfg.weaponId) {
      this.currentWeapon = cfg.weaponId;
    }
    for (const [id, w] of Object.entries(this.weapons)) {
      w.root.visible = id === cfg.weaponId && !(id === 'sword' && cfg.swordArt && cfg.swordArt !== 'flame');
    }
    this.heavySword.visible = cfg.weaponId === 'sword' && cfg.swordArt === 'heavy';
    this.windSword.visible = cfg.weaponId === 'sword' && cfg.swordArt === 'spin';
    for (const blade of this.daggers) blade.visible = cfg.weaponId === 'sword' && cfg.swordArt === 'dual';
    if (this.currentHeadgear !== cfg.headgearId) {
      this.currentHeadgear = cfg.headgearId;
      for (const [id, m] of Object.entries(this.headgearMeshes)) {
        m.visible = id === cfg.headgearId;
      }
    }
    const activeW = this.weapons[cfg.weaponId];
    if (activeW.glintShell) activeW.glintShell.visible = cfg.enchantTier >= 1;
    this.auraGroup.visible = cfg.enchantTier >= 2;
  }

  update(dt: number, time: number, cfg: VoxelHeroConfig): void {
    this.applyConfig(cfg);
    this.enchantMat.uniforms.uTime.value = time;

    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    // Smooth yaw tracking toward aimYaw
    const yawDiff = Math.atan2(Math.sin(this.aimYaw - this.yaw), Math.cos(this.aimYaw - this.yaw));
    this.yaw += yawDiff * Math.min(1, dt * 18);

    // Hurt flash feedback via skin emissive pulse
    if (this.hitFlash > 0) {
      this.skinData.baseMat.emissive.setHex(0xff5252);
      this.skinData.baseMat.emissiveIntensity = Math.min(0.85, this.hitFlash * 2.5);
    } else if (this.skinData.baseMat.emissiveIntensity > 0) {
      this.skinData.baseMat.emissiveIntensity = 0;
    }

    const speed = Math.hypot(this.vx, this.vz);
    const isMoving = speed > 0.22;
    const isDashing = this.dashTimer > 0;
    const isCasting = this.skillTimer > 0;

    this.moveBlend += ((isMoving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 14);

    // 1. Fluid 2-Segment Bent-Knee / Bent-Elbow Locomotion
    const breath = Math.sin(time * 2.8);
    let hipBob = breath * 0.022;
    let hipRoll = Math.sin(time * 1.4) * 0.028;
    let torsoPitch = 0.03 + breath * 0.018;
    let torsoTwist = Math.sin(time * 1.4) * 0.04;

    let rLegPitch = -0.09;
    let rKneeBend = 0.16;
    let lLegPitch = 0.07;
    let lKneeBend = 0.14;

    let rArmPitch = -0.18 + breath * 0.04;
    let rElbowBend = -0.46;
    let rArmRoll = 0.12;
    let lArmPitch = 0.08 - breath * 0.04;
    let lElbowBend = -0.34;
    let lArmRoll = -0.14;

    let wpnPitch = 0;
    let wpnYaw = 0;
    let wpnRoll = 0;

    if (this.moveBlend > 0.01 && !isDashing && !isCasting) {
      const spdNorm = Math.max(0.75, Math.min(1.5, speed / 4.8));
      this.runPhase += dt * 11.8 * spdNorm;
      const stepIdx = Math.floor(this.runPhase / Math.PI);
      if (stepIdx !== this.lastStepIndex) {
        this.lastStepIndex = stepIdx;
        this.onFootstep?.(this.x, this.z);
      }

      const s = Math.sin(this.runPhase);
      const c = Math.cos(this.runPhase);
      const b = this.moveBlend;

      const runBob = Math.abs(s) * 0.11 - 0.04;
      const runHipRoll = s * 0.065;
      const runTorsoPitch = 0.18 * spdNorm;
      const runTorsoTwist = -s * 0.24;

      const runRLeg = -s * 0.82;
      const runLLeg = s * 0.82;
      const runRKnee = Math.max(0.08, 0.28 + Math.max(0, c) * 0.78 + Math.max(0, s) * 0.25);
      const runLKnee = Math.max(0.08, 0.28 + Math.max(0, -c) * 0.78 + Math.max(0, -s) * 0.25);

      const runRArm = s * 0.62 - 0.12;
      const runLArm = -s * 0.72 + 0.05;
      const runRElbow = -0.52 - Math.max(0, -s) * 0.42;
      const runLElbow = -0.45 - Math.max(0, s) * 0.48;

      hipBob = THREE.MathUtils.lerp(hipBob, runBob, b);
      hipRoll = THREE.MathUtils.lerp(hipRoll, runHipRoll, b);
      torsoPitch = THREE.MathUtils.lerp(torsoPitch, runTorsoPitch, b);
      torsoTwist = THREE.MathUtils.lerp(torsoTwist, runTorsoTwist, b);
      rLegPitch = THREE.MathUtils.lerp(rLegPitch, runRLeg, b);
      lLegPitch = THREE.MathUtils.lerp(lLegPitch, runLLeg, b);
      rKneeBend = THREE.MathUtils.lerp(rKneeBend, runRKnee, b);
      lKneeBend = THREE.MathUtils.lerp(lKneeBend, runLKnee, b);
      rArmPitch = THREE.MathUtils.lerp(rArmPitch, runRArm, b);
      lArmPitch = THREE.MathUtils.lerp(lArmPitch, runLArm, b);
      rElbowBend = THREE.MathUtils.lerp(rElbowBend, runRElbow, b);
      lElbowBend = THREE.MathUtils.lerp(lElbowBend, runLElbow, b);
    }

    if (isDashing) {
      const dp = Math.sin(Math.min(1, Math.max(0, 1 - this.dashTimer / 0.2)) * Math.PI);
      hipBob = 0.16 * dp;
      torsoPitch = 0.56;
      rLegPitch = -0.92;
      rKneeBend = 1.15;
      lLegPitch = 0.78;
      lKneeBend = 0.65;
      lArmPitch = 0.95;
      lElbowBend = -0.4;
      rArmPitch = 0.72;
      rElbowBend = -0.55;
    } else if (isCasting) {
      const p = Math.sin(Math.min(1, Math.max(0, 1 - this.skillTimer / 0.42)) * Math.PI);
      hipBob = 0.3 * p;
      torsoPitch = -0.22 * p;
      rLegPitch = -0.32 * p;
      rKneeBend = 0.7 * p;
      lLegPitch = 0.26 * p;
      lKneeBend = 0.62 * p;
      lArmPitch = -2.25 * p;
      lElbowBend = -0.45 * p;
      rArmPitch = -2.35 * p;
      rElbowBend = -0.45 * p;
      lArmRoll = -0.52 * p;
      rArmRoll = 0.52 * p;
    }

    // 2. Weighty Multi-Phase Weapon Combat Animations
    const isAttacking = this.attackTimer > 0 && !isDashing && !isCasting;
    const atkProg = isAttacking ? Math.min(1, Math.max(0, 1 - this.attackTimer / Math.max(0.05, this.attackDuration))) : 0;

    if (cfg.weaponId === 'sword') {
      if (cfg.swordArt === 'spin' && isAttacking) {
        rArmRoll = -1.4; rElbowBend = -0.14; wpnYaw = -1.48; lArmRoll = 1.1;
      } else if (cfg.swordArt === 'heavy' && this.comboStep === 3 && isAttacking) {
        const drop = THREE.MathUtils.smoothstep(atkProg,0.36,0.51);
        rArmPitch = -2.94+drop*2.16; lArmPitch = rArmPitch;
        rArmRoll = 0.42; lArmRoll = -0.42; torsoPitch = -0.19+drop*0.55;
        wpnPitch = 1.45; wpnYaw = 0.3;
      } else if (cfg.swordArt === 'dual') {
        const sweep = isAttacking ? Math.sin(Math.PI * atkProg) : 0;
        const right = this.swingDir === 1 ? sweep : 0;
        const left = this.swingDir === -1 ? sweep : 0;
        torsoTwist = (left - right)*0.88;
        rArmPitch = -0.83 - right*0.92; lArmPitch = -0.83 - left*0.92;
        rArmRoll = 0.35 - 1.25*right; lArmRoll = -0.35 + 1.25*left;
        rElbowBend = -0.62 + 0.4*right; lElbowBend = -0.62 + 0.4*left;
        wpnPitch = 0.94 + right*0.54; wpnRoll = 0.8; wpnYaw = 0.96 - right*1.8;
        this.offGrip.rotation.set(0.94+left*0.54,-0.96+left*1.8,-0.8);
      } else if (isAttacking) {
        // Wide alternating left/right sweeping blade arcs!
        if (this.swingDir === 1) {
          if (atkProg < 0.22) {
            const k = atkProg / 0.22;
            torsoTwist = 0.88 * k;
            torsoPitch -= 0.1 * k;
            rArmPitch = -1.55 * k;
            rElbowBend = -0.82 * k;
            rArmRoll = 0.68 * k;
            wpnPitch = 1.05 * k;
            wpnRoll = 0.82 * k;
          } else {
            const k = 1 - Math.pow(1 - (atkProg - 0.22) / 0.78, 3.3);
            torsoTwist = 0.88 - 1.92 * k;
            torsoPitch += 0.22 * k;
            rArmPitch = -1.55 + 1.32 * k;
            rElbowBend = -0.82 + 0.58 * k;
            rArmRoll = 0.68 - 1.18 * k;
            wpnPitch = 1.05 + 0.42 * k;
            wpnRoll = 0.96;
            lArmPitch = 0.62 * k;
            lElbowBend = -0.65;
          }
        } else {
          if (atkProg < 0.22) {
            const k = atkProg / 0.22;
            torsoTwist = -0.92 * k;
            torsoPitch -= 0.08 * k;
            rArmPitch = -0.35 - 0.4 * k;
            rElbowBend = -0.78;
            rArmRoll = -0.58 * k;
            wpnPitch = 1.05;
            wpnRoll = -0.95;
          } else {
            const k = 1 - Math.pow(1 - (atkProg - 0.22) / 0.78, 3.2);
            torsoTwist = -0.92 + 1.96 * k;
            torsoPitch += 0.16 * k;
            rArmPitch = -0.75 - 0.95 * k;
            rElbowBend = -0.78 + 0.52 * k;
            rArmRoll = -0.58 + 1.15 * k;
            wpnPitch = 1.25;
            wpnRoll = -0.98;
            lArmPitch = 0.58 * k;
            lElbowBend = -0.62;
          }
        }
      } else {
        rArmPitch = THREE.MathUtils.lerp(-0.22, rArmPitch, this.moveBlend * 0.65);
        rElbowBend = -0.52 - this.moveBlend * 0.14;
        rArmRoll = 0.18;
        wpnPitch = 0.48;
        wpnYaw = 0.14;
      }
    } else if (cfg.weaponId === 'gun') {
      const kick = Math.min(2.6, this.recoil * 0.26) * 0.16;
      torsoTwist = -0.28 + kick * 0.35;
      torsoPitch -= kick * 0.22;
      rArmPitch = -1.16 - kick * 1.45;
      rElbowBend = -0.38 - kick * 0.55;
      rArmRoll = 0.06;
      lArmPitch = -0.34 - kick * 0.3;
      lElbowBend = -0.78;
      wpnPitch = Math.PI * 0.5 - 0.02 - kick * 0.45;
      wpnYaw = 0.24;
    } else {
      // Staff: Raise overhead to condense arcane light orb, then snap forward on release!
      if (this.staffChargeProg > 0 && !isDashing && !isCasting) {
        const ch = Math.min(1, this.staffChargeProg);
        const raise = Math.sin(ch * Math.PI * 0.5);
        hipBob += 0.05 * raise;
        torsoPitch = -0.18 * raise;
        torsoTwist = 0.24 * raise;
        rArmPitch = -2.28 * raise - 0.22;
        rElbowBend = -0.35 * raise;
        rArmRoll = 0.24 * raise;
        lArmPitch = -1.75 * raise;
        lElbowBend = -0.62 * raise;
        wpnPitch = 0.22 * raise;
      } else if (isAttacking) {
        const thrust = Math.sin(atkProg * Math.PI);
        torsoPitch += thrust * 0.2;
        torsoTwist = -0.28 * thrust;
        rArmPitch = -1.38 - thrust * 0.22;
        rElbowBend = -0.28 + thrust * 0.12;
        lArmPitch = -0.95 * thrust;
        lElbowBend = -0.72 * thrust;
        wpnPitch = Math.PI * 0.5 - 0.06;
        wpnYaw = 0.16 * thrust;
      } else {
        rArmPitch = -0.32 + (this.moveBlend > 0.05 ? Math.sin(this.runPhase) * 0.2 * this.moveBlend : Math.sin(time * 2.2) * 0.05);
        rElbowBend = -0.52;
        wpnPitch = 0.42;
      }
    }

    // Gun Muzzle Flash & Staff Condensing Orb 3D VFX
    const showGunFlash = cfg.weaponId === 'gun' && this.muzzleFlash > 0.005;
    this.gunMuzzleFlash.visible = showGunFlash;
    if (showGunFlash) {
      const fScale = 0.75 + (this.muzzleFlash / 0.065) * 0.55;
      this.gunMuzzleFlash.scale.setScalar(fScale);
      this.gunMuzzleFlash.rotation.z = time * 42;
    }

    const showStaffOrb = cfg.weaponId === 'staff' && this.staffChargeProg > 0.01;
    this.staffChargeOrb.visible = showStaffOrb;
    if (showStaffOrb) {
      const orbScale = 0.28 + this.staffChargeProg * 1.15;
      this.staffChargeOrb.scale.setScalar(orbScale);
      this.staffChargeOrb.rotation.y = time * 11;
      this.staffChargeOrb.rotation.x = time * 7;
    }

    // 3. 3-Segment Rippling Cloth Cape Physics
    const targetCape = isDashing
      ? 0.78
      : this.moveBlend > 0.05
        ? 0.36 * this.moveBlend + 0.12
        : 0.1 + Math.sin(time * 2.2) * 0.04;
    const acc = (targetCape - this.capeAngle) * 52 - this.capeVel * 7.8;
    this.capeVel += acc * dt;
    this.capeAngle += this.capeVel * dt;

    const waveSpd = this.moveBlend > 0.1 ? 11.5 : 3.4;
    const waveAmp = 0.06 + this.moveBlend * 0.12 + (isDashing ? 0.16 : 0);
    this.capeSeg1Pivot.rotation.x = this.capeAngle;
    this.capeSeg2Pivot.rotation.x = Math.max(-0.15, this.capeAngle * 0.35 + Math.sin(time * waveSpd - 0.9) * waveAmp);
    this.capeSeg3Pivot.rotation.x = Math.max(-0.2, this.capeAngle * 0.25 + Math.sin(time * waveSpd - 1.9) * waveAmp * 1.35);

    // 4. Apply Transforms
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw + (cfg.weaponId === 'sword' && cfg.swordArt === 'spin' && isAttacking ? atkProg*Math.PI*2 : 0);
    this.bodyScale.scale.set(this.squashX, this.squashY, this.squashX);

    this.hipPivot.position.y = 12 * U + hipBob;
    this.hipPivot.rotation.z = hipRoll;
    this.torsoPivot.rotation.set(torsoPitch, torsoTwist, -hipRoll * 0.45);
    this.headPivot.rotation.set(
      -torsoPitch * 0.42 + Math.sin(time * 2.1) * 0.03,
      -torsoTwist * 0.62,
      Math.sin(time * 1.6) * 0.025
    );

    this.rightLegPivot.rotation.x = rLegPitch;
    this.rightKneePivot.rotation.x = rKneeBend;
    this.leftLegPivot.rotation.x = lLegPitch;
    this.leftKneePivot.rotation.x = lKneeBend;

    this.rightArmPivot.rotation.set(rArmPitch, 0, rArmRoll);
    this.rightElbowPivot.rotation.x = rElbowBend;
    this.leftArmPivot.rotation.set(lArmPitch, 0, lArmRoll);
    this.leftElbowPivot.rotation.x = lElbowBend;
    this.weaponGripPivot.rotation.set(wpnPitch, wpnYaw, wpnRoll);

    this.hatTassel.rotation.x = 0.18 + this.capeAngle * 0.65 + Math.sin(time * 5.2) * 0.14;
    this.hatTassel.rotation.z = Math.cos(time * 3.8) * 0.14;
    this.crownGem.rotation.y = time * 1.8;
    this.crownGem.position.y = 4.2 * U + Math.sin(time * 3.2) * 0.3 * U;

    const activeWpn = this.weapons[cfg.weaponId];
    if (activeWpn.spinPart) {
      activeWpn.spinPart.rotation.y += dt * (cfg.enchantTier >= 2 ? 4.4 : 2.5);
      activeWpn.spinPart.rotation.x += dt * 1.4;
    }
    if (this.chronosRingA) this.chronosRingA.rotation.z = time * 1.15;
    if (this.chronosRingB) this.chronosRingB.rotation.z = -time * 1.75;

    const showGrimoire = isCasting || (cfg.weaponId === 'staff' && isAttacking);
    this.grimoireGroup.visible = showGrimoire;
    if (showGrimoire) {
      this.grimoireGroup.position.set(0.62, 0.78 + Math.sin(time * 6.5) * 0.08, 0.34);
      this.grimoireGroup.rotation.set(0.35, -0.35 + Math.sin(time * 4.0) * 0.15, 0);
    }

    this.auraGroup.visible = cfg.enchantTier >= 2 || this.frenzyActive;
    if (this.auraGroup.visible) {
      const col = this.frenzyActive
        ? 0xf7c954
        : cfg.armorId === 'none'
          ? cfg.accentColor
          : VOXEL_OUTFITS[cfg.armorId].accentHex;
      (this.auraRingOuter.material as THREE.MeshBasicMaterial).color.setHex(col);
      this.auraRingOuter.rotation.z = time * (this.frenzyActive ? 2.4 : 0.85);
      this.auraRingInner.rotation.z = -time * (this.frenzyActive ? 3.2 : 1.35);
    }

    this.shieldBubble.visible = this.hasShield;
    if (this.hasShield) {
      this.shieldBubble.rotation.y = time * 0.7;
      this.shieldBubble.rotation.x = Math.sin(time * 1.4) * 0.2;
    }
  }
}
