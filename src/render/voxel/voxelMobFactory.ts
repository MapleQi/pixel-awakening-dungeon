import * as THREE from 'three';
import npcArmorerSkinUrl from '../../assets/skins/npc_armorer.png';
import npcBlacksmithSkinUrl from '../../assets/skins/npc_blacksmith.png';
import npcMentorSkinUrl from '../../assets/skins/npc_mentor.png';
import npcMerchantSkinUrl from '../../assets/skins/npc_merchant.png';
import { loadImageFromUrl, MinecraftSkinBundle, parseMinecraftSkin } from './mcSkinLoader';
import { buildMergedSculpt, SculptPart } from './voxelOpt';
import { createBookshelfMaterial, createCrateMaterial, makeMaterialFromGrid } from './voxelTextures';

/**
 * Exhaustive manifest of all 3D Voxel Entity Keys implemented by this factory.
 * Verified by `tests/architectureBoundary.test.ts` against every Act, Town, Pet, Enemy, Boss, and Prop!
 */
export const VOXEL_ENTITY_KEYS = new Set<string>([
  'student',
  // Town NPCs & Portals
  'npc_mentor',
  'npc_blacksmith',
  'npc_merchant',
  'npc_armorer',
  'portal_dungeon',
  'portal_tower',
  // Companion Pets
  'pet_cat',
  'pet_owl',
  'pet_plane',
  // Chapter 1 Old Library Monsters & Bosses
  'paper_imp',
  'ink_spitter',
  'bookshelf_guard',
  'mini_boss_catalog',
  'boss_grimoire',
  // Locked Ch.2-4 Boss Portrait Placeholders
  'boss_reactor',
  'boss_coach',
  'boss_clock',
  // 3 Weapons (3D sculpted via voxelEquipment.ts)
  'wpn_sword',
  'wpn_gun',
  'wpn_staff',
  // Interactive Props, Library Exits & Town Set-Dressing
  'prop_stairs',
  'prop_extract_altar',
  'crate',
  'chest',
  'shrine',
  'lamp',
  'prop_banner',
  'prop_bookshelf',
  'prop_weapon_rack',
  'prop_forge_hearth',
  'prop_stall',
]);

export interface VoxelRigHandle {
  root: THREE.Group;
  shatterColors: number[];
  height: number;
  setHitFlash?: (active: boolean) => void;
  update: (dt: number, time: number, opts?: { moving?: boolean; speed?: number; staggered?: boolean; opened?: boolean; used?: boolean; active?: boolean }) => void;
}

const U = 0.0625;

// Shared reusable PBR materials (low draw calls, zero leaks!)
const MATS = {
  gold: new THREE.MeshStandardMaterial({ color: 0xefc654, roughness: 0.28, metalness: 0.76 }),
  darkGold: new THREE.MeshStandardMaterial({ color: 0xa67726, roughness: 0.36, metalness: 0.68 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x4d5666, roughness: 0.38, metalness: 0.74 }),
  darkIron: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.45, metalness: 0.68 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xc9733c, roughness: 0.34, metalness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5c3921, roughness: 0.86 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x382112, roughness: 0.88 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x6f6870, roughness: 0.9 }),
  darkStone: new THREE.MeshStandardMaterial({ color: 0x3b3540, roughness: 0.92 }),
  ivory: new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.8 }),
  parchment: new THREE.MeshStandardMaterial({ color: 0xe8d5ac, roughness: 0.84 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0x9b2226, roughness: 0.8 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x1f3261, roughness: 0.84 }),
  plum: new THREE.MeshStandardMaterial({ color: 0x4c1d4d, roughness: 0.82 }),
  emerald: new THREE.MeshStandardMaterial({ color: 0x1e6b4f, roughness: 0.82 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.86 }),
  skinWarm: new THREE.MeshStandardMaterial({ color: 0xf2cca4, roughness: 0.84 }),
  skinElder: new THREE.MeshStandardMaterial({ color: 0xe6bfa0, roughness: 0.84 }),
  beardSilver: new THREE.MeshStandardMaterial({ color: 0xe8ecf5, roughness: 0.9 }),
  hairBrown: new THREE.MeshStandardMaterial({ color: 0x4a2a19, roughness: 0.88 }),
  hairAmber: new THREE.MeshStandardMaterial({ color: 0xb85e2a, roughness: 0.86 }),
  cyanGlow: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0ea5e9, emissiveIntensity: 1.5, roughness: 0.16 }),
  greenGlow: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 1.5, roughness: 0.18 }),
  violetGlow: new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x9333ea, emissiveIntensity: 1.5, roughness: 0.18 }),
  amberGlow: new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.55, roughness: 0.16 }),
  redGlow: new THREE.MeshStandardMaterial({ color: 0xff6b57, emissive: 0xdc2626, emissiveIntensity: 1.55, roughness: 0.2 }),
  whiteGlow: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 1.4, roughness: 0.15 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcffafe, transparent: true, opacity: 0.4, roughness: 0.12 }),
  slimeOuter: new THREE.MeshStandardMaterial({ color: 0x4338ca, transparent: true, opacity: 0.72, roughness: 0.18, metalness: 0.1 }),
  hitFlash: new THREE.MeshBasicMaterial({ color: 0xfff6d6 }),
};

function attachHitFlashSupport(root: THREE.Group): (active: boolean) => void {
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  let flashing = false;
  return (active: boolean) => {
    if (active === flashing) return;
    flashing = active;
    if (active) {
      root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material !== MATS.hitFlash) {
          if (!originals.has(o)) originals.set(o, o.material);
          o.material = MATS.hitFlash;
        }
      });
    } else {
      for (const [m, orig] of originals.entries()) {
        m.material = orig;
      }
    }
  };
}

function makeSimpleFaceMat(key: string, skin: string, hair: string, eye: string, beard?: string): THREE.MeshStandardMaterial {
  const pal: Record<string, string | null> = {
    s: skin,
    h: hair,
    e: eye,
    w: '#ffffff',
    b: beard ?? skin,
    m: '#a86b58',
  };
  return makeMaterialFromGrid(
    `face_${key}`,
    [
      'hhhhhhhh',
      'hshhhhsh',
      'ssssssss',
      'sweeewes'.slice(0, 8),
      'sswessws'.replace('w', 's'),
      'ssssssss',
      beard ? 'sbbbbbbh'.replace('h', 's') : 'sssmmsss',
      beard ? 'ssbbbbss' : 'ssssssss',
    ],
    pal,
    { roughness: 0.84 }
  );
}

// ==================== 1. TOWN NPCs (FULL 64x64 2-LAYER MC SKINS!) & PORTALS ====================

const NPC_SKIN_URLS: Record<string, string> = {
  npc_mentor: npcMentorSkinUrl,
  npc_blacksmith: npcBlacksmithSkinUrl,
  npc_armorer: npcArmorerSkinUrl,
  npc_merchant: npcMerchantSkinUrl,
};

const cachedNpcSkins = new Map<string, MinecraftSkinBundle>();

/**
 * Preloads and parses all 4 Town NPC 64x64 double-layer MC skins once at renderer startup.
 * Automatically supports Classic 4px (Erwin/Hawk/Baron) and Slim 3px Alex arms (Lina)!
 */
export async function preloadNpcSkins(): Promise<void> {
  await Promise.all(
    Object.entries(NPC_SKIN_URLS).map(async ([key, url]) => {
      if (cachedNpcSkins.has(key)) return;
      try {
        const img = await loadImageFromUrl(url);
        cachedNpcSkins.set(key, parseMinecraftSkin(img));
      } catch {
        // Fallback to procedural humanoid if image fails
      }
    })
  );
}

function makeSharedSkinMesh(geo: THREE.BufferGeometry, mat: THREE.Material, castShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  m.userData.sharedGeo = true;
  return m;
}

function buildMcSkinHumanoidNpc(
  skin: MinecraftSkinBundle,
  opts?: {
    headAddon?: THREE.Object3D;
    rightHandProp?: THREE.Object3D;
    leftHandProp?: THREE.Object3D;
    floatingProp?: THREE.Object3D;
    shatterColors?: number[];
  }
): VoxelRigHandle {
  const root = new THREE.Group();
  const hipPivot = new THREE.Group();
  hipPivot.position.set(0, 12 * U, 0);
  root.add(hipPivot);

  const g = skin.geometries;
  const armPivotX = skin.isSlim ? 5.55 * U : 6.05 * U;

  // Legs (2-segment seamless standing posture)
  const rLeg = new THREE.Group();
  rLeg.position.set(-2.05 * U, 0, 0);
  const rThigh = makeSharedSkinMesh(g.rLegUpper, skin.baseMat);
  rThigh.position.y = -3 * U;
  const rShin = makeSharedSkinMesh(g.rLegLower, skin.baseMat);
  rShin.position.y = -9 * U;
  rLeg.add(rThigh, rShin);
  if (skin.hasRightPants) {
    const p1 = makeSharedSkinMesh(g.rPantsUpper, skin.overlayMat, false);
    p1.position.y = -3 * U;
    const p2 = makeSharedSkinMesh(g.rPantsLower, skin.overlayMat, false);
    p2.position.y = -9 * U;
    rLeg.add(p1, p2);
  }

  const lLeg = new THREE.Group();
  lLeg.position.set(2.05 * U, 0, 0);
  const lThigh = makeSharedSkinMesh(g.lLegUpper, skin.baseMat);
  lThigh.position.y = -3 * U;
  const lShin = makeSharedSkinMesh(g.lLegLower, skin.baseMat);
  lShin.position.y = -9 * U;
  lLeg.add(lThigh, lShin);
  if (skin.hasLeftPants) {
    const p1 = makeSharedSkinMesh(g.lPantsUpper, skin.overlayMat, false);
    p1.position.y = -3 * U;
    const p2 = makeSharedSkinMesh(g.lPantsLower, skin.overlayMat, false);
    p2.position.y = -9 * U;
    lLeg.add(p1, p2);
  }
  hipPivot.add(rLeg, lLeg);

  // Torso + 2nd Jacket Layer
  const torsoPivot = new THREE.Group();
  const torsoMesh = makeSharedSkinMesh(g.torso, skin.baseMat);
  torsoMesh.position.y = 6 * U;
  torsoPivot.add(torsoMesh);
  if (skin.hasJacket) {
    const jacketMesh = makeSharedSkinMesh(g.jacket, skin.overlayMat, false);
    jacketMesh.position.y = 6 * U;
    torsoPivot.add(jacketMesh);
  }
  hipPivot.add(torsoPivot);

  // Head + 2nd Hat/Hair/Goggles/Monocle Layer
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 12.05 * U, 0);
  const headMesh = makeSharedSkinMesh(g.head, skin.baseMat);
  headMesh.position.y = 4 * U;
  headPivot.add(headMesh);
  if (skin.hasHat) {
    const hatMesh = makeSharedSkinMesh(g.hat, skin.overlayMat, false);
    hatMesh.position.y = 4 * U;
    headPivot.add(hatMesh);
  }
  if (opts?.headAddon) headPivot.add(opts.headAddon);
  torsoPivot.add(headPivot);

  // Right Arm (-X) + Optional Held Tool
  const rArmPivot = new THREE.Group();
  rArmPivot.position.set(-armPivotX, 10.3 * U, 0);
  const rUA = makeSharedSkinMesh(g.rArmUpper, skin.baseMat);
  rUA.position.y = -2.0 * U;
  const rFA = makeSharedSkinMesh(g.rArmLower, skin.baseMat);
  rFA.position.y = -7.7 * U;
  rArmPivot.add(rUA, rFA);
  if (skin.hasRightSleeve) {
    const s1 = makeSharedSkinMesh(g.rSleeveUpper, skin.overlayMat, false);
    s1.position.y = -2.0 * U;
    const s2 = makeSharedSkinMesh(g.rSleeveLower, skin.overlayMat, false);
    s2.position.y = -7.7 * U;
    rArmPivot.add(s1, s2);
  }
  if (opts?.rightHandProp) {
    opts.rightHandProp.position.set(0, -9.8 * U, 1.5 * U);
    rArmPivot.add(opts.rightHandProp);
  }

  // Left Arm (+X) + Optional Held Tool
  const lArmPivot = new THREE.Group();
  lArmPivot.position.set(armPivotX, 10.3 * U, 0);
  const lUA = makeSharedSkinMesh(g.lArmUpper, skin.baseMat);
  lUA.position.y = -2.0 * U;
  const lFA = makeSharedSkinMesh(g.lArmLower, skin.baseMat);
  lFA.position.y = -7.7 * U;
  lArmPivot.add(lUA, lFA);
  if (skin.hasLeftSleeve) {
    const s1 = makeSharedSkinMesh(g.lSleeveUpper, skin.overlayMat, false);
    s1.position.y = -2.0 * U;
    const s2 = makeSharedSkinMesh(g.lSleeveLower, skin.overlayMat, false);
    s2.position.y = -7.7 * U;
    lArmPivot.add(s1, s2);
  }
  if (opts?.leftHandProp) {
    opts.leftHandProp.position.set(0, -9.8 * U, 1.5 * U);
    lArmPivot.add(opts.leftHandProp);
  }

  torsoPivot.add(rArmPivot, lArmPivot);

  if (opts?.floatingProp) {
    torsoPivot.add(opts.floatingProp);
  }

  const hasRightProp = Boolean(opts?.rightHandProp);
  const hasLeftProp = Boolean(opts?.leftHandProp);

  return {
    root,
    shatterColors: opts?.shatterColors ?? [0xd4a246, 0x38bdf8],
    height: 2.3,
    update: (_dt, time) => {
      const b = Math.sin(time * 2.3);
      hipPivot.position.y = 12 * U + b * 0.018;
      headPivot.rotation.y = Math.sin(time * 1.15) * 0.14;
      headPivot.rotation.x = Math.sin(time * 1.8) * 0.035;
      rArmPivot.rotation.x = (hasRightProp ? -0.52 : -0.1) + b * 0.05;
      rArmPivot.rotation.z = 0.09;
      lArmPivot.rotation.x = (hasLeftProp ? -0.52 : -0.06) - b * 0.05;
      lArmPivot.rotation.z = -0.09;
      if (opts?.floatingProp) {
        opts.floatingProp.position.y = 12.5 * U + Math.sin(time * 3.2) * 0.09;
        opts.floatingProp.rotation.y = time * 0.95;
      }
    },
  };
}

function buildHumanoidNpc(opts: {
  key: string;
  robeMat: THREE.Material;
  trimMat: THREE.Material;
  hairColor: string;
  skinColor: string;
  eyeColor: string;
  beardColor?: string;
  extraParts?: SculptPart[];
  floatingProp?: THREE.Object3D;
}): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const faceMat = makeSimpleFaceMat(opts.key, opts.skinColor, opts.hairColor, opts.eyeColor, opts.beardColor);
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.84 });

  const parts: SculptPart[] = [
    // Legs / Robe skirt
    { geo: new THREE.BoxGeometry(8 * U, 12 * U, 4.4 * U), mat: opts.robeMat, pos: [0, 6 * U, 0] },
    { geo: new THREE.BoxGeometry(8.5 * U, 1.5 * U, 4.7 * U), mat: opts.trimMat, pos: [0, 1.2 * U, 0] },
    // Torso
    { geo: new THREE.BoxGeometry(8.4 * U, 12 * U, 4.6 * U), mat: opts.robeMat, pos: [0, 18 * U, 0] },
    { geo: new THREE.BoxGeometry(8.8 * U, 1.8 * U, 5.0 * U), mat: opts.trimMat, pos: [0, 14.5 * U, 0] },
    // Arms
    { geo: new THREE.BoxGeometry(3.8 * U, 11 * U, 4 * U), mat: opts.robeMat, pos: [-6.1 * U, 18 * U, 0.5 * U], rot: [-0.25, 0, 0.12] },
    { geo: new THREE.BoxGeometry(3.8 * U, 11 * U, 4 * U), mat: opts.robeMat, pos: [6.1 * U, 18 * U, 0.5 * U], rot: [-0.25, 0, -0.12] },
    { geo: new THREE.BoxGeometry(3.5 * U, 2.5 * U, 3.6 * U), mat: skinMat, pos: [-6.2 * U, 12.6 * U, 1.6 * U] },
    { geo: new THREE.BoxGeometry(3.5 * U, 2.5 * U, 3.6 * U), mat: skinMat, pos: [6.2 * U, 12.6 * U, 1.6 * U] },
    // Head back/hair shell
    { geo: new THREE.BoxGeometry(8.2 * U, 8.2 * U, 8.2 * U), mat: hairMat, pos: [0, 28.2 * U, -0.15 * U] },
    ...(opts.extraParts ?? []),
  ];
  body.add(buildMergedSculpt(parts));

  // Face plate cleanly on +Z
  const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(7.9 * U, 7.9 * U), faceMat);
  facePlate.position.set(0, 28.1 * U, 4.0 * U);
  body.add(facePlate);

  if (opts.floatingProp) {
    body.add(opts.floatingProp);
  }

  return {
    root,
    shatterColors: [0xd4a246, 0x38bdf8],
    height: 2.25,
    update: (_dt, time) => {
      body.position.y = Math.sin(time * 2.2) * 0.025;
      if (opts.floatingProp) {
        opts.floatingProp.position.y = 1.48 + Math.sin(time * 3.4) * 0.09;
        opts.floatingProp.rotation.y = time * 0.9;
      }
    },
  };
}

function buildPortalDungeon(): VoxelRigHandle {
  const root = new THREE.Group();
  const arch = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(2.6, 0.24, 1.3), mat: MATS.stone, pos: [0, 0.12, 0] },
    { geo: new THREE.BoxGeometry(0.42, 2.45, 0.52), mat: MATS.darkStone, pos: [-1.05, 1.35, 0] },
    { geo: new THREE.BoxGeometry(0.42, 2.45, 0.52), mat: MATS.darkStone, pos: [1.05, 1.35, 0] },
    { geo: new THREE.BoxGeometry(2.75, 0.44, 0.62), mat: MATS.stone, pos: [0, 2.62, 0] },
    { geo: new THREE.BoxGeometry(2.9, 0.16, 0.68), mat: MATS.gold, pos: [0, 2.86, 0] },
    { geo: new THREE.OctahedronGeometry(0.22, 0), mat: MATS.cyanGlow, pos: [0, 3.12, 0] },
  ]);
  root.add(arch);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.06, 6, 20), MATS.cyanGlow);
  ringA.position.set(0, 1.45, 0);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 16), MATS.violetGlow);
  ringB.position.set(0, 1.45, 0);
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  core.position.set(0, 1.45, 0);
  root.add(ringA, ringB, core);

  return {
    root,
    shatterColors: [0x38bdf8, 0xc084fc],
    height: 3.3,
    update: (_dt, time) => {
      ringA.rotation.z = time * 1.4;
      ringB.rotation.z = -time * 2.1;
      ringB.rotation.y = Math.sin(time * 1.6) * 0.4;
      const sc = 0.94 + Math.sin(time * 3.8) * 0.06;
      core.scale.set(sc, sc, 1);
    },
  };
}

function buildPortalTower(): VoxelRigHandle {
  const root = new THREE.Group();
  const gate = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(2.8, 0.24, 1.2), mat: MATS.darkIron, pos: [0, 0.12, 0] },
    { geo: new THREE.BoxGeometry(0.45, 2.6, 0.55), mat: MATS.darkIron, pos: [-1.15, 1.42, 0] },
    { geo: new THREE.BoxGeometry(0.45, 2.6, 0.55), mat: MATS.darkIron, pos: [1.15, 1.42, 0] },
    { geo: new THREE.BoxGeometry(2.9, 0.48, 0.65), mat: MATS.gold, pos: [0, 2.75, 0] },
    // Sealed twin elevator doors
    { geo: new THREE.BoxGeometry(0.88, 2.3, 0.18), mat: MATS.iron, pos: [-0.46, 1.38, 0] },
    { geo: new THREE.BoxGeometry(0.88, 2.3, 0.18), mat: MATS.iron, pos: [0.46, 1.38, 0] },
    { geo: new THREE.BoxGeometry(1.75, 0.12, 0.24), mat: MATS.gold, pos: [0, 1.4, 0.04] },
  ]);
  root.add(gate);

  const seal = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 6, 16), MATS.amberGlow);
  seal.position.set(0, 1.42, 0.16);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), MATS.amberGlow);
  gem.position.set(0, 1.42, 0.18);
  root.add(seal, gem);

  return {
    root,
    shatterColors: [0xf7c954, 0x4d5666],
    height: 3.1,
    update: (_dt, time) => {
      seal.rotation.z = time * 0.7;
      gem.rotation.y = time * 1.8;
    },
  };
}

function buildPortalBlackhole(): VoxelRigHandle {
  const root = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x05030a })
  );
  sphere.position.y = 1.05;

  const accOuter = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.075, 6, 24), MATS.violetGlow);
  accOuter.position.y = 1.05;
  accOuter.rotation.x = Math.PI * 0.36;

  const accInner = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 6, 20), MATS.amberGlow);
  accInner.position.y = 1.05;
  accInner.rotation.x = -Math.PI * 0.34;

  const groundGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.3, 24),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  groundGlow.rotation.x = -Math.PI * 0.5;
  groundGlow.position.y = 0.04;

  root.add(sphere, accOuter, accInner, groundGlow);
  return {
    root,
    shatterColors: [0xa855f7, 0xf7c954],
    height: 2.2,
    update: (_dt, time) => {
      accOuter.rotation.z = time * 2.2;
      accOuter.rotation.y = time * 0.8;
      accInner.rotation.z = -time * 3.1;
      accInner.rotation.y = -time * 1.1;
      groundGlow.rotation.z = time * 0.9;
      const pulse = 0.94 + Math.sin(time * 4.5) * 0.08;
      sphere.scale.setScalar(pulse);
    },
  };
}

// ==================== 2. COMPANION PETS ====================

function buildPetCat(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const ginger = new THREE.MeshStandardMaterial({ color: 0xdc7d2f, roughness: 0.88 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xfff0d4, roughness: 0.88 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x26325c, roughness: 0.86 });

  const faceMat = makeMaterialFromGrid(
    'voxel_cat_face',
    [
      'dmhmmhmd',
      'mmhhhhmm',
      'mhmmmmhm',
      'mkghhgkm',
      'mhhcchhm',
      'hhcppchh',
      'hcccccch',
      'dcccccdd',
    ],
    { d: '#a6541e', m: '#db7c2e', h: '#f2a452', c: '#fff1d4', k: '#1c120d', g: '#4ade80', p: '#f48ea4' }
  );

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.42, 0.34, 0.58), mat: ginger, pos: [0, 0.34, 0] },
      { geo: new THREE.BoxGeometry(0.44, 0.1, 0.12), mat: MATS.cyanGlow, pos: [0, 0.36, 0.24] },
      { geo: new THREE.BoxGeometry(0.38, 0.34, 0.36), mat: ginger, pos: [0, 0.56, 0.3] },
      { geo: new THREE.BoxGeometry(0.1, 0.12, 0.08), mat: ginger, pos: [-0.13, 0.77, 0.3] },
      { geo: new THREE.BoxGeometry(0.1, 0.12, 0.08), mat: ginger, pos: [0.13, 0.77, 0.3] },
      // Tiny scholar hat
      { geo: new THREE.BoxGeometry(0.52, 0.05, 0.52), mat: hatMat, pos: [0, 0.78, 0.28], rot: [-0.08, 0, 0.1] },
      { geo: new THREE.BoxGeometry(0.28, 0.2, 0.28), mat: hatMat, pos: [0, 0.89, 0.26], rot: [-0.12, 0, 0.1] },
      { geo: new THREE.BoxGeometry(0.12, 0.16, 0.12), mat: cream, pos: [-0.14, 0.08, 0.2] },
      { geo: new THREE.BoxGeometry(0.12, 0.16, 0.12), mat: cream, pos: [0.14, 0.08, 0.2] },
      { geo: new THREE.BoxGeometry(0.12, 0.16, 0.12), mat: cream, pos: [-0.14, 0.08, -0.2] },
      { geo: new THREE.BoxGeometry(0.12, 0.16, 0.12), mat: cream, pos: [0.14, 0.08, -0.2] },
    ])
  );
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.33), faceMat);
  face.position.set(0, 0.56, 0.485);
  body.add(face);

  const tail = new THREE.Group();
  tail.position.set(0, 0.44, -0.28);
  const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.09), ginger);
  tailMesh.position.set(0, 0.16, -0.05);
  tailMesh.rotation.x = -0.35;
  tail.add(tailMesh);
  body.add(tail);

  return {
    root,
    shatterColors: [0xdc7d2f, 0xfff0d4],
    height: 1.0,
    update: (_dt, time, opts) => {
      const mov = opts?.moving ? 1 : 0;
      body.position.y = Math.abs(Math.sin(time * (mov ? 11 : 2.6))) * (mov ? 0.12 : 0.03);
      tail.rotation.z = Math.sin(time * (mov ? 10 : 3.5)) * 0.42;
    },
  };
}

function buildPetOwl(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.42, 0.5, 0.38), mat: MATS.ivory, pos: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(0.14, 0.14, 0.14), mat: MATS.gold, pos: [-0.11, 0.12, 0.18] },
      { geo: new THREE.BoxGeometry(0.14, 0.14, 0.14), mat: MATS.gold, pos: [0.11, 0.12, 0.18] },
      { geo: new THREE.BoxGeometry(0.08, 0.08, 0.1), mat: MATS.cyanGlow, pos: [-0.11, 0.12, 0.22] },
      { geo: new THREE.BoxGeometry(0.08, 0.08, 0.1), mat: MATS.cyanGlow, pos: [0.11, 0.12, 0.22] },
      { geo: new THREE.BoxGeometry(0.08, 0.1, 0.12), mat: MATS.amberGlow, pos: [0, 0.02, 0.22] },
      // Mortarboard scholar cap
      { geo: new THREE.BoxGeometry(0.5, 0.05, 0.5), mat: MATS.navy, pos: [0, 0.3, 0] },
      { geo: new THREE.BoxGeometry(0.28, 0.1, 0.28), mat: MATS.navy, pos: [0, 0.26, 0] },
    ])
  );

  const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.26), MATS.parchment);
  lWing.position.set(0.22, 0.02, 0);
  const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.26), MATS.parchment);
  rWing.position.set(-0.22, 0.02, 0);
  const lPivot = new THREE.Group();
  lPivot.position.set(0.2, 0.06, 0);
  lPivot.add(lWing);
  const rPivot = new THREE.Group();
  rPivot.position.set(-0.2, 0.06, 0);
  rPivot.add(rWing);
  body.add(lPivot, rPivot);

  return {
    root,
    shatterColors: [0xf4ead2, 0x38bdf8],
    height: 1.5,
    update: (_dt, time) => {
      body.position.y = 1.05 + Math.sin(time * 4.5) * 0.14;
      const flap = Math.sin(time * 12) * 0.52;
      lPivot.rotation.z = flap;
      rPivot.rotation.z = -flap;
    },
  };
}

function buildPetPlane(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.1;
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.14, 0.18, 0.78), mat: MATS.ivory, pos: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(0.92, 0.05, 0.38), mat: MATS.parchment, pos: [0, 0.04, -0.05] },
      { geo: new THREE.BoxGeometry(0.52, 0.05, 0.26), mat: MATS.gold, pos: [0, 0.05, 0.22] },
      { geo: new THREE.BoxGeometry(0.06, 0.24, 0.22), mat: MATS.amberGlow, pos: [0, 0.12, -0.28] },
    ])
  );
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.05), MATS.gold);
  prop.position.set(0, 0.02, 0.42);
  body.add(prop);

  return {
    root,
    shatterColors: [0xfde047, 0xf4ead2],
    height: 1.45,
    update: (_dt, time) => {
      body.position.y = 1.12 + Math.sin(time * 5.2) * 0.12;
      body.rotation.z = Math.sin(time * 3.1) * 0.22;
      prop.rotation.z = time * 24;
    },
  };
}

// ==================== 3. ALL 9 DUNGEON MONSTERS ====================

function buildFlaskImp(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const impSkin = new THREE.MeshStandardMaterial({ color: 0x423257, roughness: 0.82 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x946b45, roughness: 0.9 });
  const faceMat = makeMaterialFromGrid(
    'voxel_imp_face',
    [
      'dmmmmmmh',
      'mmhhhhmm',
      'mkkmmkkm',
      'kYykkyYk',
      'mkkmmkkm',
      'mmhmmmhm',
      'mkwkwkwm',
      'ddmmmmdd',
    ],
    { d: '#281d36', m: '#423257', h: '#5d4978', y: '#ffef7a', Y: '#f59e0b', w: '#ffffff', k: '#1a1026' }
  );

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.56, 0.56, 0.56), mat: MATS.glass, pos: [0, 0.52, 0] },
      { geo: new THREE.BoxGeometry(0.42, 0.4, 0.42), mat: MATS.greenGlow, pos: [0, 0.48, 0] },
      { geo: new THREE.BoxGeometry(0.32, 0.14, 0.32), mat: MATS.gold, pos: [0, 0.85, 0] },
      { geo: new THREE.BoxGeometry(0.48, 0.46, 0.48), mat: impSkin, pos: [0, 1.15, 0] },
      { geo: new THREE.BoxGeometry(0.26, 0.24, 0.26), mat: corkMat, pos: [0, 1.5, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.28, 0.16), mat: impSkin, pos: [-0.2, 0.14, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.28, 0.16), mat: impSkin, pos: [0.2, 0.14, 0] },
      { geo: new THREE.BoxGeometry(0.15, 0.38, 0.15), mat: impSkin, pos: [-0.36, 0.72, 0.08], rot: [-0.4, 0, 0.2] },
      { geo: new THREE.BoxGeometry(0.15, 0.38, 0.15), mat: impSkin, pos: [0.36, 0.72, 0.08], rot: [-0.4, 0, -0.2] },
    ])
  );
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.44), faceMat);
  face.position.set(0, 1.15, 0.245);
  body.add(face);

  return {
    root,
    shatterColors: [0x4ade80, 0x423257, 0xd4a246, 0x946b45],
    height: 1.7,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = Math.abs(Math.sin(time * 7.5)) * 0.14;
      body.rotation.z = Math.sin(time * 7.5) * 0.1;
    },
  };
}

function buildOrigami(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.72;
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.OctahedronGeometry(0.32, 0), mat: MATS.ivory, pos: [0, 0, 0.06], scale: [0.85, 0.7, 1.4] },
      { geo: new THREE.BoxGeometry(0.14, 0.14, 0.22), mat: MATS.crimson, pos: [0, 0.12, 0.42] },
      { geo: new THREE.BoxGeometry(0.08, 0.08, 0.06), mat: MATS.amberGlow, pos: [-0.08, 0.12, 0.5] },
      { geo: new THREE.BoxGeometry(0.08, 0.08, 0.06), mat: MATS.amberGlow, pos: [0.08, 0.12, 0.5] },
    ])
  );

  const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.42), MATS.parchment);
  lWing.position.x = 0.34;
  const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.42), MATS.parchment);
  rWing.position.x = -0.34;
  const lP = new THREE.Group();
  lP.position.set(0.18, 0.06, 0);
  lP.add(lWing);
  const rP = new THREE.Group();
  rP.position.set(-0.18, 0.06, 0);
  rP.add(rWing);
  body.add(lP, rP);

  return {
    root,
    shatterColors: [0xf4ead2, 0xd4a246, 0x9b2226],
    height: 1.25,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = 0.72 + Math.sin(time * 6.5) * 0.16;
      const flap = Math.sin(time * 14) * 0.6;
      lP.rotation.z = flap;
      rP.rotation.z = -flap;
    },
  };
}

function buildInkSlime(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const outer = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 0.92), MATS.slimeOuter);
  outer.position.y = 0.41;
  outer.castShadow = true;
  const inner = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.5, 0.44, 0.5), mat: MATS.violetGlow, pos: [0, 0.4, 0] },
    { geo: new THREE.BoxGeometry(0.14, 0.14, 0.08), mat: MATS.whiteGlow, pos: [-0.2, 0.52, 0.45] },
    { geo: new THREE.BoxGeometry(0.14, 0.14, 0.08), mat: MATS.whiteGlow, pos: [0.2, 0.52, 0.45] },
  ]);
  body.add(outer, inner);

  return {
    root,
    shatterColors: [0x6366f1, 0xa855f7, 0x1e1b4b],
    height: 1.1,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      const bounce = Math.abs(Math.sin(time * 5.2));
      body.position.y = bounce * 0.24;
      body.scale.set(1.08 - bounce * 0.16, 0.86 + bounce * 0.28, 1.08 - bounce * 0.16);
    },
  };
}

function buildTypeGolem(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.05, 0.82, 0.88), mat: MATS.darkIron, pos: [0, 0.88, 0] },
      { geo: new THREE.BoxGeometry(0.9, 0.26, 0.44), mat: MATS.ivory, pos: [0, 0.72, 0.46], rot: [0.35, 0, 0] },
      { geo: new THREE.BoxGeometry(0.84, 0.16, 0.16), mat: MATS.gold, pos: [0, 1.38, -0.06] },
      { geo: new THREE.BoxGeometry(0.62, 0.44, 0.08), mat: MATS.parchment, pos: [0, 1.62, -0.14], rot: [-0.2, 0, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.12, 0.12), mat: MATS.amberGlow, pos: [-0.24, 1.08, 0.44] },
      { geo: new THREE.BoxGeometry(0.16, 0.12, 0.12), mat: MATS.amberGlow, pos: [0.24, 1.08, 0.44] },
      { geo: new THREE.BoxGeometry(0.28, 0.48, 0.34), mat: MATS.iron, pos: [-0.32, 0.24, 0] },
      { geo: new THREE.BoxGeometry(0.28, 0.48, 0.34), mat: MATS.iron, pos: [0.32, 0.24, 0] },
      { geo: new THREE.BoxGeometry(0.28, 0.72, 0.32), mat: MATS.copper, pos: [-0.72, 0.82, 0.1] },
      { geo: new THREE.BoxGeometry(0.28, 0.72, 0.32), mat: MATS.copper, pos: [0.72, 0.82, 0.1] },
    ])
  );

  return {
    root,
    shatterColors: [0x4d5666, 0xc9733c, 0xf4ead2],
    height: 1.9,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = Math.abs(Math.sin(time * 5.8)) * 0.08;
      body.rotation.z = Math.sin(time * 5.8) * 0.07;
    },
  };
}

function buildCoilSentinel(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.CylinderGeometry(0.44, 0.56, 0.4, 8), mat: MATS.darkIron, pos: [0, 0.24, 0] },
      { geo: new THREE.CylinderGeometry(0.24, 0.3, 1.15, 8), mat: MATS.copper, pos: [0, 0.92, 0] },
      { geo: new THREE.OctahedronGeometry(0.28, 0), mat: MATS.violetGlow, pos: [0, 1.72, 0] },
    ])
  );
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 6, 16), MATS.violetGlow);
  ring1.position.y = 0.82;
  ring1.rotation.x = Math.PI * 0.5;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 6, 16), MATS.cyanGlow);
  ring2.position.y = 1.24;
  ring2.rotation.x = Math.PI * 0.5;
  body.add(ring1, ring2);

  return {
    root,
    shatterColors: [0xc084fc, 0xc9733c, 0x38bdf8],
    height: 2.0,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = Math.sin(time * 4.2) * 0.1;
      ring1.rotation.z = time * 3.2;
      ring2.rotation.z = -time * 4.4;
      ring2.rotation.x = Math.PI * 0.5 + Math.sin(time * 3.5) * 0.28;
    },
  };
}

function buildCondenser(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.2, 0.6, 0.2), mat: MATS.darkIron, pos: [-0.36, 0.3, -0.22], rot: [0, 0, -0.2] },
      { geo: new THREE.BoxGeometry(0.2, 0.6, 0.2), mat: MATS.darkIron, pos: [0.36, 0.3, -0.22], rot: [0, 0, 0.2] },
      { geo: new THREE.BoxGeometry(0.2, 0.6, 0.2), mat: MATS.darkIron, pos: [0, 0.3, 0.38], rot: [-0.2, 0, 0] },
      { geo: new THREE.CylinderGeometry(0.42, 0.42, 0.92, 8), mat: MATS.glass, pos: [0, 0.95, 0] },
      { geo: new THREE.CylinderGeometry(0.32, 0.32, 0.72, 8), mat: MATS.greenGlow, pos: [0, 0.92, 0] },
      { geo: new THREE.CylinderGeometry(0.48, 0.48, 0.16, 8), mat: MATS.copper, pos: [0, 1.44, 0] },
      { geo: new THREE.CylinderGeometry(0.14, 0.18, 0.45, 6), mat: MATS.gold, pos: [0, 1.05, 0.45], rot: [Math.PI * 0.5, 0, 0] },
    ])
  );

  return {
    root,
    shatterColors: [0x34d399, 0xc9733c, 0x4d5666],
    height: 1.7,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      const s = 1 + Math.sin(time * 5.2) * 0.05;
      body.scale.set(s, 1 / s, s);
    },
  };
}

function buildBallTurret(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.86, 0.42, 0.86), mat: MATS.crimson, pos: [0, 0.44, 0] },
      { geo: new THREE.BoxGeometry(0.68, 0.5, 0.68), mat: MATS.iron, pos: [0, 0.9, -0.04] },
      { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.16, 8), mat: MATS.darkIron, pos: [-0.48, 0.24, 0], rot: [0, 0, Math.PI * 0.5] },
      { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.16, 8), mat: MATS.darkIron, pos: [0.48, 0.24, 0], rot: [0, 0, Math.PI * 0.5] },
      { geo: new THREE.CylinderGeometry(0.2, 0.24, 0.68, 8), mat: MATS.gold, pos: [0, 0.94, 0.46], rot: [Math.PI * 0.5, 0, 0] },
      { geo: new THREE.SphereGeometry(0.18, 8, 6), mat: MATS.amberGlow, pos: [0, 1.32, 0] },
    ])
  );

  return {
    root,
    shatterColors: [0x9b2226, 0xfacc15, 0x4d5666],
    height: 1.55,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = Math.abs(Math.sin(time * 8.5)) * 0.06;
    },
  };
}

function buildDumbbellGolem(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.1, 0.9, 0.72), mat: MATS.darkIron, pos: [0, 1.15, 0] },
      { geo: new THREE.OctahedronGeometry(0.24, 0), mat: MATS.redGlow, pos: [0, 1.18, 0.38] },
      { geo: new THREE.BoxGeometry(0.56, 0.46, 0.52), mat: MATS.iron, pos: [0, 1.82, 0] },
      { geo: new THREE.BoxGeometry(0.42, 0.1, 0.08), mat: MATS.amberGlow, pos: [0, 1.84, 0.27] },
      { geo: new THREE.BoxGeometry(0.32, 0.68, 0.36), mat: MATS.darkIron, pos: [-0.34, 0.34, 0] },
      { geo: new THREE.BoxGeometry(0.32, 0.68, 0.36), mat: MATS.darkIron, pos: [0.34, 0.34, 0] },
      // Giant weighted dumbbell fists!
      { geo: new THREE.BoxGeometry(0.34, 0.9, 0.34), mat: MATS.iron, pos: [-0.82, 1.0, 0.14] },
      { geo: new THREE.BoxGeometry(0.34, 0.9, 0.34), mat: MATS.iron, pos: [0.82, 1.0, 0.14] },
      { geo: new THREE.CylinderGeometry(0.38, 0.38, 0.22, 8), mat: MATS.gold, pos: [-0.82, 0.54, 0.14] },
      { geo: new THREE.CylinderGeometry(0.38, 0.38, 0.22, 8), mat: MATS.gold, pos: [0.82, 0.54, 0.14] },
    ])
  );

  return {
    root,
    shatterColors: [0x2a2f3a, 0xf97316, 0xefc654],
    height: 2.2,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = Math.abs(Math.sin(time * 5.0)) * 0.12;
      body.rotation.z = Math.sin(time * 5.0) * 0.08;
    },
  };
}

function buildHourglassWraith(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.45;
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.74, 1.12, 0.58), mat: MATS.plum, pos: [0, 0.68, 0] },
      { geo: new THREE.BoxGeometry(0.62, 0.58, 0.62), mat: MATS.navy, pos: [0, 1.48, 0.04] },
      { geo: new THREE.BoxGeometry(0.14, 0.1, 0.08), mat: MATS.amberGlow, pos: [-0.14, 1.48, 0.34] },
      { geo: new THREE.BoxGeometry(0.14, 0.1, 0.08), mat: MATS.amberGlow, pos: [0.14, 1.48, 0.34] },
    ])
  );
  const hg = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.4, 0.08, 0.4), mat: MATS.gold, pos: [0, 0.36, 0] },
    { geo: new THREE.BoxGeometry(0.4, 0.08, 0.4), mat: MATS.gold, pos: [0, -0.36, 0] },
    { geo: new THREE.ConeGeometry(0.18, 0.34, 6), mat: MATS.amberGlow, pos: [0, -0.17, 0] },
    { geo: new THREE.ConeGeometry(0.18, 0.34, 6), mat: MATS.amberGlow, pos: [0, 0.17, 0], rot: [Math.PI, 0, 0] },
  ]);
  hg.position.set(0, 0.9, 0.58);
  body.add(hg);

  return {
    root,
    shatterColors: [0xfde047, 0x4c1d4d, 0x818cf8],
    height: 2.25,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time) => {
      body.position.y = 0.45 + Math.sin(time * 3.8) * 0.18;
      hg.rotation.y = time * 2.1;
      hg.rotation.z = Math.sin(time * 2.6) * 0.25;
    },
  };
}

// ==================== 4. FOUR MONUMENTAL CHAPTER BOSSES ====================

function buildBossGrimoire(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.65;
  root.add(body);

  const lCover = new THREE.Group();
  lCover.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.55, 2.15, 0.22), mat: MATS.navy, pos: [0.78, 0, 0] },
      { geo: new THREE.BoxGeometry(1.62, 0.22, 0.28), mat: MATS.gold, pos: [0.78, 1.0, 0] },
      { geo: new THREE.BoxGeometry(1.62, 0.22, 0.28), mat: MATS.gold, pos: [0.78, -1.0, 0] },
      { geo: new THREE.BoxGeometry(1.38, 1.9, 0.16), mat: MATS.parchment, pos: [0.72, 0, 0.14] },
    ])
  );
  const rCover = new THREE.Group();
  rCover.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.55, 2.15, 0.22), mat: MATS.navy, pos: [-0.78, 0, 0] },
      { geo: new THREE.BoxGeometry(1.62, 0.22, 0.28), mat: MATS.gold, pos: [-0.78, 1.0, 0] },
      { geo: new THREE.BoxGeometry(1.62, 0.22, 0.28), mat: MATS.gold, pos: [-0.78, -1.0, 0] },
      { geo: new THREE.BoxGeometry(1.38, 1.9, 0.16), mat: MATS.parchment, pos: [-0.72, 0, 0.14] },
    ])
  );
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.2, 0.34), MATS.gold);
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), MATS.cyanGlow);
  eye.position.set(0, 0.08, 0.55);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 6, 24), MATS.cyanGlow);
  ring.position.z = 0.2;

  body.add(spine, lCover, rCover, eye, ring);
  return {
    root,
    shatterColors: [0x38bdf8, 0xf7c954, 0x1f3261, 0xf4ead2],
    height: 3.4,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time, opts) => {
      const stag = opts?.staggered ? 1 : 0;
      body.position.y = (stag ? 1.15 : 1.75) + Math.sin(time * 2.8) * 0.22;
      const open = stag ? 0.95 : 0.45 + Math.sin(time * 4.2) * 0.24;
      lCover.rotation.y = -open;
      rCover.rotation.y = open;
      eye.rotation.y = time * 2.2;
      ring.rotation.z = time * (stag ? 0.3 : 1.5);
    },
  };
}

function buildBossReactor(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.CylinderGeometry(1.05, 1.18, 1.95, 8), mat: MATS.darkIron, pos: [0, 1.75, 0] },
      { geo: new THREE.CylinderGeometry(0.76, 0.76, 1.55, 8), mat: MATS.greenGlow, pos: [0, 1.75, 0.32] },
      { geo: new THREE.CylinderGeometry(1.22, 1.22, 0.24, 8), mat: MATS.copper, pos: [0, 2.75, 0] },
      { geo: new THREE.CylinderGeometry(1.22, 1.22, 0.24, 8), mat: MATS.copper, pos: [0, 0.82, 0] },
      { geo: new THREE.BoxGeometry(0.86, 0.72, 0.86), mat: MATS.iron, pos: [0, 3.12, 0] },
      { geo: new THREE.BoxGeometry(0.68, 0.16, 0.12), mat: MATS.greenGlow, pos: [0, 3.16, 0.44] },
      // Twin smokestacks
      { geo: new THREE.CylinderGeometry(0.22, 0.28, 0.95, 6), mat: MATS.copper, pos: [-0.85, 3.25, -0.45] },
      { geo: new THREE.CylinderGeometry(0.22, 0.28, 0.95, 6), mat: MATS.copper, pos: [0.85, 3.25, -0.45] },
      // Heavy piston legs
      { geo: new THREE.BoxGeometry(0.55, 0.9, 0.6), mat: MATS.darkIron, pos: [-0.62, 0.45, 0] },
      { geo: new THREE.BoxGeometry(0.55, 0.9, 0.6), mat: MATS.darkIron, pos: [0.62, 0.45, 0] },
    ])
  );
  const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.55, 0.65), MATS.copper);
  lArm.position.set(1.42, 1.75, 0.15);
  const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.55, 0.65), MATS.copper);
  rArm.position.set(-1.42, 1.75, 0.15);
  body.add(lArm, rArm);

  return {
    root,
    shatterColors: [0x34d399, 0xc9733c, 0x2a2f3a, 0x4ade80],
    height: 3.75,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time, opts) => {
      const stag = opts?.staggered ? 1 : 0;
      body.position.y = Math.abs(Math.sin(time * 4.2)) * (stag ? 0.03 : 0.14);
      body.rotation.x = stag ? 0.22 : 0;
      lArm.rotation.x = Math.sin(time * 4.2) * 0.45;
      rArm.rotation.x = -Math.sin(time * 4.2) * 0.45;
    },
  };
}

function buildBossCoach(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.7, 1.5, 1.05), mat: MATS.crimson, pos: [0, 1.85, 0] },
      { geo: new THREE.BoxGeometry(1.86, 0.32, 1.15), mat: MATS.gold, pos: [0, 2.52, 0] },
      { geo: new THREE.OctahedronGeometry(0.36, 0), mat: MATS.amberGlow, pos: [0, 1.92, 0.56] },
      { geo: new THREE.BoxGeometry(0.86, 0.82, 0.86), mat: MATS.darkIron, pos: [0, 3.05, 0] },
      { geo: new THREE.BoxGeometry(0.94, 0.2, 0.94), mat: MATS.gold, pos: [0, 3.5, 0] },
      { geo: new THREE.BoxGeometry(0.68, 0.16, 0.12), mat: MATS.redGlow, pos: [0, 3.06, 0.45] },
      { geo: new THREE.BoxGeometry(0.54, 1.1, 0.58), mat: MATS.darkIron, pos: [-0.52, 0.55, 0] },
      { geo: new THREE.BoxGeometry(0.54, 1.1, 0.58), mat: MATS.darkIron, pos: [0.52, 0.55, 0] },
    ])
  );
  // Colossal barbell carried across shoulders/arms
  const barbell = buildMergedSculpt([
    { geo: new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), mat: MATS.gold, pos: [0, 0, 0], rot: [0, 0, Math.PI * 0.5] },
    { geo: new THREE.CylinderGeometry(0.55, 0.55, 0.32, 8), mat: MATS.darkIron, pos: [-1.55, 0, 0], rot: [0, 0, Math.PI * 0.5] },
    { geo: new THREE.CylinderGeometry(0.55, 0.55, 0.32, 8), mat: MATS.darkIron, pos: [1.55, 0, 0], rot: [0, 0, Math.PI * 0.5] },
    { geo: new THREE.CylinderGeometry(0.42, 0.42, 0.42, 8), mat: MATS.amberGlow, pos: [-1.72, 0, 0], rot: [0, 0, Math.PI * 0.5] },
    { geo: new THREE.CylinderGeometry(0.42, 0.42, 0.42, 8), mat: MATS.amberGlow, pos: [1.72, 0, 0], rot: [0, 0, Math.PI * 0.5] },
  ]);
  barbell.position.set(0, 1.75, 0.85);
  body.add(barbell);

  return {
    root,
    shatterColors: [0xf97316, 0x9b2226, 0xefc654, 0x2a2f3a],
    height: 3.7,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time, opts) => {
      const stag = opts?.staggered ? 1 : 0;
      body.position.y = Math.abs(Math.sin(time * 5.2)) * (stag ? 0.04 : 0.18);
      barbell.position.y = (stag ? 1.15 : 1.85) + Math.sin(time * 5.2) * 0.25;
      barbell.rotation.z = Math.sin(time * 2.6) * 0.16;
    },
  };
}

function buildBossClock(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.95;
  root.add(body);

  body.add(
    buildMergedSculpt([
      { geo: new THREE.CylinderGeometry(1.38, 1.38, 0.42, 12), mat: MATS.plum, pos: [0, 0, 0], rot: [Math.PI * 0.5, 0, 0] },
      { geo: new THREE.CylinderGeometry(1.12, 1.12, 0.46, 12), mat: MATS.ivory, pos: [0, 0, 0.02], rot: [Math.PI * 0.5, 0, 0] },
      { geo: new THREE.BoxGeometry(0.44, 0.72, 0.42), mat: MATS.gold, pos: [0, 1.65, 0] },
      { geo: new THREE.OctahedronGeometry(0.32, 0), mat: MATS.amberGlow, pos: [0, 2.15, 0] },
      { geo: new THREE.BoxGeometry(0.28, 1.1, 0.28), mat: MATS.gold, pos: [0, -1.65, 0] },
      { geo: new THREE.OctahedronGeometry(0.38, 0), mat: MATS.amberGlow, pos: [0, -2.1, 0] },
    ])
  );
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.12), MATS.darkIron);
  hourHand.position.set(0, 0.22, 0.3);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.12, 0.12), MATS.crimson);
  minHand.position.set(0, 0.34, 0.34);
  const hourPivot = new THREE.Group();
  hourPivot.add(hourHand);
  const minPivot = new THREE.Group();
  minPivot.add(minHand);

  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.09, 6, 28), MATS.gold);
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.06, 6, 24), MATS.amberGlow);
  body.add(hourPivot, minPivot, haloOuter, haloInner);

  return {
    root,
    shatterColors: [0xfde047, 0x4c1d4d, 0xefc654, 0x38bdf8],
    height: 4.15,
    setHitFlash: attachHitFlashSupport(body),
    update: (_dt, time, opts) => {
      const stag = opts?.staggered ? 1 : 0;
      body.position.y = (stag ? 1.45 : 2.05) + Math.sin(time * 2.5) * 0.2;
      hourPivot.rotation.z = -time * (stag ? 0.2 : 0.8);
      minPivot.rotation.z = -time * (stag ? 0.5 : 3.2);
      haloOuter.rotation.z = time * 0.9;
      haloInner.rotation.z = -time * 1.45;
      haloInner.rotation.y = Math.sin(time * 1.2) * 0.35;
    },
  };
}

// ==================== 5. INTERACTIVE PROPS & TOWN SET-DRESSING ====================

function buildCrate(): VoxelRigHandle {
  const root = new THREE.Group();
  const mat = createCrateMaterial();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.84), mat);
  box.position.y = 0.42;
  box.castShadow = true;
  box.receiveShadow = true;
  root.add(box);
  return {
    root,
    shatterColors: [0x6e4526, 0x8f5d36, 0xc9973e],
    height: 0.95,
    setHitFlash: attachHitFlashSupport(root),
    update: () => {},
  };
}

function buildChest(): VoxelRigHandle {
  const root = new THREE.Group();
  const base = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.94, 0.48, 0.66), mat: MATS.wood, pos: [0, 0.24, 0] },
    { geo: new THREE.BoxGeometry(0.98, 0.1, 0.7), mat: MATS.gold, pos: [0, 0.06, 0] },
    { geo: new THREE.BoxGeometry(0.18, 0.22, 0.1), mat: MATS.amberGlow, pos: [0, 0.44, 0.35] },
  ]);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.48, -0.33);
  const lid = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.96, 0.26, 0.68), mat: MATS.wood, pos: [0, 0.13, 0.33] },
    { geo: new THREE.BoxGeometry(1.0, 0.09, 0.72), mat: MATS.gold, pos: [0, 0.24, 0.33] },
  ]);
  lidPivot.add(lid);
  root.add(base, lidPivot);

  return {
    root,
    shatterColors: [0xf7c954, 0x5c3921],
    height: 0.95,
    update: (_dt, time, opts) => {
      const target = opts?.opened ? -1.15 : 0;
      lidPivot.rotation.x += (target - lidPivot.rotation.x) * 0.15;
      if (!opts?.opened) {
        root.position.y = Math.abs(Math.sin(time * 3.2)) * 0.04;
      } else {
        root.position.y = 0;
      }
    },
  };
}

function buildShrine(): VoxelRigHandle {
  const root = new THREE.Group();
  root.add(
    buildMergedSculpt([
      { geo: new THREE.CylinderGeometry(0.7, 0.85, 0.26, 8), mat: MATS.stone, pos: [0, 0.13, 0] },
      { geo: new THREE.CylinderGeometry(0.32, 0.42, 0.78, 8), mat: MATS.darkStone, pos: [0, 0.62, 0] },
      { geo: new THREE.CylinderGeometry(0.56, 0.32, 0.24, 8), mat: MATS.gold, pos: [0, 1.06, 0] },
    ])
  );
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), MATS.greenGlow);
  crystal.position.y = 1.56;
  root.add(crystal);

  return {
    root,
    shatterColors: [0x4ade80, 0xf7c954],
    height: 2.0,
    update: (_dt, time, opts) => {
      crystal.visible = !opts?.used;
      crystal.rotation.y = time * 1.9;
      crystal.position.y = 1.55 + Math.sin(time * 3.4) * 0.12;
    },
  };
}

function buildLamp(): VoxelRigHandle {
  const root = new THREE.Group();
  root.add(
    buildMergedSculpt(
      [
        { geo: new THREE.BoxGeometry(0.32, 0.16, 0.32), mat: MATS.darkIron, pos: [0, 0.08, 0] },
        { geo: new THREE.BoxGeometry(0.12, 2.0, 0.12), mat: MATS.darkIron, pos: [0, 1.08, 0] },
        { geo: new THREE.BoxGeometry(0.42, 0.12, 0.42), mat: MATS.gold, pos: [0, 2.08, 0] },
        { geo: new THREE.BoxGeometry(0.3, 0.36, 0.3), mat: MATS.amberGlow, pos: [0, 2.3, 0] },
        { geo: new THREE.BoxGeometry(0.46, 0.1, 0.46), mat: MATS.darkIron, pos: [0, 2.52, 0] },
      ],
      { castShadow: false, receiveShadow: true }
    )
  );
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 16),
    new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  pool.rotation.x = -Math.PI * 0.5;
  pool.position.y = 0.03;
  root.add(pool);
  return { root, shatterColors: [0xffb347], height: 2.6, update: () => {} };
}

function buildDecorProp(key: string): VoxelRigHandle {
  const root = new THREE.Group();
  if (key === 'prop_bookshelf') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.1, 0.65), createBookshelfMaterial());
    m.position.y = 1.05;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return { root, shatterColors: [0x5c3924], height: 2.1, update: () => {} };
  }
  if (key === 'prop_banner') {
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.35, 0.08), MATS.crimson);
    cloth.position.y = 1.65;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.14), MATS.gold);
    bar.position.y = 2.34;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), MATS.gold);
    crest.position.set(0, 1.75, 0.06);
    root.add(cloth, bar, crest);
    return {
      root,
      shatterColors: [0x9b2226, 0xd4a246],
      height: 2.4,
      update: (_dt, time) => {
        cloth.rotation.x = Math.sin(time * 2.5 + root.position.x) * 0.07;
      },
    };
  }
  if (key === 'prop_forge_hearth') {
    root.add(
      buildMergedSculpt([
        { geo: new THREE.BoxGeometry(1.45, 1.35, 1.05), mat: MATS.darkStone, pos: [0, 0.68, 0] },
        { geo: new THREE.BoxGeometry(0.85, 0.5, 0.65), mat: MATS.redGlow, pos: [0, 0.55, 0.25] },
        { geo: new THREE.BoxGeometry(0.68, 1.25, 0.68), mat: MATS.stone, pos: [0, 1.9, -0.1] },
        { geo: new THREE.BoxGeometry(0.86, 0.18, 0.86), mat: MATS.darkIron, pos: [0, 2.55, -0.1] },
      ])
    );
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), MATS.amberGlow);
    ember.position.set(0, 0.72, 0.32);
    root.add(ember);
    return {
      root,
      shatterColors: [0xff6b35, 0x3b3540],
      height: 2.6,
      update: (_dt, time) => {
        const s = 0.85 + Math.sin(time * 11) * 0.22;
        ember.scale.set(s, s * 1.25, s);
      },
    };
  }
  if (key === 'prop_weapon_rack') {
    root.add(
      buildMergedSculpt([
        { geo: new THREE.BoxGeometry(1.4, 0.16, 0.55), mat: MATS.wood, pos: [0, 0.08, 0] },
        { geo: new THREE.BoxGeometry(0.14, 1.5, 0.14), mat: MATS.darkWood, pos: [-0.56, 0.82, 0] },
        { geo: new THREE.BoxGeometry(0.14, 1.5, 0.14), mat: MATS.darkWood, pos: [0.56, 0.82, 0] },
        { geo: new THREE.BoxGeometry(1.26, 0.14, 0.12), mat: MATS.gold, pos: [0, 1.22, 0] },
        // Displayed glowing swords
        { geo: new THREE.BoxGeometry(0.1, 1.15, 0.06), mat: MATS.cyanGlow, pos: [-0.26, 0.82, 0.1] },
        { geo: new THREE.BoxGeometry(0.1, 1.15, 0.06), mat: MATS.amberGlow, pos: [0.24, 0.82, 0.1] },
      ])
    );
    return { root, shatterColors: [0x5c3921, 0x38bdf8], height: 1.6, update: () => {} };
  }
  // prop_stall
  root.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.5, 0.76, 0.86), mat: MATS.wood, pos: [0, 0.38, 0] },
      { geo: new THREE.BoxGeometry(0.12, 1.65, 0.12), mat: MATS.darkWood, pos: [-0.66, 1.2, -0.32] },
      { geo: new THREE.BoxGeometry(0.12, 1.65, 0.12), mat: MATS.darkWood, pos: [0.66, 1.2, -0.32] },
      { geo: new THREE.BoxGeometry(1.68, 0.22, 1.05), mat: MATS.emerald, pos: [0, 2.02, 0], rot: [0.16, 0, 0] },
      { geo: new THREE.BoxGeometry(0.2, 0.28, 0.2), mat: MATS.redGlow, pos: [-0.36, 0.9, 0.12] },
      { geo: new THREE.BoxGeometry(0.2, 0.28, 0.2), mat: MATS.greenGlow, pos: [0.02, 0.9, 0.12] },
      { geo: new THREE.BoxGeometry(0.2, 0.28, 0.2), mat: MATS.cyanGlow, pos: [0.38, 0.9, 0.12] },
    ])
  );
  return { root, shatterColors: [0x1e6b4f, 0x5c3921], height: 2.15, update: () => {} };
}

function buildBookshelfGuard(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const shelfMat = createBookshelfMaterial();
  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.18, 1.48, 0.72), mat: shelfMat, pos: [0, 1.18, 0] },
      { geo: new THREE.BoxGeometry(1.26, 0.16, 0.8), mat: MATS.darkWood, pos: [0, 1.95, 0] },
      { geo: new THREE.BoxGeometry(1.26, 0.16, 0.8), mat: MATS.darkWood, pos: [0, 0.44, 0] },
      { geo: new THREE.BoxGeometry(0.42, 0.32, 0.42), mat: MATS.iron, pos: [-0.72, 1.56, 0] },
      { geo: new THREE.BoxGeometry(0.42, 0.32, 0.42), mat: MATS.iron, pos: [0.72, 1.56, 0] },
      { geo: new THREE.BoxGeometry(0.18, 0.14, 0.08), mat: MATS.amberGlow, pos: [-0.22, 1.66, 0.38] },
      { geo: new THREE.BoxGeometry(0.18, 0.14, 0.08), mat: MATS.amberGlow, pos: [0.22, 1.66, 0.38] },
      { geo: new THREE.BoxGeometry(0.32, 0.48, 0.36), mat: MATS.darkWood, pos: [-0.32, 0.24, 0] },
      { geo: new THREE.BoxGeometry(0.32, 0.48, 0.36), mat: MATS.darkWood, pos: [0.32, 0.24, 0] },
    ])
  );
  const leftArm = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.34, 0.88, 0.34), mat: MATS.wood, pos: [0, -0.35, 0] },
    { geo: new THREE.BoxGeometry(0.42, 0.34, 0.42), mat: MATS.gold, pos: [0, -0.78, 0.05] },
  ]);
  leftArm.position.set(-0.78, 1.42, 0.06);
  const rightArm = leftArm.clone();
  rightArm.position.set(0.78, 1.42, 0.06);
  body.add(leftArm, rightArm);
  root.add(body);
  const setHitFlash = attachHitFlashSupport(root);
  return {
    root,
    shatterColors: [0x5c3921, 0xf97316, 0xefc654],
    height: 2.25,
    setHitFlash,
    update: (_dt, time, opts) => {
      const stag = opts?.staggered;
      body.position.y = stag ? -0.1 : Math.abs(Math.sin(time * 4.2)) * 0.09;
      leftArm.rotation.x = Math.sin(time * 4.2) * 0.45;
      rightArm.rotation.x = -Math.sin(time * 4.2) * 0.45;
    },
  };
}

function buildMiniBossCatalog(): VoxelRigHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(0.92, 1.38, 0.62), mat: MATS.navy, pos: [0, 1.22, 0] },
      { geo: new THREE.BoxGeometry(0.98, 0.16, 0.68), mat: MATS.gold, pos: [0, 1.85, 0] },
      { geo: new THREE.BoxGeometry(0.24, 1.15, 0.66), mat: MATS.crimson, pos: [0, 1.24, 0.02] },
      { geo: new THREE.BoxGeometry(0.72, 0.72, 0.72), mat: MATS.ivory, pos: [0, 2.34, 0] },
      { geo: new THREE.BoxGeometry(1.06, 0.14, 1.06), mat: MATS.navy, pos: [0, 2.74, 0] },
      { geo: new THREE.BoxGeometry(0.68, 0.48, 0.68), mat: MATS.navy, pos: [0, 3.02, -0.05] },
      { geo: new THREE.BoxGeometry(0.22, 0.22, 0.1), mat: MATS.cyanGlow, pos: [0.16, 2.36, 0.37] },
      { geo: new THREE.BoxGeometry(0.18, 0.12, 0.08), mat: MATS.amberGlow, pos: [-0.16, 2.36, 0.36] },
    ])
  );
  const cardsRing = new THREE.Group();
  cardsRing.position.set(0, 1.55, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.04), i % 2 === 0 ? MATS.parchment : MATS.gold);
    card.position.set(Math.cos(a) * 1.05, Math.sin(i * 1.4) * 0.14, Math.sin(a) * 1.05);
    card.rotation.y = -a + Math.PI * 0.5;
    cardsRing.add(card);
  }
  root.add(body, cardsRing);
  const setHitFlash = attachHitFlashSupport(root);
  return {
    root,
    shatterColors: [0x1f3261, 0xefc654, 0x38bdf8],
    height: 3.3,
    setHitFlash,
    update: (_dt, time, opts) => {
      body.position.y = opts?.staggered ? -0.18 : 0.18 + Math.sin(time * 3.0) * 0.12;
      cardsRing.rotation.y = time * (opts?.staggered ? 0.5 : 2.2);
    },
  };
}

function buildLibraryStairs(): VoxelRigHandle {
  const root = new THREE.Group();
  root.add(
    buildMergedSculpt([
      { geo: new THREE.BoxGeometry(1.75, 0.24, 1.95), mat: MATS.stone, pos: [0, 0.12, 0] },
      { geo: new THREE.BoxGeometry(1.35, 0.18, 1.45), mat: MATS.darkStone, pos: [0.16, 0.06, 0] },
      { geo: new THREE.BoxGeometry(1.75, 0.72, 0.18), mat: MATS.wood, pos: [0, 0.42, -0.92] },
      { geo: new THREE.BoxGeometry(1.75, 0.72, 0.18), mat: MATS.wood, pos: [0, 0.42, 0.92] },
      { geo: new THREE.BoxGeometry(0.22, 1.15, 0.22), mat: MATS.gold, pos: [-0.78, 0.58, -0.92] },
      { geo: new THREE.BoxGeometry(0.22, 1.15, 0.22), mat: MATS.gold, pos: [-0.78, 0.58, 0.92] },
      { geo: new THREE.BoxGeometry(0.22, 1.45, 0.22), mat: MATS.gold, pos: [0.78, 0.72, -0.92] },
      { geo: new THREE.BoxGeometry(0.22, 1.45, 0.22), mat: MATS.gold, pos: [0.78, 0.72, 0.92] },
      { geo: new THREE.BoxGeometry(0.24, 0.24, 2.02), mat: MATS.gold, pos: [0.78, 1.48, 0] },
    ])
  );
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), MATS.cyanGlow);
  beacon.position.set(0, 1.25, 0);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.15, 24),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.06;
  root.add(beacon, ring);
  return {
    root,
    shatterColors: [0x67e8f9, 0xefc654],
    height: 1.8,
    update: (_dt, time, opts) => {
      const unlocked = Boolean(opts?.active);
      beacon.visible = unlocked;
      ring.visible = unlocked;
      if (unlocked) {
        beacon.position.y = 1.25 + Math.sin(time * 4) * 0.16;
        beacon.rotation.y = time * 2.2;
        ring.rotation.z = time * 1.1;
      }
    },
  };
}

function buildExtractAltar(): VoxelRigHandle {
  const root = new THREE.Group();
  root.add(
    buildMergedSculpt([
      { geo: new THREE.CylinderGeometry(0.82, 0.95, 0.22, 8), mat: MATS.darkStone, pos: [0, 0.11, 0] },
      { geo: new THREE.CylinderGeometry(0.45, 0.55, 0.75, 8), mat: MATS.stone, pos: [0, 0.56, 0] },
      { geo: new THREE.CylinderGeometry(0.58, 0.48, 0.14, 8), mat: MATS.gold, pos: [0, 0.98, 0] },
    ])
  );
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), MATS.amberGlow);
  crystal.position.set(0, 1.55, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 20), MATS.gold);
  ring.position.set(0, 1.55, 0);
  const floorHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.0, 1.22, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf6dc8d,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  floorHalo.rotation.x = -Math.PI * 0.5;
  floorHalo.position.y = 0.06;
  root.add(crystal, ring, floorHalo);
  return {
    root,
    shatterColors: [0xf6dc8d, 0x4ade80],
    height: 2.0,
    update: (_dt, time, opts) => {
      const active = Boolean(opts?.active);
      crystal.visible = active;
      ring.visible = active;
      floorHalo.visible = active;
      if (active) {
        crystal.position.y = 1.55 + Math.sin(time * 3.8) * 0.15;
        crystal.rotation.y = time * 2.4;
        ring.rotation.x = Math.PI * 0.35 + Math.sin(time * 2) * 0.2;
        ring.rotation.y = -time * 1.8;
      }
    },
  };
}

/**
 * Unified 3D Voxel Entity Factory for ALL NPCs, Pets, Monsters, Bosses, Portals, and Props.
 */
export function createVoxelEntityRig(spriteKey: string): VoxelRigHandle {
  switch (spriteKey) {
    case 'npc_mentor': {
      const book = buildMergedSculpt([
        { geo: new THREE.BoxGeometry(0.26, 0.05, 0.34), mat: MATS.parchment, pos: [-0.14, 0, 0], rot: [0, 0, 0.28] },
        { geo: new THREE.BoxGeometry(0.26, 0.05, 0.34), mat: MATS.parchment, pos: [0.14, 0, 0], rot: [0, 0, -0.28] },
        { geo: new THREE.OctahedronGeometry(0.09, 0), mat: MATS.cyanGlow, pos: [0, 0.14, 0] },
      ]);
      book.position.set(0.68, 0.85, 0.26);
      const mcSkin = cachedNpcSkins.get('npc_mentor');
      if (mcSkin) {
        const hat = buildMergedSculpt([
          { geo: new THREE.BoxGeometry(11.6 * U, 0.85 * U, 11.6 * U), mat: MATS.navy, pos: [0, 8.5 * U, 0] },
          { geo: new THREE.BoxGeometry(9.3 * U, 1.3 * U, 9.3 * U), mat: MATS.crimson, pos: [0, 9.4 * U, 0] },
          { geo: new THREE.BoxGeometry(6.8 * U, 3.0 * U, 6.8 * U), mat: MATS.navy, pos: [0, 11.4 * U, -0.3 * U], rot: [-0.14, 0, 0] },
          { geo: new THREE.BoxGeometry(3.8 * U, 2.6 * U, 3.8 * U), mat: MATS.navy, pos: [0, 13.7 * U, -1.1 * U], rot: [-0.34, 0, 0] },
        ]);
        return buildMcSkinHumanoidNpc(mcSkin, { headAddon: hat, floatingProp: book, shatterColors: [0x1e2e5c, 0xd9a53b] });
      }
      return buildHumanoidNpc({
        key: 'mentor',
        robeMat: MATS.navy,
        trimMat: MATS.gold,
        hairColor: '#dbe2f0',
        skinColor: '#e8c4a2',
        eyeColor: '#2563eb',
        beardColor: '#e2e8f0',
        extraParts: [
          { geo: new THREE.BoxGeometry(10 * U, 1.2 * U, 10 * U), mat: MATS.navy, pos: [0, 32.5 * U, 0] },
          { geo: new THREE.BoxGeometry(6.5 * U, 4.2 * U, 6.5 * U), mat: MATS.navy, pos: [0, 35.2 * U, -0.4 * U] },
          { geo: new THREE.BoxGeometry(1.5 * U, 1.5 * U, 0.5 * U), mat: MATS.gold, pos: [2 * U, 28.8 * U, 4.1 * U] },
        ],
        floatingProp: book,
      });
    }
    case 'npc_blacksmith': {
      const mcSkin = cachedNpcSkins.get('npc_blacksmith');
      if (mcSkin) {
        const hammer = buildMergedSculpt([
          { geo: new THREE.BoxGeometry(1.2 * U, 1.2 * U, 9.5 * U), mat: MATS.wood, pos: [0, 0, 3.2 * U] },
          { geo: new THREE.BoxGeometry(4.4 * U, 3.4 * U, 3.4 * U), mat: MATS.darkIron, pos: [0, 0, 8.2 * U] },
          { geo: new THREE.BoxGeometry(4.6 * U, 0.8 * U, 1.0 * U), mat: MATS.copper, pos: [0, 0, 8.2 * U] },
        ]);
        return buildMcSkinHumanoidNpc(mcSkin, { rightHandProp: hammer, shatterColors: [0x59321b, 0xd99438] });
      }
      return buildHumanoidNpc({
        key: 'blacksmith',
        robeMat: MATS.leather,
        trimMat: MATS.copper,
        hairColor: '#3b2416',
        skinColor: '#dfa882',
        eyeColor: '#9a3412',
        beardColor: '#422818',
        extraParts: [
          { geo: new THREE.BoxGeometry(8.8 * U, 1.8 * U, 8.8 * U), mat: MATS.copper, pos: [0, 31.2 * U, 0] },
          { geo: new THREE.BoxGeometry(2.2 * U, 2.2 * U, 1.2 * U), mat: MATS.amberGlow, pos: [-2 * U, 31.2 * U, 4.4 * U] },
          { geo: new THREE.BoxGeometry(2.2 * U, 2.2 * U, 1.2 * U), mat: MATS.amberGlow, pos: [2 * U, 31.2 * U, 4.4 * U] },
          { geo: new THREE.BoxGeometry(1.2 * U, 11 * U, 1.2 * U), mat: MATS.wood, pos: [-6.6 * U, 15 * U, 4.5 * U], rot: [0.9, 0, 0] },
          { geo: new THREE.BoxGeometry(4.2 * U, 3.2 * U, 5.2 * U), mat: MATS.darkIron, pos: [-6.6 * U, 18.2 * U, 8.6 * U] },
        ],
      });
    }
    case 'npc_merchant': {
      const mcSkin = cachedNpcSkins.get('npc_merchant');
      if (mcSkin) {
        const potion = buildMergedSculpt([
          { geo: new THREE.BoxGeometry(2.4 * U, 2.8 * U, 2.4 * U), mat: MATS.greenGlow, pos: [0, 0.6 * U, 1.8 * U] },
          { geo: new THREE.BoxGeometry(1.2 * U, 1.1 * U, 1.2 * U), mat: MATS.wood, pos: [0, 2.4 * U, 1.8 * U] },
        ]);
        return buildMcSkinHumanoidNpc(mcSkin, { leftHandProp: potion, shatterColors: [0x1d6b4a, 0x4ade80] });
      }
      return buildHumanoidNpc({
        key: 'merchant',
        robeMat: MATS.emerald,
        trimMat: MATS.gold,
        hairColor: '#b85e2a',
        skinColor: '#f5d2b3',
        eyeColor: '#15803d',
        extraParts: [
          { geo: new THREE.BoxGeometry(4.2 * U, 3.2 * U, 4.2 * U), mat: MATS.hairAmber, pos: [0, 33.4 * U, -2.0 * U] },
          { geo: new THREE.BoxGeometry(2.6 * U, 3.4 * U, 2.6 * U), mat: MATS.greenGlow, pos: [5.5 * U, 13.8 * U, 2.8 * U] },
        ],
      });
    }
    case 'npc_armorer': {
      const mcSkin = cachedNpcSkins.get('npc_armorer');
      if (mcSkin) {
        return buildMcSkinHumanoidNpc(mcSkin, { shatterColors: [0x4d1e4a, 0xdba73d] });
      }
      return buildHumanoidNpc({
        key: 'armorer',
        robeMat: MATS.plum,
        trimMat: MATS.gold,
        hairColor: '#262333',
        skinColor: '#e8c2a0',
        eyeColor: '#7c3aed',
        beardColor: '#262333',
        extraParts: [
          { geo: new THREE.BoxGeometry(5.2 * U, 2.2 * U, 5.4 * U), mat: MATS.iron, pos: [-6.2 * U, 23.6 * U, 0] },
          { geo: new THREE.BoxGeometry(5.2 * U, 2.2 * U, 5.4 * U), mat: MATS.iron, pos: [6.2 * U, 23.6 * U, 0] },
          { geo: new THREE.BoxGeometry(8.8 * U, 1.8 * U, 8.8 * U), mat: MATS.gold, pos: [0, 32.0 * U, 0] },
        ],
      });
    }
    case 'portal_dungeon':
      return buildPortalDungeon();
    case 'portal_tower':
      return buildPortalTower();
    case 'portal_blackhole':
      return buildPortalBlackhole();
    case 'pet_cat':
      return buildPetCat();
    case 'pet_owl':
      return buildPetOwl();
    case 'pet_plane':
      return buildPetPlane();
    case 'paper_imp':
    case 'origami':
      return buildOrigami();
    case 'ink_spitter':
    case 'ink_slime':
      return buildInkSlime();
    case 'bookshelf_guard':
      return buildBookshelfGuard();
    case 'mini_boss_catalog':
      return buildMiniBossCatalog();
    case 'prop_stairs':
      return buildLibraryStairs();
    case 'prop_extract_altar':
      return buildExtractAltar();
    case 'type_golem':
      return buildTypeGolem();
    case 'flask_imp':
      return buildFlaskImp();
    case 'coil_sentinel':
      return buildCoilSentinel();
    case 'condenser':
      return buildCondenser();
    case 'ball_turret':
      return buildBallTurret();
    case 'dumbbell_golem':
      return buildDumbbellGolem();
    case 'hourglass_wraith':
      return buildHourglassWraith();
    case 'boss_grimoire':
      return buildBossGrimoire();
    case 'boss_reactor':
      return buildBossReactor();
    case 'boss_coach':
      return buildBossCoach();
    case 'boss_clock':
      return buildBossClock();
    case 'crate':
      return buildCrate();
    case 'chest':
      return buildChest();
    case 'shrine':
      return buildShrine();
    case 'lamp':
      return buildLamp();
    default:
      return buildDecorProp(spriteKey);
  }
}
