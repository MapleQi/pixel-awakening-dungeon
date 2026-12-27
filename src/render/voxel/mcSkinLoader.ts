import * as THREE from 'three';

export type McSkinPresetId = 'user_hoodie' | 'academy' | 'custom';

export interface McSkinPreferences {
  preset: McSkinPresetId;
  customDataUrl: string | null;
  showOverlay: boolean;
  hideOuterArmor: boolean;
}

const MC_SKIN_PREFS_KEY = 'starlight_mc_skin_prefs_v1';

export function loadMcSkinPrefs(): McSkinPreferences {
  try {
    const raw = window.localStorage.getItem(MC_SKIN_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<McSkinPreferences>;
      return {
        preset:
          parsed.preset === 'academy' || parsed.preset === 'custom' || parsed.preset === 'user_hoodie'
            ? parsed.preset
            : 'user_hoodie',
        customDataUrl: typeof parsed.customDataUrl === 'string' ? parsed.customDataUrl : null,
        showOverlay: parsed.showOverlay !== false,
        hideOuterArmor: Boolean(parsed.hideOuterArmor),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    preset: 'user_hoodie',
    customDataUrl: null,
    showOverlay: true,
    hideOuterArmor: false,
  };
}

export function saveMcSkinPrefs(prefs: McSkinPreferences): void {
  try {
    window.localStorage.setItem(MC_SKIN_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export interface MinecraftSkinBundle {
  isSlim: boolean;
  isLegacy64x32: boolean;
  baseMat: THREE.MeshStandardMaterial;
  overlayMat: THREE.MeshStandardMaterial;
  hasHat: boolean;
  hasJacket: boolean;
  hasRightSleeve: boolean;
  hasLeftSleeve: boolean;
  hasRightPants: boolean;
  hasLeftPants: boolean;
  geometries: {
    head: THREE.BoxGeometry;
    hat: THREE.BoxGeometry;
    torso: THREE.BoxGeometry;
    jacket: THREE.BoxGeometry;
    rArmUpper: THREE.BoxGeometry;
    rArmLower: THREE.BoxGeometry;
    rSleeveUpper: THREE.BoxGeometry;
    rSleeveLower: THREE.BoxGeometry;
    lArmUpper: THREE.BoxGeometry;
    lArmLower: THREE.BoxGeometry;
    lSleeveUpper: THREE.BoxGeometry;
    lSleeveLower: THREE.BoxGeometry;
    rLegUpper: THREE.BoxGeometry;
    rLegLower: THREE.BoxGeometry;
    rPantsUpper: THREE.BoxGeometry;
    rPantsLower: THREE.BoxGeometry;
    lLegUpper: THREE.BoxGeometry;
    lLegLower: THREE.BoxGeometry;
    lPantsUpper: THREE.BoxGeometry;
    lPantsLower: THREE.BoxGeometry;
  };
}

export function disposeMinecraftSkin(bundle: MinecraftSkinBundle | null | undefined): void {
  if (!bundle) return;
  bundle.baseMat.map?.dispose();
  bundle.baseMat.dispose();
  bundle.overlayMat.map?.dispose();
  bundle.overlayMat.dispose();
  for (const geo of Object.values(bundle.geometries)) {
    geo.dispose();
  }
}

interface FaceRect {
  x: number;
  y: number;
  w: number;
  h: number;
  flipX?: boolean;
  flipY?: boolean;
}

const U = 0.0625;

/**
 * Maps a single Three.js BoxGeometry's 6 faces directly into ONE unified 64x64 Minecraft skin texture!
 * Cuts draw calls by 6x per body part (1 draw call per box instead of 6 separate materials!).
 */
function applyBoxUvRects(
  geo: THREE.BoxGeometry,
  rects: [FaceRect, FaceRect, FaceRect, FaceRect, FaceRect, FaceRect],
  texW = 64,
  texH = 64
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

function makeMcBoxGeo(
  bw: number,
  bh: number,
  bd: number,
  u0: number,
  v0: number,
  pw: number,
  ph: number,
  pd: number,
  texH: number,
  mirrorX = false
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(bw, bh, bd);
  const rRight: FaceRect = { x: u0, y: v0 + pd, w: pd, h: ph, flipX: mirrorX };
  const rFront: FaceRect = { x: u0 + pd, y: v0 + pd, w: pw, h: ph, flipX: mirrorX };
  const rLeft: FaceRect = { x: u0 + pd + pw, y: v0 + pd, w: pd, h: ph, flipX: mirrorX };
  const rBack: FaceRect = { x: u0 + pd + pw + pd, y: v0 + pd, w: pw, h: ph, flipX: mirrorX };
  const rTop: FaceRect = { x: u0 + pd, y: v0, w: pw, h: pd, flipX: mirrorX };
  const rBot: FaceRect = { x: u0 + pd + pw, y: v0, w: pw, h: pd, flipX: mirrorX, flipY: true };

  // Three.js BoxGeometry order: [+X Char Left, -X Char Right, +Y Top, -Y Bottom, +Z Front, -Z Back]
  const ordered: [FaceRect, FaceRect, FaceRect, FaceRect, FaceRect, FaceRect] = mirrorX
    ? [rRight, rLeft, rTop, rBot, rFront, rBack]
    : [rLeft, rRight, rTop, rBot, rFront, rBack];
  return applyBoxUvRects(geo, ordered, 64, texH);
}

function makeSplitLimbGeos(
  bw: number,
  bd: number,
  inflate: number,
  u0: number,
  v0: number,
  pw: number,
  pd: number,
  texH: number,
  mirrorX = false
): { upper: THREE.BoxGeometry; lower: THREE.BoxGeometry } {
  const halfH = 6;
  const bh = halfH * U + inflate * 0.5;
  const upperGeo = new THREE.BoxGeometry(bw + inflate, bh, bd + inflate);
  const lowerGeo = new THREE.BoxGeometry(bw + inflate, bh, bd + inflate);

  const uRight: FaceRect = { x: u0, y: v0 + pd, w: pd, h: halfH, flipX: mirrorX };
  const uFront: FaceRect = { x: u0 + pd, y: v0 + pd, w: pw, h: halfH, flipX: mirrorX };
  const uLeft: FaceRect = { x: u0 + pd + pw, y: v0 + pd, w: pd, h: halfH, flipX: mirrorX };
  const uBack: FaceRect = { x: u0 + pd + pw + pd, y: v0 + pd, w: pw, h: halfH, flipX: mirrorX };
  const uTop: FaceRect = { x: u0 + pd, y: v0, w: pw, h: pd, flipX: mirrorX };
  const uCap: FaceRect = { x: u0 + pd, y: v0 + pd + halfH - 1, w: pw, h: 1, flipX: mirrorX };

  const lRight: FaceRect = { x: u0, y: v0 + pd + halfH, w: pd, h: halfH, flipX: mirrorX };
  const lFront: FaceRect = { x: u0 + pd, y: v0 + pd + halfH, w: pw, h: halfH, flipX: mirrorX };
  const lLeft: FaceRect = { x: u0 + pd + pw, y: v0 + pd + halfH, w: pd, h: halfH, flipX: mirrorX };
  const lBack: FaceRect = { x: u0 + pd + pw + pd, y: v0 + pd + halfH, w: pw, h: halfH, flipX: mirrorX };
  const lCap: FaceRect = { x: u0 + pd, y: v0 + pd + halfH, w: pw, h: 1, flipX: mirrorX };
  const lBot: FaceRect = { x: u0 + pd + pw, y: v0, w: pw, h: pd, flipX: mirrorX, flipY: true };

  const uOrd: [FaceRect, FaceRect, FaceRect, FaceRect, FaceRect, FaceRect] = mirrorX
    ? [uRight, uLeft, uTop, uCap, uFront, uBack]
    : [uLeft, uRight, uTop, uCap, uFront, uBack];
  const lOrd: [FaceRect, FaceRect, FaceRect, FaceRect, FaceRect, FaceRect] = mirrorX
    ? [lRight, lLeft, lCap, lBot, lFront, lBack]
    : [lLeft, lRight, lCap, lBot, lFront, lBack];

  return {
    upper: applyBoxUvRects(upperGeo, uOrd, 64, texH),
    lower: applyBoxUvRects(lowerGeo, lOrd, 64, texH),
  };
}

function regionHasPixels(ctx: CanvasRenderingContext2D, scale: number, x: number, y: number, w: number, h: number): boolean {
  const data = ctx.getImageData(x * scale, y * scale, w * scale, h * scale).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 16) return true;
  }
  return false;
}

/**
 * Parses ANY standard Minecraft 64x64 / 64x32 / 128x128 skin into ONE single texture atlas
 * with TWO shared materials (baseMat + overlayMat) and UV-mapped 2-segment split-limb BoxGeometries.
 */
export function parseMinecraftSkin(source: HTMLImageElement | HTMLCanvasElement): MinecraftSkinBundle {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const isLegacy64x32 = sw >= 64 && Math.abs(sw / Math.max(1, sh) - 2.0) < 0.15;
  const scale = Math.max(1, Math.min(2, Math.round(sw / 64)));
  const texH = isLegacy64x32 ? 32 : 64;

  const ovCanvas = document.createElement('canvas');
  ovCanvas.width = 64 * scale;
  ovCanvas.height = texH * scale;
  const ovCtx = ovCanvas.getContext('2d', { willReadFrequently: true })!;
  ovCtx.imageSmoothingEnabled = false;
  ovCtx.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
  ovCtx.drawImage(source, 0, 0, ovCanvas.width, ovCanvas.height);

  // Auto-detect Alex 3px slim arms vs Steve 4px classic arms
  let isSlim = false;
  if (!isLegacy64x32) {
    isSlim = !regionHasPixels(ovCtx, scale, 54, 20, 2, 12);
  }
  const armW = isSlim ? 3 : 4;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = ovCanvas.width;
  baseCanvas.height = ovCanvas.height;
  const baseCtx = baseCanvas.getContext('2d')!;
  baseCtx.fillStyle = '#1c181a';
  baseCtx.fillRect(0, 0, baseCanvas.width, baseCanvas.height);
  baseCtx.drawImage(ovCanvas, 0, 0);

  const makeTex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const baseMat = new THREE.MeshStandardMaterial({
    map: makeTex(baseCanvas),
    roughness: 0.85,
    metalness: 0.04,
  });

  const overlayMat = new THREE.MeshStandardMaterial({
    map: makeTex(ovCanvas),
    roughness: 0.85,
    metalness: 0.04,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  const hasHat = regionHasPixels(ovCtx, scale, 32, 0, 32, 16);
  const hasJacket = !isLegacy64x32 && regionHasPixels(ovCtx, scale, 16, 32, 24, 16);
  const hasRightSleeve = !isLegacy64x32 && regionHasPixels(ovCtx, scale, 40, 32, 16, 16);
  const hasLeftSleeve = !isLegacy64x32 && regionHasPixels(ovCtx, scale, 48, 48, 16, 16);
  const hasRightPants = !isLegacy64x32 && regionHasPixels(ovCtx, scale, 0, 32, 16, 16);
  const hasLeftPants = !isLegacy64x32 && regionHasPixels(ovCtx, scale, 0, 48, 16, 16);

  const armBw = armW * U;
  const rArm = makeSplitLimbGeos(armBw, 4 * U, 0, 40, 16, armW, 4, texH, false);
  const rSleeve = makeSplitLimbGeos(armBw, 4 * U, 0.45 * U, 40, isLegacy64x32 ? 16 : 32, armW, 4, texH, false);
  const lArm = isLegacy64x32
    ? makeSplitLimbGeos(armBw, 4 * U, 0, 40, 16, armW, 4, texH, true)
    : makeSplitLimbGeos(armBw, 4 * U, 0, 32, 48, armW, 4, texH, false);
  const lSleeve = makeSplitLimbGeos(
    armBw,
    4 * U,
    0.45 * U,
    isLegacy64x32 ? 40 : 48,
    isLegacy64x32 ? 16 : 48,
    armW,
    4,
    texH,
    isLegacy64x32
  );

  const rLeg = makeSplitLimbGeos(4 * U, 4 * U, 0, 0, 16, 4, 4, texH, false);
  const rPants = makeSplitLimbGeos(4 * U, 4 * U, 0.45 * U, 0, isLegacy64x32 ? 16 : 32, 4, 4, texH, false);
  const lLeg = isLegacy64x32
    ? makeSplitLimbGeos(4 * U, 4 * U, 0, 0, 16, 4, 4, texH, true)
    : makeSplitLimbGeos(4 * U, 4 * U, 0, 16, 48, 4, 4, texH, false);
  const lPants = makeSplitLimbGeos(
    4 * U,
    4 * U,
    0.45 * U,
    0,
    isLegacy64x32 ? 16 : 48,
    4,
    4,
    texH,
    isLegacy64x32
  );

  return {
    isSlim,
    isLegacy64x32,
    baseMat,
    overlayMat,
    hasHat,
    hasJacket,
    hasRightSleeve,
    hasLeftSleeve,
    hasRightPants,
    hasLeftPants,
    geometries: {
      head: makeMcBoxGeo(8 * U, 8 * U, 8 * U, 0, 0, 8, 8, 8, texH),
      hat: makeMcBoxGeo(9 * U, 9 * U, 9 * U, 32, 0, 8, 8, 8, texH),
      torso: makeMcBoxGeo(8 * U, 12 * U, 4 * U, 16, 16, 8, 12, 4, texH),
      jacket: makeMcBoxGeo(8.45 * U, 12.45 * U, 4.45 * U, 16, isLegacy64x32 ? 16 : 32, 8, 12, 4, texH),
      rArmUpper: rArm.upper,
      rArmLower: rArm.lower,
      rSleeveUpper: rSleeve.upper,
      rSleeveLower: rSleeve.lower,
      lArmUpper: lArm.upper,
      lArmLower: lArm.lower,
      lSleeveUpper: lSleeve.upper,
      lSleeveLower: lSleeve.lower,
      rLegUpper: rLeg.upper,
      rLegLower: rLeg.lower,
      rPantsUpper: rPants.upper,
      rPantsLower: rPants.lower,
      lLegUpper: lLeg.upper,
      lLegLower: lLeg.lower,
      lPantsUpper: lPants.upper,
      lPantsLower: lPants.lower,
    },
  };
}

export function createAcademyDefaultMcSkinCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  const pal: Record<string, string | null> = {
    '.': null,
    h: '#131f40',
    H: '#1e3366',
    l: '#315294',
    c: '#38e8ff',
    g: '#ffd866',
    s: '#f6d2ac',
    S: '#e4b890',
    r: '#e8a694',
    b: '#182442',
    w: '#f8fbff',
    e: '#194a85',
    E: '#38c7f2',
    m: '#bd856b',
    d: '#182648',
    n: '#233b70',
    v: '#f2e6cc',
    V: '#d5c199',
    k: '#2c1d14',
    p: '#261e1d',
    P: '#3d312f',
  };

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

  paint(8, 0, ['hhHHHHhh', 'hHHllHHh', 'HHlHllHH', 'HllHHlHH', 'HHlHHlHh', 'hHHgHHHh', 'hHHllHHh', 'hhHHHHhh']);
  paint(16, 0, ['SSSSSSSS', 'SssssssS', 'SssssssS', 'SssssssS', 'SssssssS', 'SssssssS', 'SSSSSSSS', 'hhhhhhhh']);
  paint(0, 8, ['hhHHlHhh', 'hHHlHHHh', 'hhHHHssh', 'hHHhssss', 'hhHssSss', 'hhHsssss', 'hhhssSss', 'hhhhSSSS']);
  paint(8, 8, ['hhHHlHhh', 'hHhlHHch', 'hssbbssh', 'sbwEEwbs', 'ssweewss', 'srssssrs', 'sssmmsss', 'sSSssSSs']);
  paint(16, 8, ['hhHlHHhh', 'hHHHlHHh', 'hssHHchh', 'sssshcHh', 'ssSssHhh', 'sssssHhh', 'ssSsshhh', 'SSSShhhh']);
  paint(24, 8, ['hhHHHHhh', 'hHHllHHh', 'HHlHHlHH', 'hHHHHHHh', 'hHHlHHHh', 'hhHHHHhh', 'hhhHHhhh', 'hhSSSShh']);

  paint(40, 0, ['..HllH..', '.HHllHH.', 'HHlHHlHH', 'HlHHHHlH', 'HHgHHlHH', '.HHllHH.', '..HHHH..', '........']);
  paint(40, 8, ['hhHllHhh', 'hHglHHch', 'h..hH..h', '.......c', '........', '........', '........', '........']);
  paint(32, 8, ['hhHllHhh', 'hHHlHHHh', 'hHHhH..h', 'hHh.....', 'hh......', '........', '........', '........']);
  paint(48, 8, ['hhHllHhh', 'hHHgHHHh', 'h..chHHh', '...c.hHh', '...c..hh', '........', '........', '........']);
  paint(56, 8, ['hhHHHHhh', 'hHHllHHh', 'HHlHHlHH', 'hHHHHHHh', 'hhH..Hhh', '.h....h.', '........', '........']);

  paint(20, 16, ['ddssssdd', 'ddvvvvdd', 'ddvvvvdd', 'dddddddd']);
  paint(28, 16, ['dddddddd', 'dddddddd', 'dddddddd', 'dddddddd']);
  paint(20, 20, [
    'ddsvvsdd',
    'ddvvVvdd',
    'ddnvVndd',
    'dnvvgvnd',
    'dnvvvvnd',
    'dnvvgvnd',
    'dnvvvvnd',
    'kkkggkkk',
    'ddnnnnnd',
    'ddnnnnnd',
    'dddddddd',
    'dddddddd',
  ]);
  paint(32, 20, Array(12).fill('ddnnnndd'));
  paint(16, 20, Array(12).fill('dnnd'));
  paint(28, 20, Array(12).fill('dnnd'));

  for (const [ax, ay] of [
    [40, 16],
    [32, 48],
  ]) {
    paint(ax + 4, ay, Array(4).fill('dnnd'));
    paint(ax + 8, ay, Array(4).fill('pppp'));
    const armCol = ['dnnd', 'dnnd', 'dnnd', 'vvvv', 'vvvv', 'vvvv', 'vvvv', 'gVVg', 'pPPp', 'pppp', 'pppp', 'pppp'];
    for (let f = 0; f < 4; f++) paint(ax + f * 4, ay + 4, armCol);
  }

  for (const [lx, ly] of [
    [0, 16],
    [16, 48],
  ]) {
    paint(lx + 4, ly, Array(4).fill('dddd'));
    paint(lx + 8, ly, Array(4).fill('kkkk'));
    const legCol = ['dddd', 'dppd', 'dppd', 'dppd', 'dppd', 'dppd', 'kPPk', 'kkkk', 'kPPk', 'kkkk', 'kPPk', 'kkkk'];
    for (let f = 0; f < 4; f++) paint(lx + f * 4, ly + 4, legCol);
  }

  return c;
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}
