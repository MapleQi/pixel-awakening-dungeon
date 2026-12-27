import * as THREE from 'three';
import { makeMaterialFromGrid, VOXEL_OUTFITS, VoxelOutfitId } from './voxelTextures';
import { buildMergedGlintShell, buildMergedSculpt, SculptPart } from './voxelOpt';

const U = 0.0625; // 1 Minecraft pixel = 1/16 world unit

interface FaceRect {
  x: number;
  y: number;
  w: number;
  h: number;
  flipX?: boolean;
  flipY?: boolean;
}

function applyUvRects(
  geo: THREE.BoxGeometry,
  rects: [FaceRect, FaceRect, FaceRect, FaceRect, FaceRect, FaceRect],
  texW: number,
  texH: number
): THREE.BoxGeometry {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const eps = 0.04;
  for (let face = 0; face < 6; face++) {
    const r = rects[face];
    let u0 = (r.x + eps) / texW;
    let u1 = (r.x + r.w - eps) / texW;
    let vTop = 1 - (r.y + eps) / texH;
    let vBot = 1 - (r.y + r.h - eps) / texH;
    if (r.flipX) [u0, u1] = [u1, u0];
    if (r.flipY) [vTop, vBot] = [vBot, vTop];
    const base = face * 4;
    uv.setXY(base + 0, u0, vTop);
    uv.setXY(base + 1, u1, vTop);
    uv.setXY(base + 2, u0, vBot);
    uv.setXY(base + 3, u1, vBot);
  }
  uv.needsUpdate = true;
  return geo;
}

export interface FittedArmorMaterials {
  armorShell: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  capeOuter: THREE.MeshStandardMaterial;
}

const fittedMatCache = new Map<VoxelOutfitId, FittedArmorMaterials>();

/**
 * Generates ONE unified 64x32 Minecraft-Armor-style Pixel Atlas (alpha-cutout V-collar,
 * open sleeve cuffs, thigh knee-pads, and snug boots) per outfit set.
 */
export function getFittedArmorMaterials(id: VoxelOutfitId): FittedArmorMaterials {
  const cached = fittedMatCache.get(id);
  if (cached) return cached;

  const t = VOXEL_OUTFITS[id];
  const isHeavyMetal = id === 'iron_guard' || id === 'librarian';
  const pal: Record<string, string | null> = {
    '.': null,
    d: t.clothDark,
    m: t.clothMid,
    h: t.clothHi,
    g: t.trimDark,
    G: t.trimHi,
    l: t.liningDark,
    L: t.liningHi,
    b: t.bootsDark,
    B: t.bootsMid,
    k: '#2a1b12',
    K: '#472e1e',
    w: '#fff7db',
    a: '#' + t.accentHex.toString(16).padStart(6, '0'),
  };

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 32);

  function paint(x0: number, y0: number, rows: string[]): void {
    for (let y = 0; y < rows.length; y++) {
      const line = rows[y];
      for (let x = 0; x < line.length; x++) {
        const col = pal[line[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    }
  }

  if (id === 'iron_guard') {
    paint(0, 0, [
      'GG....GG',
      'mGG..GGm',
      'mmhGGhmm',
      'mhhwwhhm',
      'mhmGGmhm',
      'dmmhhmmd',
      'dmmGGmmd',
      'kKkgGkKk',
      'dmGmmGmd',
      'dGG..GGd',
      '.d....d.',
      '........',
    ]);
  } else if (id === 'alchemist') {
    paint(0, 0, [
      'GG....GG',
      'mG....Gm',
      'mG.k..Gm',
      'mmG.k.mm',
      'mhmG.khm',
      'mmG.aKmm',
      'dmG..kmd',
      'kKkgGkKk',
      'dmG..Gmd',
      'dGG..GGd',
      'dd....dd',
      '........',
    ]);
  } else if (id === 'chronos') {
    paint(0, 0, [
      'GG....GG',
      'mGG..GGm',
      'mmG..Gmm',
      'mhmGGmhm',
      'mmGaaGmm',
      'dmGGGGmd',
      'dmmGGmmd',
      'kKkgGkKk',
      'dmGmmGmd',
      'dGG..GGd',
      'dG....Gd',
      '........',
    ]);
  } else {
    paint(0, 0, [
      'GG....GG',
      'mG....Gm',
      'mG....Gm',
      'mhG..Ghm',
      'mmG..Gmm',
      'mhG..Ghm',
      'dmG..Gmd',
      'kKkgGkKk',
      'dmG..Gmd',
      'dGG..GGd',
      'dd....dd',
      '........',
    ]);
  }

  paint(8, 0, [
    'dGGmmGGd',
    'dmhGGhmd',
    'dmmhhmmd',
    'dmmGGmmd',
    'dmhGGhmd',
    'dmmhhmmd',
    'dmmddmmd',
    'kKkKKkKk',
    'dmmmmmmh',
    'dmGmmGmd',
    'dGGddGGd',
    '........',
  ]);
  paint(16, 0, [
    'dGGd',
    'dmmh',
    'dmmh',
    'dmmm',
    'dmmm',
    'dmmd',
    'dmmd',
    'kKKk',
    'dmmm',
    'dmGm',
    'dGGd',
    '....',
  ]);
  paint(20, 0, ['GG....GG', 'mG....Gm', 'mG....Gm', 'dGGmmGGd']);
  paint(28, 0, ['gGGg', 'mhhm', 'mhmm', 'gGGg', 'dmmd', '....']);
  paint(32, 0, ['gGGg', 'GhhG', 'GmmG', 'gGGg']);
  paint(28, 6, ['....', 'gGGg', 'dmmd', 'gGGg', '....', '....']);
  paint(36, 0, ['gGGg', 'dmmd', '....', '....', '.GG.', 'gGGg']);
  paint(40, 0, ['gGGg', 'dmmd', '....', '....', '....', 'gGGg']);
  paint(44, 0, ['.aa.', 'gGGg', 'bBBb', 'bBBb', 'bGGb', 'kkkk']);
  paint(48, 0, ['....', 'gGGg', 'bBBb', 'bbbb', 'bBBb', 'kkkk']);
  paint(52, 0, ['kkkk', 'kKKk', 'kKKk', 'kkkk']);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const armorShell = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: isHeavyMetal ? 0.38 : 0.72,
    metalness: isHeavyMetal ? 0.56 : 0.22,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  const metal = new THREE.MeshStandardMaterial({
    color: t.metalHex,
    roughness: 0.28,
    metalness: 0.76,
  });

  const leather = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.85,
    metalness: 0.06,
  });

  const accent = new THREE.MeshStandardMaterial({
    color: t.accentHex,
    emissive: t.accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.2,
  });

  const capeOuter = makeMaterialFromGrid(
    `fitted_cape_o_${id}`,
    [
      'gGGGGGGGGg',
      'dmmmmmmmmd',
      'dmwmmmmwmd',
      'dmmhmmmmmd',
      'dmmmmwmhmd',
      'dmhmmmmwmd',
      'dmmmmwmmmd',
      'dmGGmmGGmd',
      'gGGGGGGGGg',
    ],
    pal,
    { roughness: 0.85 }
  );

  const bundle: FittedArmorMaterials = { armorShell, metal, accent, leather, capeOuter };
  fittedMatCache.set(id, bundle);
  return bundle;
}

export function buildSnugHeadgear(): {
  hat_helm: THREE.Group;
  hat_scholar: THREE.Group;
  hat_goggles: THREE.Group;
  hat_crown: THREE.Group;
  crownGem: THREE.Object3D;
  hatTassel: THREE.Object3D;
} {
  const helmCanvas = document.createElement('canvas');
  helmCanvas.width = 32;
  helmCanvas.height = 16;
  const hctx = helmCanvas.getContext('2d')!;
  const hpal: Record<string, string | null> = {
    '.': null,
    d: '#27344f',
    m: '#3d527a',
    h: '#6784b5',
    g: '#c8963e',
    G: '#f7d56e',
    c: '#5be3ff',
  };
  const hpaint = (x0: number, y0: number, rows: string[]) => {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const col = hpal[rows[y][x]];
        if (!col) continue;
        hctx.fillStyle = col;
        hctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    }
  };
  hpaint(0, 0, [
    'dmmGGmmd',
    'mhhcchhm',
    'GGmmmmGG',
    'mG.GG.Gm',
    'm..GG..m',
    'd......d',
    '........',
    '........',
  ]);
  hpaint(8, 0, [
    'dmmhhmmd',
    'mhhhhhhm',
    'GGGGGGGG',
    'dmhmmmmd',
    'dmmmmmmd',
    'dmmd.dmd',
    'dmd...dd',
    '........',
  ]);
  hpaint(16, 0, [
    'dmmhhmmd',
    'mhhhhhhm',
    'GGGGGGGG',
    'dmmhhmmd',
    'dmmhhmmd',
    'dmmddmmd',
    'dGGddGGd',
    '........',
  ]);
  hpaint(24, 0, [
    'dmmGGmmd',
    'mhhGGhhm',
    'mhhGGhhm',
    'mhhGGhhm',
    'mhhGGhhm',
    'mhhGGhhm',
    'mhhGGhhm',
    'dmmGGmmd',
  ]);

  const helmTex = new THREE.CanvasTexture(helmCanvas);
  helmTex.magFilter = THREE.NearestFilter;
  helmTex.minFilter = THREE.NearestFilter;
  helmTex.generateMipmaps = false;
  helmTex.colorSpace = THREE.SRGBColorSpace;
  const helmMat = new THREE.MeshStandardMaterial({
    map: helmTex,
    roughness: 0.34,
    metalness: 0.68,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf7cf60,
    roughness: 0.26,
    metalness: 0.76,
    emissive: 0x6b4708,
    emissiveIntensity: 0.22,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0x38d9ff,
    emissiveIntensity: 1.55,
    roughness: 0.14,
  });

  const helmShellGeo = applyUvRects(
    new THREE.BoxGeometry(9.6 * U, 9.6 * U, 9.6 * U),
    [
      { x: 8, y: 0, w: 8, h: 8 },
      { x: 8, y: 0, w: 8, h: 8, flipX: true },
      { x: 24, y: 0, w: 8, h: 8 },
      { x: 0, y: 7, w: 1, h: 1 },
      { x: 0, y: 0, w: 8, h: 8 },
      { x: 16, y: 0, w: 8, h: 8 },
    ],
    32,
    16
  );
  const hat_helm = new THREE.Group();
  const helmMesh = new THREE.Mesh(helmShellGeo, helmMat);
  helmMesh.position.set(0, -4.1 * U, 0);
  helmMesh.castShadow = true;
  const helmCrest = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(1.1 * U, 1.4 * U, 8.2 * U), mat: goldMat, pos: [0, 1.0 * U, -0.3 * U] },
    { geo: new THREE.BoxGeometry(0.6 * U, 2.0 * U, 2.6 * U), mat: goldMat, pos: [-5.0 * U, -1.6 * U, -0.4 * U], rot: [-0.35, 0, 0.12] },
    { geo: new THREE.BoxGeometry(0.6 * U, 2.0 * U, 2.6 * U), mat: goldMat, pos: [5.0 * U, -1.6 * U, -0.4 * U], rot: [-0.35, 0, -0.12] },
    { geo: new THREE.OctahedronGeometry(0.9 * U, 0), mat: gemMat, pos: [0, -0.8 * U, 5.05 * U] },
  ]);
  hat_helm.add(helmMesh, helmCrest);

  const hatCloth = makeMaterialFromGrid(
    'hat_scholar_cloth',
    [
      'ddmmhhmm',
      'dmwmmmmh',
      'dmmhmmmm',
      'dmmmmwmd',
      'dmhmmmmd',
      'dmmwmmmd',
      'dmmmmmmd',
      'dddddddd',
    ],
    { d: '#19203d', m: '#27325e', h: '#3a4a82', w: '#f7d979' },
    { roughness: 0.86 }
  );
  const hatRibbon = makeMaterialFromGrid(
    'hat_scholar_rib',
    ['rrrrrrrr', 'RRRRRRRR', 'rRrrrrRr', 'rrrrrrrr'],
    { r: '#7d1822', R: '#b82836' },
    { roughness: 0.78 }
  );
  const hat_scholar = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(14.0 * U, 0.9 * U, 14.0 * U), mat: hatCloth, pos: [0, 0.25 * U, 0] },
    { geo: new THREE.BoxGeometry(15.6 * U, 0.7 * U, 10.2 * U), mat: hatCloth, pos: [0, 0.45 * U, 0.15 * U], rot: [0, 0, 0.04] },
    { geo: new THREE.BoxGeometry(9.65 * U, 1.8 * U, 9.65 * U), mat: hatRibbon, pos: [0, 1.55 * U, 0] },
    { geo: new THREE.BoxGeometry(2.2 * U, 2.0 * U, 0.8 * U), mat: goldMat, pos: [0, 1.7 * U, 4.9 * U] },
    { geo: new THREE.BoxGeometry(1.3 * U, 1.3 * U, 0.95 * U), mat: gemMat, pos: [0, 1.7 * U, 5.05 * U], rot: [0, 0, Math.PI * 0.25] },
    { geo: new THREE.BoxGeometry(8.0 * U, 2.6 * U, 8.0 * U), mat: hatCloth, pos: [0, 3.6 * U, -0.25 * U], rot: [-0.08, 0, 0] },
    { geo: new THREE.BoxGeometry(6.0 * U, 2.6 * U, 6.0 * U), mat: hatCloth, pos: [0.3 * U, 5.8 * U, -1.0 * U], rot: [-0.22, 0, -0.14] },
    { geo: new THREE.BoxGeometry(4.0 * U, 2.4 * U, 4.0 * U), mat: hatCloth, pos: [0.95 * U, 7.6 * U, -2.1 * U], rot: [-0.42, 0, -0.24] },
    { geo: new THREE.BoxGeometry(2.3 * U, 2.1 * U, 2.3 * U), mat: hatCloth, pos: [1.6 * U, 8.7 * U, -3.3 * U], rot: [-0.62, 0, -0.32] },
  ]);
  const hatTassel = new THREE.Group();
  hatTassel.position.set(2.0 * U, 9.0 * U, -4.1 * U);
  const cord = new THREE.Mesh(new THREE.BoxGeometry(0.4 * U, 1.5 * U, 0.4 * U), goldMat);
  cord.position.y = -0.75 * U;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.95 * U, 0), goldMat);
  star.position.y = -1.8 * U;
  hatTassel.add(cord, star);
  hat_scholar.add(hatTassel);

  const strapMat = makeMaterialFromGrid(
    'goggle_strap',
    ['kkkkkkkk', 'krrKKrrk', 'kKKKKKKk', 'kkkkkkkk'],
    { k: '#2c190f', K: '#52301d', r: '#73452a' },
    { roughness: 0.86 }
  );
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdda144, roughness: 0.28, metalness: 0.78 });
  const darkBrassMat = new THREE.MeshStandardMaterial({ color: 0x8c5e20, roughness: 0.38, metalness: 0.68 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.14,
  });
  const lensHiMat = new THREE.MeshBasicMaterial({ color: 0xd1fae5 });

  const goggleParts: SculptPart[] = [
    { geo: new THREE.BoxGeometry(9.6 * U, 1.5 * U, 9.6 * U), mat: strapMat, pos: [0, -1.4 * U, 0] },
    { geo: new THREE.BoxGeometry(2.0 * U, 1.8 * U, 0.6 * U), mat: brassMat, pos: [0, -1.4 * U, -4.9 * U] },
    { geo: new THREE.BoxGeometry(1.5 * U, 0.9 * U, 1.0 * U), mat: darkBrassMat, pos: [0, -1.35 * U, 4.95 * U] },
  ];
  for (const s of [-1, 1]) {
    goggleParts.push(
      { geo: new THREE.BoxGeometry(3.3 * U, 2.7 * U, 1.4 * U), mat: brassMat, pos: [s * 2.15 * U, -1.35 * U, 4.85 * U] },
      { geo: new THREE.BoxGeometry(2.7 * U, 3.3 * U, 1.4 * U), mat: brassMat, pos: [s * 2.15 * U, -1.35 * U, 4.85 * U] },
      { geo: new THREE.BoxGeometry(2.2 * U, 2.2 * U, 1.65 * U), mat: darkBrassMat, pos: [s * 2.15 * U, -1.35 * U, 4.95 * U] },
      { geo: new THREE.BoxGeometry(1.9 * U, 1.9 * U, 0.9 * U), mat: lensMat, pos: [s * 2.15 * U, -1.35 * U, 5.45 * U] },
      { geo: new THREE.BoxGeometry(0.8 * U, 0.35 * U, 0.2 * U), mat: lensHiMat, pos: [s * 2.15 * U - 0.3 * U, -0.8 * U, 5.92 * U], rot: [0, 0, 0.55] }
    );
  }
  const hat_goggles = buildMergedSculpt(goggleParts, { castShadow: false, receiveShadow: true });

  const hat_crown = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(9.65 * U, 1.2 * U, 0.8 * U), mat: goldMat, pos: [0, 0.45 * U, 4.55 * U] },
    { geo: new THREE.BoxGeometry(9.65 * U, 1.2 * U, 0.8 * U), mat: goldMat, pos: [0, 0.45 * U, -4.55 * U] },
    { geo: new THREE.BoxGeometry(0.8 * U, 1.2 * U, 9.65 * U), mat: goldMat, pos: [-4.55 * U, 0.45 * U, 0] },
    { geo: new THREE.BoxGeometry(0.8 * U, 1.2 * U, 9.65 * U), mat: goldMat, pos: [4.55 * U, 0.45 * U, 0] },
    { geo: new THREE.BoxGeometry(3.8 * U, 1.6 * U, 0.95 * U), mat: goldMat, pos: [0, 1.45 * U, 4.6 * U] },
    { geo: new THREE.BoxGeometry(1.3 * U, 2.9 * U, 0.95 * U), mat: goldMat, pos: [0, 2.35 * U, 4.6 * U] },
    { geo: new THREE.BoxGeometry(1.0 * U, 2.2 * U, 0.85 * U), mat: goldMat, pos: [-2.9 * U, 1.85 * U, 4.55 * U], rot: [0, 0, 0.14] },
    { geo: new THREE.BoxGeometry(1.0 * U, 2.2 * U, 0.85 * U), mat: goldMat, pos: [2.9 * U, 1.85 * U, 4.55 * U], rot: [0, 0, -0.14] },
    { geo: new THREE.BoxGeometry(0.8 * U, 1.9 * U, 2.4 * U), mat: goldMat, pos: [-4.75 * U, 1.75 * U, -0.5 * U], rot: [-0.28, 0, 0.1] },
    { geo: new THREE.BoxGeometry(0.8 * U, 1.9 * U, 2.4 * U), mat: goldMat, pos: [4.75 * U, 1.75 * U, -0.5 * U], rot: [-0.28, 0, -0.1] },
  ]);
  const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.15 * U, 0), gemMat);
  crownGem.position.set(0, 4.2 * U, 4.7 * U);
  hat_crown.add(crownGem);

  return { hat_helm, hat_scholar, hat_goggles, hat_crown, crownGem, hatTassel };
}

export interface FittedArmorPieces {
  torsoGroup: THREE.Group;
  rightUpperArm: THREE.Group;
  leftUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  leftForearm: THREE.Group;
  rightThigh: THREE.Group;
  leftThigh: THREE.Group;
  rightShin: THREE.Group;
  leftShin: THREE.Group;
  chronosRingA?: THREE.Object3D;
  chronosRingB?: THREE.Object3D;
}

export function buildFittedMcArmorSet(armorId: VoxelOutfitId, isSlim: boolean): FittedArmorPieces {
  const mats = getFittedArmorMaterials(armorId);
  const armW = isSlim ? 3 : 4;

  const chestGeo = applyUvRects(
    new THREE.BoxGeometry(9.05 * U, 12.2 * U, 5.05 * U),
    [
      { x: 16, y: 0, w: 4, h: 12 },
      { x: 16, y: 0, w: 4, h: 12, flipX: true },
      { x: 20, y: 0, w: 8, h: 4 },
      { x: 0, y: 11, w: 1, h: 1 },
      { x: 0, y: 0, w: 8, h: 12 },
      { x: 8, y: 0, w: 8, h: 12 },
    ],
    64,
    32
  );
  const torsoGroup = new THREE.Group();
  const chestMesh = new THREE.Mesh(chestGeo, mats.armorShell);
  chestMesh.position.set(0, 6.0 * U, 0);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  torsoGroup.add(chestMesh);

  const flairParts: SculptPart[] = [
    { geo: new THREE.BoxGeometry(1.8 * U, 1.6 * U, 0.55 * U), mat: mats.metal, pos: [0, 4.4 * U, 2.62 * U] },
    { geo: new THREE.BoxGeometry(0.95 * U, 0.95 * U, 0.65 * U), mat: mats.accent, pos: [0, 4.4 * U, 2.68 * U], rot: [0, 0, Math.PI * 0.25] },
    { geo: new THREE.BoxGeometry(8.8 * U, 1.2 * U, 0.55 * U), mat: mats.metal, pos: [0, 11.75 * U, -2.55 * U] },
  ];

  let chronosRingA: THREE.Object3D | undefined;
  let chronosRingB: THREE.Object3D | undefined;

  if (armorId === 'alchemist') {
    for (const s of [-1, 1]) {
      flairParts.push(
        { geo: new THREE.BoxGeometry(1.15 * U, 2.2 * U, 1.15 * U), mat: mats.accent, pos: [s * 4.9 * U, 4.1 * U, 1.1 * U], rot: [0, 0, -s * 0.14] },
        { geo: new THREE.BoxGeometry(0.8 * U, 0.55 * U, 0.8 * U), mat: mats.leather, pos: [s * 5.05 * U, 5.25 * U, 1.1 * U], rot: [0, 0, -s * 0.14] }
      );
    }
  } else if (armorId === 'iron_guard') {
    flairParts.push(
      { geo: new THREE.BoxGeometry(3.2 * U, 2.8 * U, 0.55 * U), mat: mats.metal, pos: [0, 8.6 * U, 2.65 * U] },
      { geo: new THREE.BoxGeometry(1.3 * U, 1.3 * U, 0.72 * U), mat: mats.accent, pos: [0, 8.6 * U, 2.74 * U], rot: [0, 0, Math.PI * 0.25] }
    );
  } else if (armorId === 'librarian') {
    for (const s of [-1, 1]) {
      flairParts.push(
        { geo: new THREE.BoxGeometry(0.95 * U, 3.2 * U, 2.1 * U), mat: mats.metal, pos: [s * 7.8 * U, 11.8 * U, -1.9 * U], rot: [0.1, -s * 0.18, s * 0.16] },
        { geo: new THREE.BoxGeometry(1.1 * U, 2.0 * U, 1.2 * U), mat: mats.accent, pos: [s * 7.8 * U, 11.8 * U, -1.9 * U], rot: [0.1, -s * 0.18, s * 0.16] }
      );
    }
  }

  torsoGroup.add(buildMergedSculpt(flairParts, { castShadow: false, receiveShadow: true }));

  if (armorId === 'chronos') {
    const haloAnchor = new THREE.Group();
    haloAnchor.position.set(0, 12.6 * U, -3.9 * U);
    const ringA = new THREE.Group();
    ringA.add(new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.026, 6, 20), mats.metal));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), mats.accent);
      shard.position.set(Math.cos(a) * 0.41, Math.sin(a) * 0.41, 0);
      ringA.add(shard);
    }
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.018, 6, 16), mats.metal);
    haloAnchor.add(ringA, ringB);
    torsoGroup.add(haloAnchor);
    chronosRingA = ringA;
    chronosRingB = ringB;
  }

  const makeUpperArmArmor = (sign: -1 | 1) => {
    const g = new THREE.Group();
    const sleeveGeo = applyUvRects(
      new THREE.BoxGeometry((armW + 0.95) * U, 6.2 * U, 4.95 * U),
      [
        { x: 28, y: 0, w: 4, h: 6 },
        { x: 28, y: 0, w: 4, h: 6, flipX: true },
        { x: 32, y: 0, w: 4, h: 4 },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 28, y: 0, w: 4, h: 6 },
        { x: 28, y: 0, w: 4, h: 6 },
      ],
      64,
      32
    );
    const mesh = new THREE.Mesh(sleeveGeo, mats.armorShell);
    mesh.position.set(0, -1.95 * U, 0);
    mesh.castShadow = true;
    g.add(mesh);

    const trimParts: SculptPart[] = [
      { geo: new THREE.BoxGeometry((armW + 1.3) * U, 0.65 * U, 5.25 * U), mat: mats.metal, pos: [sign * 0.1 * U, 0.95 * U, 0] },
    ];
    if (armorId === 'iron_guard') {
      trimParts.push({
        geo: new THREE.BoxGeometry(0.75 * U, 1.45 * U, 2.4 * U),
        mat: mats.metal,
        pos: [sign * ((armW * 0.5 + 0.72) * U), 1.35 * U, 0],
        rot: [0, 0, -sign * 0.35],
      });
    }
    g.add(buildMergedSculpt(trimParts, { castShadow: false, receiveShadow: true }));
    return g;
  };

  const makeForearmArmor = () => {
    const g = new THREE.Group();
    const cuffGeo = applyUvRects(
      new THREE.BoxGeometry((armW + 0.85) * U, 6.1 * U, 4.85 * U),
      [
        { x: 28, y: 6, w: 4, h: 6 },
        { x: 28, y: 6, w: 4, h: 6, flipX: true },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 28, y: 6, w: 4, h: 6 },
        { x: 28, y: 6, w: 4, h: 6 },
      ],
      64,
      32
    );
    const mesh = new THREE.Mesh(cuffGeo, mats.armorShell);
    mesh.position.set(0, -2.8 * U, 0);
    g.add(mesh);
    return g;
  };

  const makeThighArmor = () => {
    const g = new THREE.Group();
    const thighGeo = applyUvRects(
      new THREE.BoxGeometry(4.78 * U, 6.1 * U, 4.78 * U),
      [
        { x: 40, y: 0, w: 4, h: 6 },
        { x: 40, y: 0, w: 4, h: 6, flipX: true },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 36, y: 0, w: 4, h: 6 },
        { x: 40, y: 0, w: 4, h: 6 },
      ],
      64,
      32
    );
    const mesh = new THREE.Mesh(thighGeo, mats.armorShell);
    mesh.position.set(0, -3.0 * U, 0);
    g.add(mesh);
    return g;
  };

  const makeShinArmor = () => {
    const g = new THREE.Group();
    const bootGeo = applyUvRects(
      new THREE.BoxGeometry(4.95 * U, 6.12 * U, 4.95 * U),
      [
        { x: 48, y: 0, w: 4, h: 6 },
        { x: 48, y: 0, w: 4, h: 6, flipX: true },
        { x: 0, y: 11, w: 1, h: 1 },
        { x: 52, y: 0, w: 4, h: 4 },
        { x: 44, y: 0, w: 4, h: 6 },
        { x: 48, y: 0, w: 4, h: 6 },
      ],
      64,
      32
    );
    const mesh = new THREE.Mesh(bootGeo, mats.armorShell);
    mesh.position.set(0, -3.0 * U, 0);
    mesh.receiveShadow = true;
    g.add(mesh);

    const kneeAccent = new THREE.Mesh(new THREE.BoxGeometry(1.6 * U, 1.6 * U, 0.55 * U), mats.metal);
    kneeAccent.position.set(0, -0.35 * U, 2.52 * U);
    kneeAccent.rotation.z = Math.PI * 0.25;
    g.add(kneeAccent);
    return g;
  };

  return {
    torsoGroup,
    rightUpperArm: makeUpperArmArmor(-1),
    leftUpperArm: makeUpperArmArmor(1),
    rightForearm: makeForearmArmor(),
    leftForearm: makeForearmArmor(),
    rightThigh: makeThighArmor(),
    leftThigh: makeThighArmor(),
    rightShin: makeShinArmor(),
    leftShin: makeShinArmor(),
    chronosRingA,
    chronosRingB,
  };
}

export interface SculptedWeaponAssembly {
  root: THREE.Group;
  glintShell: THREE.Object3D | null;
  tipLocal: THREE.Vector3;
  spinPart?: THREE.Object3D;
  accentMat?: THREE.MeshStandardMaterial;
}

export function buildAllSculptedWeapons(enchantMat: THREE.ShaderMaterial): {
  pen_blade: SculptedWeaponAssembly;
  cube_gun: SculptedWeaponAssembly;
  alch_cannon: SculptedWeaponAssembly;
  star_staff: SculptedWeaponAssembly;
} {
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2c852, roughness: 0.25, metalness: 0.78 });
  const darkGoldMat = new THREE.MeshStandardMaterial({ color: 0xa87624, roughness: 0.36, metalness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x525e70, roughness: 0.35, metalness: 0.75 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x26314a, roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x613b20, roughness: 0.84 });
  const cyanEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x38d9ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.35,
  });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: 0xf0fdff,
    emissive: 0x67e8f9,
    emissiveIntensity: 1.55,
    roughness: 0.12,
  });
  const greenFluidMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd1fae5,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
  });

  const bladeCore = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.068, 0.068, 0.26), mat: gripMat, pos: [0, 0, -0.04] },
    { geo: new THREE.BoxGeometry(0.078, 0.078, 0.04), mat: goldMat, pos: [0, 0, -0.17] },
    { geo: new THREE.OctahedronGeometry(0.055, 0), mat: cyanCoreMat, pos: [0, 0, -0.22] },
    { geo: new THREE.BoxGeometry(0.085, 0.32, 0.075), mat: goldMat, pos: [0, 0, 0.11] },
    { geo: new THREE.BoxGeometry(0.095, 0.14, 0.11), mat: darkGoldMat, pos: [0, 0, 0.12] },
    { geo: new THREE.BoxGeometry(0.065, 0.08, 0.14), mat: goldMat, pos: [0, 0.17, 0.16], rot: [-0.38, 0, 0] },
    { geo: new THREE.BoxGeometry(0.065, 0.08, 0.14), mat: goldMat, pos: [0, -0.17, 0.16], rot: [0.38, 0, 0] },
    { geo: new THREE.OctahedronGeometry(0.05, 0), mat: cyanCoreMat, pos: [0, 0, 0.14] },
    { geo: new THREE.BoxGeometry(0.032, 0.18, 0.56), mat: cyanEdgeMat, pos: [0, 0, 0.44] },
    { geo: new THREE.BoxGeometry(0.056, 0.085, 0.52), mat: cyanCoreMat, pos: [0, 0, 0.42] },
    { geo: new THREE.BoxGeometry(0.066, 0.04, 0.28), mat: goldMat, pos: [0, 0, 0.32] },
    { geo: new THREE.BoxGeometry(0.03, 0.12, 0.16), mat: cyanEdgeMat, pos: [0, 0, 0.78] },
    { geo: new THREE.BoxGeometry(0.028, 0.065, 0.14), mat: goldMat, pos: [0, 0, 0.88] },
  ]);
  const bladeGlint = buildMergedGlintShell(bladeCore, enchantMat);
  if (bladeGlint) {
    bladeGlint.visible = false;
    bladeCore.add(bladeGlint);
  }

  const gunCore = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.082, 0.24, 0.105), mat: woodMat, pos: [0, -0.07, -0.04], rot: [0.32, 0, 0] },
    { geo: new THREE.BoxGeometry(0.09, 0.04, 0.115), mat: goldMat, pos: [0, -0.18, -0.08], rot: [0.32, 0, 0] },
    { geo: new THREE.BoxGeometry(0.11, 0.13, 0.30), mat: darkGoldMat, pos: [0, 0.06, 0.16] },
    { geo: new THREE.BoxGeometry(0.045, 0.08, 0.12), mat: goldMat, pos: [0, -0.02, 0.10] },
    { geo: new THREE.BoxGeometry(0.08, 0.055, 0.48), mat: goldMat, pos: [0, 0.155, 0.34] },
    { geo: new THREE.BoxGeometry(0.04, 0.055, 0.06), mat: goldMat, pos: [0, 0.19, 0.56] },
    { geo: new THREE.BoxGeometry(0.05, 0.07, 0.06), mat: steelMat, pos: [0, 0.15, 0.01], rot: [-0.4, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.045, 0.052, 0.38, 8), mat: goldMat, pos: [0, 0.12, 0.45], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.062, 0.058, 0.06, 8), mat: darkGoldMat, pos: [0, 0.12, 0.62], rot: [Math.PI * 0.5, 0, 0] },
  ]);
  const gunGlint = buildMergedGlintShell(gunCore, enchantMat);
  if (gunGlint) {
    gunGlint.visible = false;
    gunCore.add(gunGlint);
  }
  const gunCube = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.125), cyanCoreMat);
  gunCube.position.set(0, 0.075, 0.18);
  gunCore.add(gunCube);

  const cannonCore = buildMergedSculpt([
    { geo: new THREE.BoxGeometry(0.09, 0.24, 0.11), mat: woodMat, pos: [0, -0.08, -0.03], rot: [0.28, 0, 0] },
    { geo: new THREE.BoxGeometry(0.16, 0.17, 0.34), mat: steelMat, pos: [0, 0.05, 0.14] },
    { geo: new THREE.CylinderGeometry(0.095, 0.085, 0.42, 8), mat: goldMat, pos: [0, 0.08, 0.42], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.135, 0.10, 0.11, 8), mat: darkGoldMat, pos: [0, 0.08, 0.64], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.11, 0.11, 0.045, 8), mat: steelMat, pos: [0, 0.08, 0.34], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.045, 8), mat: steelMat, pos: [0, 0.08, 0.50], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.BoxGeometry(0.045, 0.12, 0.16), mat: darkGoldMat, pos: [0, 0.17, 0.30], rot: [0.4, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8), mat: goldMat, pos: [-0.095, 0.09, 0.18], rot: [0, 0, Math.PI * 0.5] },
    { geo: new THREE.BoxGeometry(0.09, 0.06, 0.09), mat: woodMat, pos: [0, 0.34, 0.18], rot: [0.22, 0, 0] },
  ]);
  const cannonGlint = buildMergedGlintShell(cannonCore, enchantMat);
  if (cannonGlint) {
    cannonGlint.visible = false;
    cannonCore.add(cannonGlint);
  }
  const flaskGlass = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.18, 0.17), glassMat);
  flaskGlass.position.set(0, 0.23, 0.20);
  flaskGlass.rotation.x = 0.22;
  const flaskLiquid = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.125), greenFluidMat);
  flaskLiquid.position.set(0, 0.22, 0.20);
  cannonCore.add(flaskGlass, flaskLiquid);

  const staffCore = buildMergedSculpt([
    { geo: new THREE.CylinderGeometry(0.036, 0.042, 1.05, 8), mat: woodMat, pos: [0, 0, 0.22], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.046, 0.046, 0.24, 8), mat: gripMat, pos: [0, 0, 0.0], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.052, 0.03, 0.12, 6), mat: goldMat, pos: [0, 0, -0.34], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.045, 8), mat: goldMat, pos: [0, 0, 0.28], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.058, 0.058, 0.05, 8), mat: goldMat, pos: [0, 0, 0.56], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.BoxGeometry(0.06, 0.22, 0.08), mat: goldMat, pos: [0, 0, 0.66] },
    { geo: new THREE.BoxGeometry(0.05, 0.05, 0.20), mat: goldMat, pos: [0, 0.14, 0.74], rot: [0.35, 0, 0] },
    { geo: new THREE.BoxGeometry(0.05, 0.05, 0.20), mat: goldMat, pos: [0, -0.14, 0.74], rot: [-0.35, 0, 0] },
  ]);
  const staffGlint = buildMergedGlintShell(staffCore, enchantMat);
  if (staffGlint) {
    staffGlint.visible = false;
    staffCore.add(staffGlint);
  }
  const staffOrb = new THREE.Group();
  staffOrb.position.set(0, 0, 0.86);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 6, 16), goldMat);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 6, 16), darkGoldMat);
  ringB.rotation.x = Math.PI * 0.5;
  const staffCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), cyanCoreMat);
  staffOrb.add(ringA, ringB, staffCrystal);
  staffCore.add(staffOrb);

  return {
    pen_blade: { root: bladeCore, glintShell: bladeGlint, tipLocal: new THREE.Vector3(0, 0, 0.92), accentMat: cyanEdgeMat },
    cube_gun: { root: gunCore, glintShell: gunGlint, tipLocal: new THREE.Vector3(0, 0.12, 0.68), spinPart: gunCube, accentMat: cyanCoreMat },
    alch_cannon: { root: cannonCore, glintShell: cannonGlint, tipLocal: new THREE.Vector3(0, 0.08, 0.72), spinPart: flaskLiquid, accentMat: greenFluidMat },
    star_staff: { root: staffCore, glintShell: staffGlint, tipLocal: new THREE.Vector3(0, 0, 0.86), spinPart: staffOrb, accentMat: cyanCoreMat },
  };
}
