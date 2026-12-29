import { LaboratoryView } from './laboratoryView';
import { Inlay } from './inlay';
import { addGalleryWall, addBookcases, addLibraryRunner } from './libraryArchitecture';
import * as THREE from 'three';
import { TownNpcDef } from '../../sim/rpg/types';
import { GeneratedFloor } from '../../sim/world/dungeonGen';
import { TILE_SIZE, TileGrid, TileType } from '../../sim/world/tileGrid';
import { GeneratedTown } from '../../sim/world/townGen';
import { createVoxelEntityRig, VoxelRigHandle } from './voxelMobFactory';
import { disposeSubtreeGeometries } from './voxelOpt';
import {
  BiomeFloorStyleId,
  BiomeVoxelMaterials,
  createAstrolabeDiscMaterial,
  createCarpetMaterial,
  getBiomeVoxelMaterials,
} from './voxelTextures';

export interface BuiltVoxelWorld {
  root: THREE.Group;
  theme: BiomeVoxelMaterials;
  animatedHandles: VoxelRigHandle[];
  npcRings: Array<{ npc: TownNpcDef; ring: THREE.Mesh; baseScale: number }>;
  astrolabeSpinner?: THREE.Object3D;
  labView?: LaboratoryView;
  torchFlames: THREE.Mesh[];
  dispose: () => void;
}

// Batch structural tiles separately from articulated scenery.
function buildInstancedTileGrid(
  grid: TileGrid,
  biome: BiomeFloorStyleId,
  parent: THREE.Group
): BiomeVoxelMaterials {
  const theme = getBiomeVoxelMaterials(biome);
  const floorCoords: Array<[number, number]> = [];
  const wallCoords: Array<[number, number, boolean]> = [];
  const pillarCoords: Array<[number, number]> = [];
  const bookshelfCoords: Array<[number, number]> = [];

  for (let ty = 0; ty < grid.rows; ty++) {
    for (let tx = 0; tx < grid.cols; tx++) {
      const t = grid.get(tx, ty);
      if (t === TileType.FLOOR) {
        floorCoords.push([tx, ty]);
      } else if (t === TileType.PILLAR) {
        floorCoords.push([tx, ty]);
        pillarCoords.push([tx, ty]);
      } else if (t === TileType.BOOKSHELF) {
        floorCoords.push([tx, ty]);
        bookshelfCoords.push([tx, ty]);
      } else if (t === TileType.WALL || t === TileType.GATE) {
        const hasFloorNorth = grid.get(tx, ty - 1) === TileType.FLOOR;
        const hasFloorSouth = grid.get(tx, ty + 1) === TileType.FLOOR;
        const isSouthParapet = hasFloorNorth && !hasFloorSouth;
        wallCoords.push([tx, ty, isSouthParapet]);
      }
    }
  }

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // 1. Instanced Floor Slabs (1 draw call for entire floor!)
  if (floorCoords.length > 0) {
    const floorGeo = new THREE.BoxGeometry(0.985, 0.36, 0.985);
    const floorInst = new THREE.InstancedMesh(floorGeo, theme.floorMat, floorCoords.length);
    floorInst.receiveShadow = true;
    floorInst.castShadow = false;
    for (let i = 0; i < floorCoords.length; i++) {
      const [tx, ty] = floorCoords[i];
      const hash = ((tx * 73856093) ^ (ty * 19349663)) & 15;
      const yJitter = (hash % 3) * 0.008;
      dummy.position.set(tx + 0.5, -0.18 + yJitter, ty + 0.5);
      dummy.rotation.set(0, ((hash & 3) * Math.PI) / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      floorInst.setMatrixAt(i, dummy.matrix);

      const shade = 0.93 + (hash / 15) * 0.14;
      colorTmp.setRGB(shade, shade * 0.99, shade * 0.98);
      floorInst.setColorAt(i, colorTmp);
    }
    floorInst.instanceMatrix.needsUpdate = true;
    if (floorInst.instanceColor) floorInst.instanceColor.needsUpdate = true;
    parent.add(floorInst);
  }

  // 2. Instanced Perimeter Walls (1 draw call; south edge stays low parapet so camera NEVER clips!)
  if (wallCoords.length > 0) {
    const wallGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
    const wallInst = new THREE.InstancedMesh(wallGeo, theme.wallMat, wallCoords.length);
    wallInst.castShadow = true;
    wallInst.receiveShadow = true;
    for (let i = 0; i < wallCoords.length; i++) {
      const [tx, ty, isSouthParapet] = wallCoords[i];
      const h = isSouthParapet ? 0.45 : 2.35;
      dummy.position.set(tx + 0.5, h * 0.5 - 0.18, ty + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      const shade = isSouthParapet ? 0.88 : 0.96 + (((tx + ty) & 1) * 0.06);
      colorTmp.setRGB(shade, shade, shade);
      wallInst.setColorAt(i, colorTmp);
    }
    wallInst.instanceMatrix.needsUpdate = true;
    if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
    parent.add(wallInst);
  }

  // 3. Instanced Carved Pillars + Brass Caps (2 draw calls total!)
  if (pillarCoords.length > 0) {
    const shaftGeo = new THREE.BoxGeometry(0.86, 2.05, 0.86);
    const shaftInst = new THREE.InstancedMesh(shaftGeo, theme.pillarMat, pillarCoords.length);
    shaftInst.castShadow = true;
    shaftInst.receiveShadow = true;

    const capGeo = new THREE.BoxGeometry(1.02, 0.2, 1.02);
    const capInst = new THREE.InstancedMesh(capGeo, theme.trimMat, pillarCoords.length * 2);
    capInst.castShadow = true;
    capInst.receiveShadow = true;

    for (let i = 0; i < pillarCoords.length; i++) {
      const [tx, ty] = pillarCoords[i];
      dummy.position.set(tx + 0.5, 1.02, ty + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shaftInst.setMatrixAt(i, dummy.matrix);

      // Base plinth & top capital
      dummy.position.set(tx + 0.5, 0.1, ty + 0.5);
      dummy.updateMatrix();
      capInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(tx + 0.5, 2.08, ty + 0.5);
      dummy.updateMatrix();
      capInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    shaftInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    parent.add(shaftInst, capInst);
  }

  if (biome !== 'alchemy_lab' && bookshelfCoords.length) addBookcases(parent, bookshelfCoords);
  return theme;
}

export function buildTownVoxelWorld(town: GeneratedTown): BuiltVoxelWorld {
  const root = new THREE.Group();
  const theme = buildInstancedTileGrid(town.grid, 'town_academy', root);
  const animatedHandles: VoxelRigHandle[] = [];
  const npcRings: BuiltVoxelWorld['npcRings'] = [];
  const torchFlames: THREE.Mesh[] = [];

  addGalleryWall(root, town.grid, true);
  // 1. Ceremonial Carpets
  for (const c of town.def.carpets) {
    const w = c.tileW + (c.pxTrimW ?? 0) / TILE_SIZE;
    const h = c.tileH + (c.pxTrimH ?? 0) / TILE_SIZE;
    const cx = c.tileX + (c.pxOffsetX ?? 0) / TILE_SIZE + w * 0.5;
    const cz = c.tileY + (c.pxOffsetY ?? 0) / TILE_SIZE + h * 0.5;
    const mat = createCarpetMaterial(c.mainColor, c.trimColor);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, h), mat);
    mesh.position.set(cx, 0.02, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 2. Central Engraved Brass Astrolabe Medallion
  let astrolabeSpinner: THREE.Object3D | undefined;
  if (town.def.centerAstrolabeTile) {
    const ax = town.def.centerAstrolabeTile.x;
    const az = town.def.centerAstrolabeTile.y;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.48, 0.05, 28), createAstrolabeDiscMaterial());
    disc.position.set(ax, 0.035, az);
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.42, 0.07, 6, 32),
      new THREE.MeshStandardMaterial({ color: 0xdfb14c, roughness: 0.3, metalness: 0.78 })
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(ax, 0.07, az);
    const innerSpin = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.58, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf7c954,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerSpin.rotation.x = -Math.PI * 0.5;
    innerSpin.position.set(ax, 0.08, az);
    astrolabeSpinner = innerSpin;
    root.add(disc, ring, innerSpin);
  }

  // 3. Stained-Glass Sunbeams along North Wall
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a3,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const col of town.def.stainedGlassWindowCols) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), glassMat);
    beam.rotation.x = -Math.PI * 0.5;
    beam.position.set(col + 0.5, 0.035, 2.9);
    root.add(beam);
  }

  // 4. 10 Wrought-Iron Courtyard Streetlamps
  for (const l of town.lamps) {
    const h = createVoxelEntityRig('lamp');
    h.root.position.set(l.x / TILE_SIZE, 0, l.y / TILE_SIZE);
    root.add(h.root);
  }

  // 5. Architectural Decor Props (Banners, Bookshelves, Weapon Racks, Forge Hearth, Apothecary Stall)
  for (const prop of town.def.decorProps) {
    const h = createVoxelEntityRig(prop.spriteKey);
    h.root.position.set(prop.tileX, 0, prop.tileY);
    if (prop.spriteKey === 'prop_forge_hearth') h.root.rotation.y = Math.PI * 0.5;
    else if (prop.spriteKey === 'prop_stall') h.root.rotation.y = -Math.PI * 0.5;
    root.add(h.root);
    animatedHandles.push(h);
  }

  // 6. All 6 Town NPCs & Portals with Interactive Ground Halo Rings
  for (const npc of town.npcs) {
    const h = createVoxelEntityRig(npc.spriteKey);
    h.root.position.set(npc.tileX, 0, npc.tileY);
    // Face cleanly toward the center plaza symmetrically
    if (npc.id === 'portal_dungeon') h.root.rotation.y = 0;
    else if (npc.id === 'portal_tower') h.root.rotation.y = Math.PI;
    else if (npc.tileX < 12) h.root.rotation.y = 0.5;
    else if (npc.tileX > 16) h.root.rotation.y = -0.5;
    root.add(h.root);
    animatedHandles.push(h);

    const ringRadius = npc.id === 'portal_dungeon' ? 1.95 : npc.id.startsWith('portal') ? 1.55 : 0.96;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius - 0.1, ringRadius, 28),
      new THREE.MeshBasicMaterial({
        color: npc.glowColor,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(npc.tileX, 0.045, npc.tileY);
    root.add(ring);
    npcRings.push({ npc, ring, baseScale: 1 });
  }

  return {
    root,
    theme,
    animatedHandles,
    npcRings,
    astrolabeSpinner,
    torchFlames,
    dispose: () => {
      disposeSubtreeGeometries(root);
    },
  };
}

export function buildDungeonVoxelWorld(floor: GeneratedFloor): BuiltVoxelWorld {
  const root = new THREE.Group();
  const theme = buildInstancedTileGrid(floor.grid, floor.biome, root);
  const torchFlames: THREE.Mesh[] = [];

  const labView = floor.lab ? new LaboratoryView(root, floor.lab) : undefined;
  if (!labView) {
    addGalleryWall(root, floor.grid, false, floor.floorIndex);
    addLibraryRunner(root, floor);
  }

  // Perimeter Cathedral Torches (zero PointLights — crisp emissive voxel flame + warm floor disc!)
  const sconceMat = new THREE.MeshStandardMaterial({ color: 0x2a242c, roughness: 0.55, metalness: 0.65 });
  const flameMat = new THREE.MeshBasicMaterial({ color: theme.torchHex });
  const glowMat = new THREE.MeshBasicMaterial({
    color: theme.torchHex,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const t of floor.torches) {
    const tx = t.x / TILE_SIZE;
    const tz = t.y / TILE_SIZE + 0.56;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.24), sconceMat);
    post.position.set(tx, 0.68, tz);
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), theme.trimMat);
    bowl.position.set(tx, 1.38, tz);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flameMat);
    flame.position.set(tx, 1.66, tz);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 14), glowMat);
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(tx, 0.03, tz);
    root.add(post, bowl, flame, pool);
    torchFlames.push(flame);
  }

  return {
    root,
    theme,
    animatedHandles: [],
    labView,
    npcRings: [],
    torchFlames,
    dispose: () => {
      labView?.dispose();
      disposeSubtreeGeometries(root);
    },
  };
}

/** A tabletop pop-up book. Uses the same rigs, skin and materials as the chapter. */
export function buildTitleDioramaWorld(): BuiltVoxelWorld {
  const root = new THREE.Group();
  const theme = getBiomeVoxelMaterials('town_academy');
  const book = new Inlay();
  const halo = new Inlay();
  const lit = new Inlay();
  const gold = 0xe9b455, parchment = 0xffe0a4, leather = 0x773139, brass = 0xab6133;
  for (const s of [-1,1]) {
    book.box(leather, 1.12*s, -0.32, 0, 2.29, 0.164, 3.09, 0.032*s)
      .box(brass, 1.11*s, -0.222, 0, 2.21, 0.065, 3.015, 0.032*s);
    for(let i=0; i<5; i++) {
      book.box(i%2 ? 0xd69962 : parchment, s*1.075, -0.193+i*0.062, 0,
        2.134-i*0.027, 0.061, 2.95-i*0.026, 0.037*s);
    }
    book.box(0x79442a, s*1.078, 0.104, 1.325, 1.819, 0.015, 0.024, 0.037*s);
    for (const front of [-1,1]) {
      book.box(gold,2.082*s,-0.254,1.44*front,0.433,0.21,0.217)
        .box(gold,2.203*s,-0.256,1.31*front,0.191,0.214,0.425);
    }
    for (let i=0; i<7; i++) book.box(0x985e3d, 1.45*s, 0.127, 0.18+i*0.145,
      0.65+(i%3)*0.113, 0.01, 0.028, 0.037*s);
    const x=s*1.702;
    book.box(0x38243a,x,0.76,-0.789,0.79,1.363,0.693);
    for (let k=0; k<3; k++) {
      book.box(0x93502f,x,0.147+k*0.65,-0.78,0.906,0.081,0.803);
      if (k===2) break;
      for (let j=0; j<5; j++) {
        const height=0.42+((j+k)%3)*0.061;
        const spine=x+(j-2)*0.138;
        book.box([0x2e597c,0xc55633,0x297069,0xad7735,0x73314e][(j+k)%5],spine,0.206+k*0.65+height/2,-0.453,0.124,height,0.291);
        book.box(gold,spine,0.286+k*0.65,-0.302,0.103,0.031,0.021);
      }
    }
    for(const d of [-1,1]) book.box(brass,x+0.386*d,0.778,-0.397,0.062,1.322,0.14);
    book.box(0x603721,x,1.528,-0.78,0.984,0.117,0.87)
      .box(gold,x,1.607,-0.78,0.944,0.059,0.863);
    const h = s === -1 ? 2.27 : 1.95;
    book.box(0x2b2635,x,h-0.27,-0.83,0.148,(h-1.63),0.148)
      .box(gold,x,h-0.16,-0.83,0.373,0.116,0.373)
      .box(0x373049,x,h+0.26,-0.83,0.47,0.114,0.47)
      .box(brass,x,h+0.36,-0.83,0.31,0.105,0.31)
      .box(gold,x,h+0.474,-0.83,0.109,0.17,0.109);
    lit.box(0xffdb82,x,h+0.052,-0.83,0.272,0.34,0.272);
    for (const j of [-1,1]) book.box(0x382336,x+j*0.139,h+0.05,-0.691,0.039,0.368,0.053);
  }
  book.box(leather,0,-0.242,0,0.42,0.432,3.156).box(gold,0,-0.225,1.588,0.25,0.251,0.044,0.785)
    .box(0x194267,0,-0.223,1.621,0.152,0.152,0.033,0.785)
    .box(0xb61d32,0.525,0.11,1.363,0.231,0.038,0.503)
    .box(0xb61d32,0.525,-0.291,1.633,0.231,0.829,0.054)
    .box(gold,0.525,-0.615,1.668,0.229,0.071,0.053);
  for(let i=0; i<64; i++) {
    const a=i*Math.PI/32;
    const x=Math.sin(a),y=Math.cos(a);
    halo.box(gold,x*1.85,1.53+y*1.85,-1.27,0.172,0.047,0.083,-a);
    if (i%2===0) halo.box(brass,x*1.707,1.53+y*1.707,-1.27,0.043,i%8===0?0.24:0.092,0.076,-a);
    if (i%8===0) {
      halo.box(gold,x*1.85,1.53+y*1.85,-1.191,0.239,0.239,0.112,0.785-a);
      lit.box(0x79ddeb,x*1.85,1.53+y*1.85,-1.116,0.122,0.122,0.064,0.785-a);
    }
  }
  root.add(book.mesh(),halo.mesh(),lit.mesh(true));
  const cat = createVoxelEntityRig('pet_cat');
  cat.root.position.set(1.02,0.129,0.647);
  cat.root.rotation.y = -0.3;
  cat.root.scale.setScalar(1.17);
  const imp = createVoxelEntityRig('paper_imp');
  imp.root.position.set(-1.259,1.19,0.332);
  imp.root.scale.setScalar(0.746);
  imp.root.rotation.y = 0.79;
  root.add(cat.root, imp.root);
  return { root, theme, animatedHandles: [cat,imp], npcRings: [], torchFlames: [],
    dispose: () => disposeSubtreeGeometries(root) };
}
