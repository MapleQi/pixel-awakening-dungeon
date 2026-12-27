import * as THREE from 'three';
import { BiomeId } from '../../sim/core/types';
import { HeroPaletteId } from '../../sim/rpg/types';

export type VoxelOutfitId = HeroPaletteId;

export interface VoxelOutfitTheme {
  id: VoxelOutfitId;
  label: string;
  clothDark: string;
  clothMid: string;
  clothHi: string;
  vestLight: string;
  vestShade: string;
  trimDark: string;
  trimHi: string;
  liningDark: string;
  liningHi: string;
  bootsDark: string;
  bootsMid: string;
  accentHex: number;
  metalHex: number;
}

export const VOXEL_OUTFITS: Record<VoxelOutfitId, VoxelOutfitTheme> = {
  academy_default: {
    id: 'academy_default',
    label: '星辉见习制服',
    clothDark: '#162447',
    clothMid: '#213769',
    clothHi: '#32518f',
    vestLight: '#f2e6cc',
    vestShade: '#d5c199',
    trimDark: '#a87828',
    trimHi: '#f4cf6a',
    liningDark: '#691722',
    liningHi: '#9e2636',
    bootsDark: '#231b1a',
    bootsMid: '#3a2c29',
    accentHex: 0x38d9ff,
    metalHex: 0xe8be58,
  },
  librarian: {
    id: 'librarian',
    label: '秘银学者礼袍',
    clothDark: '#25425e',
    clothMid: '#386285',
    clothHi: '#568bb3',
    vestLight: '#f7f9fc',
    vestShade: '#cfdce8',
    trimDark: '#8ea4ba',
    trimHi: '#e3f1ff',
    liningDark: '#1c4f69',
    liningHi: '#3aa8cc',
    bootsDark: '#1f2b38',
    bootsMid: '#334659',
    accentHex: 0x67e8f9,
    metalHex: 0xdbeafe,
  },
  alchemist: {
    id: 'alchemist',
    label: '炼金翡翠大衣',
    clothDark: '#133d32',
    clothMid: '#1f5e4d',
    clothHi: '#2f856d',
    vestLight: '#eee3c8',
    vestShade: '#ccb98f',
    trimDark: '#8c5a26',
    trimHi: '#e2a854',
    liningDark: '#2a4a1a',
    liningHi: '#4da83a',
    bootsDark: '#2c1e15',
    bootsMid: '#4c3424',
    accentHex: 0x34d399,
    metalHex: 0xd99b43,
  },
  iron_guard: {
    id: 'iron_guard',
    label: '铁血玄钢重甲',
    clothDark: '#26232b',
    clothMid: '#3c3845',
    clothHi: '#595366',
    vestLight: '#5a1e26',
    vestShade: '#3d1218',
    trimDark: '#7c8594',
    trimHi: '#d3dce8',
    liningDark: '#7a161e',
    liningHi: '#c42b33',
    bootsDark: '#1c1b22',
    bootsMid: '#343340',
    accentHex: 0xfb923c,
    metalHex: 0xb8c4d4,
  },
  chronos: {
    id: 'chronos',
    label: '时律星辰圣袍',
    clothDark: '#2a184d',
    clothMid: '#432778',
    clothHi: '#623ca6',
    vestLight: '#f6edd5',
    vestShade: '#dbc89a',
    trimDark: '#b88524',
    trimHi: '#ffe07d',
    liningDark: '#8f5d12',
    liningHi: '#f4bf42',
    bootsDark: '#1e152e',
    bootsMid: '#35254f',
    accentHex: 0xf7c954,
    metalHex: 0xf7cf60,
  },
};

const textureCache = new Map<string, THREE.CanvasTexture>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export function makeGridTexture(
  cacheKey: string,
  rows: string[],
  palette: Record<string, string | null>
): THREE.CanvasTexture {
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const line = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = line[x];
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(cacheKey, tex);
  return tex;
}

export function makeMaterialFromGrid(
  cacheKey: string,
  rows: string[],
  palette: Record<string, string | null>,
  opts?: {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    alphaTest?: number;
    side?: THREE.Side;
    emissive?: number;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const matKey = `${cacheKey}_${opts?.roughness ?? 0.86}_${opts?.metalness ?? 0.05}_${opts?.emissive ?? 0}`;
  const existing = materialCache.get(matKey);
  if (existing) return existing;
  const map = makeGridTexture(cacheKey, rows, palette);
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: opts?.roughness ?? 0.86,
    metalness: opts?.metalness ?? 0.05,
    transparent: opts?.transparent ?? false,
    alphaTest: opts?.alphaTest ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
  });
  materialCache.set(matKey, mat);
  return mat;
}

export type BiomeFloorStyleId = BiomeId | 'town_academy';

export interface BiomeVoxelMaterials {
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  pillarMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  bgHex: number;
  fogHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  sunHex: number;
  accentHex: number;
  torchHex: number;
}

const BIOME_PALETTES: Record<
  BiomeFloorStyleId,
  {
    floor: Record<string, string>;
    wall: Record<string, string>;
    trimHex: number;
    bgHex: number;
    fogHex: number;
    hemiSkyHex: number;
    hemiGroundHex: number;
    sunHex: number;
    accentHex: number;
    torchHex: number;
  }
> = {
  town_academy: {
    floor: { a: '#8c775e', b: '#9a8469', c: '#a89276', d: '#73604b', m: '#677854' },
    wall: { a: '#5c4230', b: '#6f503a', c: '#87644a', d: '#3d2a1e', m: '#9e7d5a' },
    trimHex: 0xd4a246,
    bgHex: 0x191522,
    fogHex: 0x191522,
    hemiSkyHex: 0xcfe2ff,
    hemiGroundHex: 0x4d3a2c,
    sunHex: 0xfff0d4,
    accentHex: 0xf1cf7a,
    torchHex: 0xffb347,
  },
  library_cellar: {
    floor: { a: '#544032', b: '#634c3c', c: '#735a47', d: '#3b2c21', m: '#4a573d' },
    wall: { a: '#3d281c', b: '#4f3525', c: '#664632', d: '#241710', m: '#7c563c' },
    trimHex: 0xd9a441,
    bgHex: 0x140e0a,
    fogHex: 0x140e0a,
    hemiSkyHex: 0xe3d1b8,
    hemiGroundHex: 0x3b271a,
    sunHex: 0xffe4b8,
    accentHex: 0xd9a441,
    torchHex: 0xf6c968,
  },
  alchemy_lab: {
    floor: { a: '#2f453f', b: '#3b544d', c: '#47665d', d: '#1f2e2a', m: '#346e54' },
    wall: { a: '#213631', b: '#2c4740', c: '#3d6158', d: '#121f1c', m: '#4f8574' },
    trimHex: 0x4ade80,
    bgHex: 0x0b1512,
    fogHex: 0x0b1512,
    hemiSkyHex: 0xb8f0dc,
    hemiGroundHex: 0x1b302a,
    sunHex: 0xd9ffee,
    accentHex: 0x4ade80,
    torchHex: 0x6ee7b7,
  },
  arcane_gym: {
    floor: { a: '#694630', b: '#785138', c: '#8c6043', d: '#4a3020', m: '#9e6c45' },
    wall: { a: '#4f2a1d', b: '#663827', c: '#824934', d: '#2e1810', m: '#a86446' },
    trimHex: 0xf59e0b,
    bgHex: 0x1a0f0a,
    fogHex: 0x1a0f0a,
    hemiSkyHex: 0xffe0c2,
    hemiGroundHex: 0x422417,
    sunHex: 0xffddb5,
    accentHex: 0xf59e0b,
    torchHex: 0xfbbf24,
  },
  star_clocktower: {
    floor: { a: '#302d4d', b: '#3b375e', c: '#4b4675', d: '#1f1d33', m: '#6d5ea8' },
    wall: { a: '#231f3b', b: '#312b52', c: '#484075', d: '#141124', m: '#7f72ba' },
    trimHex: 0xf1cf7a,
    bgHex: 0x0e0c1c,
    fogHex: 0x0e0c1c,
    hemiSkyHex: 0xcbd3ff,
    hemiGroundHex: 0x262040,
    sunHex: 0xf2e6ff,
    accentHex: 0xf1cf7a,
    torchHex: 0xf6dc8d,
  },
};

const FLOOR_BRICK_ROWS = [
  'dddddddddddddddd',
  'dccccbbbbbbaaaad',
  'dcbbaabbbbbaaaad',
  'dbbbbbbaabbbabbd',
  'dbbaabbbbbbaaaad',
  'daaaabbbbbbaaaad',
  'dddddddddddddddd',
  'daaaadccccbbbbbd',
  'dbbbbdcbbaabbbbd',
  'dbabbdbaabbbbbbd',
  'dbbbbdaaaabbbbad',
  'daaaadbbbbbaaaad',
  'dddddddddddddddd',
  'dcccbbbaadbbbbmd',
  'dbbbbbbaadbaaamd',
  'daaaabbbbdmmmmdd',
];

const WALL_BRICK_ROWS = [
  'mmmmmmmmmmmmmmmm',
  'dccccbddddccccbd',
  'dbbbbadbbbbbbbad',
  'dbbbbadbbbbbbbad',
  'daaaaadaaaaaaaad',
  'dddddddddddddddd',
  'dbbadccccbbbdccd',
  'dbbadbbbbbbadbbd',
  'dbbadbbbbbbadbbd',
  'daaddaaaaaaadaad',
  'dddddddddddddddd',
  'dccccbbddccccbbd',
  'dbbbbbaddbbbbbad',
  'daaaaaaddaaaaaad',
  'dddddddddddddddd',
  'dddddddddddddddd',
];

const biomeMatCache = new Map<BiomeFloorStyleId, BiomeVoxelMaterials>();

export function getBiomeVoxelMaterials(biome: BiomeFloorStyleId): BiomeVoxelMaterials {
  const cached = biomeMatCache.get(biome);
  if (cached) return cached;

  const spec = BIOME_PALETTES[biome];
  const floorMat = makeMaterialFromGrid(`biome_floor_${biome}`, FLOOR_BRICK_ROWS, spec.floor, {
    roughness: 0.92,
    metalness: 0.04,
  });
  const wallMat = makeMaterialFromGrid(`biome_wall_${biome}`, WALL_BRICK_ROWS, spec.wall, {
    roughness: 0.88,
    metalness: 0.06,
  });
  const pillarMat = makeMaterialFromGrid(`biome_pillar_${biome}`, WALL_BRICK_ROWS, spec.wall, {
    roughness: 0.82,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.trimHex,
    roughness: 0.34,
    metalness: 0.68,
  });

  const bundle: BiomeVoxelMaterials = {
    floorMat,
    wallMat,
    pillarMat,
    trimMat,
    bgHex: spec.bgHex,
    fogHex: spec.fogHex,
    hemiSkyHex: spec.hemiSkyHex,
    hemiGroundHex: spec.hemiGroundHex,
    sunHex: spec.sunHex,
    accentHex: spec.accentHex,
    torchHex: spec.torchHex,
  };
  biomeMatCache.set(biome, bundle);
  return bundle;
}

export function createAstrolabeDiscMaterial(): THREE.MeshStandardMaterial {
  const pal = {
    a: '#152038',
    b: '#1c2b4a',
    c: '#243861',
    g: '#c8963e',
    G: '#f5d276',
    s: '#7dd3fc',
  };
  const rows = [
    'aaaabbbbbbbaaaaa',
    'aabbbbccbbbbbaaa',
    'abbbGbbbbbsbbbba',
    'abbccbbGbbbccbba',
    'abbbbbbggbbbbbba',
    'bbbsbbgGGgbbbbbb',
    'bbcbbgGccGgbbbcb',
    'bbbbgGcGGcGgbbbb',
    'bbbbgGcGGcGgbbbb',
    'bbcbbgGccGgbsbcb',
    'bbbbbbgGGgbbbbbb',
    'abbbbbbggbbGbbba',
    'abbccbbbbbbccbba',
    'abbbbsbbbbGbbbba',
    'aabbbbccbbbbbaaa',
    'aaaabbbbbbbaaaaa',
  ];
  return makeMaterialFromGrid('astrolabe_disc_tex', rows, pal, {
    roughness: 0.72,
    metalness: 0.22,
  });
}

export function createCarpetMaterial(mainHex: string, trimHex: string): THREE.MeshStandardMaterial {
  const key = `carpet_${mainHex}_${trimHex}`;
  const pal = {
    r: mainHex,
    R: mainHex,
    g: trimHex,
    G: trimHex,
    d: '#241410',
  };
  const rows = [
    'dddddddddddddddd',
    'gGGGGGGGGGGGGGGg',
    'gGRRRRRRRRRRRRGg',
    'gGRrrrrrrrrrrRGg',
    'gGRrGGrrrrGGrRGg',
    'gGRrGrrrrrrGrRGg',
    'gGRrrrrGGrrrrRGg',
    'gGRrrrrGGrrrrRGg',
    'gGRrrrrGGrrrrRGg',
    'gGRrrrrGGrrrrRGg',
    'gGRrGrrrrrrGrRGg',
    'gGRrGGrrrrGGrRGg',
    'gGRrrrrrrrrrrRGg',
    'gGRRRRRRRRRRRRGg',
    'gGGGGGGGGGGGGGGg',
    'dddddddddddddddd',
  ];
  return makeMaterialFromGrid(key, rows, pal, {
    roughness: 0.95,
    metalness: 0.04,
  });
}

export function createBookshelfMaterial(): THREE.MeshStandardMaterial {
  const pal = {
    w: '#3d2517',
    W: '#5c3924',
    k: '#21130b',
    r: '#a32a32',
    b: '#2b4d82',
    g: '#2e6e4e',
    y: '#d9a441',
    p: '#ead8b1',
  };
  const rows = [
    'WWWWWWWWWWWWWWWW',
    'wkkkkkWkkkkkkWkw',
    'wrrbbgwyyrrbbwkw',
    'wrrbbgwyyrrbbwkw',
    'wrpbbgwyprrbbwkw',
    'wrrbbgwyyrrbbwkw',
    'WWWWWWWWWWWWWWWW',
    'wkkkkkWkkkkkkWkw',
    'wggyyrrwbbggywkw',
    'wggyyrrwbbggywkw',
    'wgpyyrrwbpggywkw',
    'wggyyrrwbbggywkw',
    'WWWWWWWWWWWWWWWW',
    'wbbwrrggwyybbwkw',
    'wbbwrrggwyybbwkw',
    'WWWWWWWWWWWWWWWW',
  ];
  return makeMaterialFromGrid('academy_bookshelf', rows, pal, { roughness: 0.88 });
}

export function createCrateMaterial(): THREE.MeshStandardMaterial {
  const pal = {
    d: '#402614',
    m: '#6e4526',
    h: '#8f5d36',
    g: '#c9973e',
  };
  const rows = [
    'dddddddddddddddd',
    'dghhhhhhhhhhhhgd',
    'dhdmmmmmmmmmmhdg'.slice(0, 16),
    'dhdmhmmmmmmhmdhd',
    'dhdmmdhmmhdmdhdh'.slice(0, 16),
    'dhdmmmdhhdmmmdhd',
    'dhdmmmddddmmmdhd',
    'dhdmmmmddmmmmdhd',
    'dhdmmmmddmmmmdhd',
    'dhdmmmddddmmmdhd',
    'dhdmmmdhhdmmmdhd',
    'dhdmmdhmmhdmmdhd',
    'dhdmhmmmmmmhmdhd',
    'dhdmmmmmmmmmmhdh'.slice(0, 16),
    'dghhhhhhhhhhhhgd',
    'dddddddddddddddd',
  ];
  return makeMaterialFromGrid('wood_crate_box', rows, pal, { roughness: 0.88 });
}

/**
 * Local-space (`vLocalPos`) animated Minecraft Dungeons enchantment glint shader!
 * Because it samples weapon-local geometry coords, running/dashing NEVER speeds up the glint!
 */
export function createEnchantGlintMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0xf7c954) },
      uColorB: { value: new THREE.Color(0xb76eff) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vLocalPos;
      void main() {
        float wave1 = fract((vLocalPos.z * 1.45 + vLocalPos.y * 1.25 - vLocalPos.x * 0.9) - uTime * 0.42);
        float band1 = smoothstep(0.32, 0.50, wave1) * (1.0 - smoothstep(0.50, 0.68, wave1));
        float wave2 = fract((vLocalPos.z * 0.95 - vLocalPos.y * 1.45 + vLocalPos.x * 0.8) + uTime * 0.28);
        float band2 = smoothstep(0.38, 0.50, wave2) * (1.0 - smoothstep(0.50, 0.62, wave2));
        float glint = clamp(band1 * 0.85 + band2 * 0.52, 0.0, 1.0);
        float pulse = 0.68 + 0.32 * sin(uTime * 3.0);
        vec3 col = mix(uColorB, uColorA, band1);
        gl_FragColor = vec4(col * (0.24 * pulse + glint * 1.05), 0.14 + glint * 0.58);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
