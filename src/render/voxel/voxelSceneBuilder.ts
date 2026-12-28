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
  createBookshelfMaterial,
  createCarpetMaterial,
  getBiomeVoxelMaterials,
} from './voxelTextures';

export interface BuiltVoxelWorld {
  root: THREE.Group;
  theme: BiomeVoxelMaterials;
  animatedHandles: VoxelRigHandle[];
  npcRings: Array<{ npc: TownNpcDef; ring: THREE.Mesh; baseScale: number }>;
  astrolabeSpinner?: THREE.Object3D;
  torchFlames: THREE.Mesh[];
  dispose: () => void;
}

/**
 * Instanced-Mesh 3D Tilemap & Architectural Builder for:
 * 1. Academy Town Courtyard (`28x18` walkable plaza with carpets, astrolabe, 10 lamps, 6 NPCs/Portals, props)
 * 2. 4-Biome Octagonal Trial Spire Arenas (`32x22` cathedral domes with beveled walls, 4 tactical pillars, torches)
 * 3. Live Rotating 3D Title Diorama Island
 *
 * Uses `THREE.InstancedMesh` for floors, walls, and pillars -> entire 500-tile 3D arena renders in ~4 draw calls!
 */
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

  // 4. Instanced Old Library Bookshelves (1 draw call for every shelf in the floor!)
  if (bookshelfCoords.length > 0) {
    const shelfMat = createBookshelfMaterial();
    const shelfGeo = new THREE.BoxGeometry(0.94, 1.82, 0.94);
    const shelfInst = new THREE.InstancedMesh(shelfGeo, shelfMat, bookshelfCoords.length);
    shelfInst.castShadow = true;
    shelfInst.receiveShadow = true;
    for (let i = 0; i < bookshelfCoords.length; i++) {
      const [tx, ty] = bookshelfCoords[i];
      dummy.position.set(tx + 0.5, 0.91, ty + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shelfInst.setMatrixAt(i, dummy.matrix);
    }
    shelfInst.instanceMatrix.needsUpdate = true;
    parent.add(shelfInst);
  }

  return theme;
}

export function buildTownVoxelWorld(town: GeneratedTown): BuiltVoxelWorld {
  const root = new THREE.Group();
  const theme = buildInstancedTileGrid(town.grid, 'town_academy', root);
  const animatedHandles: VoxelRigHandle[] = [];
  const npcRings: BuiltVoxelWorld['npcRings'] = [];
  const torchFlames: THREE.Mesh[] = [];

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
    if (prop.spriteKey === 'prop_forge_hearth') h.root.rotation.y = Math.PI * 0.45;
    else if (prop.spriteKey === 'prop_stall') h.root.rotation.y = -Math.PI * 0.45;
    else if (prop.spriteKey === 'prop_weapon_rack' && prop.tileX > 22) h.root.rotation.y = -Math.PI * 0.5;
    root.add(h.root);
    animatedHandles.push(h);
  }

  // 6. All 6 Town NPCs & Portals with Interactive Ground Halo Rings
  for (const npc of town.npcs) {
    const h = createVoxelEntityRig(npc.spriteKey);
    h.root.position.set(npc.tileX, 0, npc.tileY);
    // Face cleanly toward the center plaza
    if (npc.tileX < 10) h.root.rotation.y = 0.65;
    else if (npc.tileX > 18) h.root.rotation.y = -0.65;
    else if (npc.tileY > 12) h.root.rotation.y = Math.PI;
    root.add(h.root);
    animatedHandles.push(h);

    const ringRadius = npc.id.startsWith('portal') ? 1.45 : 0.92;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius - 0.1, ringRadius, 24),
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

  // Central Trial Spire Octagonal Rune Circle
  const cx = floor.arenaCenterX / TILE_SIZE;
  const cz = floor.arenaCenterY / TILE_SIZE;
  const spireRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 3.65, 8),
    new THREE.MeshBasicMaterial({
      color: theme.accentHex,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  spireRingOuter.rotation.x = -Math.PI * 0.5;
  spireRingOuter.position.set(cx, 0.035, cz);

  const spireRingInner = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.9, 24),
    new THREE.MeshBasicMaterial({
      color: theme.accentHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  spireRingInner.rotation.x = -Math.PI * 0.5;
  spireRingInner.position.set(cx, 0.038, cz);
  root.add(spireRingOuter, spireRingInner);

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
    const tz = t.y / TILE_SIZE;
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
    npcRings: [],
    astrolabeSpinner: spireRingInner,
    torchFlames,
    dispose: () => {
      disposeSubtreeGeometries(root);
    },
  };
}

/**
 * Live 3D Floating Academy Courtyard Diorama rendered behind the parchment Title Screen!
 */
export function buildTitleDioramaWorld(): BuiltVoxelWorld {
  const root = new THREE.Group();
  const theme = getBiomeVoxelMaterials('town_academy');
  const animatedHandles: VoxelRigHandle[] = [];

  // 11x11 Sunlit Floating Stone Courtyard Island
  const size = 11;
  const half = (size - 1) * 0.5;
  const floorGeo = new THREE.BoxGeometry(0.985, 0.55, 0.985);
  const inst = new THREE.InstancedMesh(floorGeo, theme.floorMat, size * size);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let idx = 0;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const wx = x - half;
      const wz = z - half;
      dummy.position.set(wx, -0.275, wz);
      dummy.rotation.set(0, (((x * 13 + z * 7) & 3) * Math.PI) / 2, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      const s = 0.92 + (((x * 3 + z * 5) & 7) / 7) * 0.14;
      col.setRGB(s, s, s);
      inst.setColorAt(idx, col);
      idx++;
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  root.add(inst);

  // Central Astrolabe
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, 0.06, 28), createAstrolabeDiscMaterial());
  disc.position.set(0, 0.03, 0);
  disc.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.38, 0.07, 6, 28),
    new THREE.MeshStandardMaterial({ color: 0xdfb14c, roughness: 0.28, metalness: 0.78 })
  );
  ring.rotation.x = Math.PI * 0.5;
  ring.position.set(0, 0.07, 0);
  root.add(disc, ring);

  // North Trial Portal backdrop + 4 Corner Lamps + Bookshelves
  const portal = createVoxelEntityRig('portal_dungeon');
  portal.root.position.set(0, 0, -4.1);
  root.add(portal.root);
  animatedHandles.push(portal);

  for (const [lx, lz] of [
    [-4.2, -3.5],
    [4.2, -3.5],
    [-4.2, 3.5],
    [4.2, 3.5],
  ]) {
    const l = createVoxelEntityRig('lamp');
    l.root.position.set(lx, 0, lz);
    root.add(l.root);
  }
  for (const [bx, bz] of [
    [-3.6, -4.2],
    [3.6, -4.2],
  ]) {
    const b = createVoxelEntityRig('prop_bookshelf');
    b.root.position.set(bx, 0, bz);
    root.add(b.root);
  }

  // Cute Companion Cat sitting beside Hero
  const cat = createVoxelEntityRig('pet_cat');
  cat.root.position.set(-1.35, 0, 0.65);
  cat.root.rotation.y = 0.5;
  root.add(cat.root);
  animatedHandles.push(cat);

  return {
    root,
    theme,
    animatedHandles,
    npcRings: [],
    astrolabeSpinner: ring,
    torchFlames: [],
    dispose: () => {
      disposeSubtreeGeometries(root);
    },
  };
}
