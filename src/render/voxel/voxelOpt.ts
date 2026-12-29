import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface SculptPart {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Merges dozens of sculpted voxel sub-parts into ONE merged BufferGeometry per shared Material!
 * Turns a 45-part sculpted 3D weapon or 30-part Boss into just 2-5 draw calls total.
 */
export function buildMergedSculpt(
  parts: SculptPart[],
  opts?: { castShadow?: boolean; receiveShadow?: boolean }
): THREE.Group {
  const group = new THREE.Group();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();

  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    vPos.set(p.pos?.[0] ?? 0, p.pos?.[1] ?? 0, p.pos?.[2] ?? 0);
    euler.set(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0);
    q.setFromEuler(euler);
    vScale.set(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1);
    m4.compose(vPos, q, vScale);
    g.applyMatrix4(m4);

    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    let list = buckets.get(p.mat);
    if (!list) {
      list = [];
      buckets.set(p.mat, list);
    }
    list.push(g);
    p.geo.dispose();
  }

  for (const [mat, geos] of buckets.entries()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = opts?.castShadow ?? true;
    mesh.receiveShadow = opts?.receiveShadow ?? true;
    group.add(mesh);
  }

  return group;
}

/**
 * Creates a single-draw-call inflated merged clone of a sculpted weapon group for the
 * animated Minecraft Dungeons Enchantment Glint Shader!
 */
export function buildMergedGlintShell(sourceGroup: THREE.Group, glintMat: THREE.Material): THREE.Mesh | null {
  const geos: THREE.BufferGeometry[] = [];
  sourceGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      g.scale(1.045, 1.045, 1.09);
      geos.push(g);
    }
  });
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;
  const shell = new THREE.Mesh(merged, glintMat);
  shell.castShadow = false;
  shell.receiveShadow = false;
  return shell;
}

/**
 * Disposes owned geometries inside a temporary scene subtree cleanly without touching shared cached materials.
 */
export function disposeSubtreeGeometries(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj.userData?.sharedGeo) return;
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
    }
  });
}

interface PooledCube {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  gravity: number;
  bounce: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

/**
 * Zero-allocation, single-draw-call GPU InstancedMesh pool for ALL voxel shatter explosions,
 * hit sparks, footstep dust puffs, dash cubes, and floating starlight motes!
 */
export class VoxelParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly slots: PooledCube[] = [];
  private readonly capacity: number;
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private activeCount = 0;

  constructor(capacity = 260) {
    this.capacity = capacity;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, white);
      this.slots.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        gravity: -20,
        bounce: 0.45,
        life: 0,
        maxLife: 1,
        baseScale: 0.1,
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  clear(): void {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      this.mesh.setMatrixAt(i, zeroMat);
    }
    this.activeCount = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    colors: number[],
    count: number,
    speed: number,
    sizeMin = 0.08,
    sizeMax = 0.17,
    opts?: {
      gravity?: number;
      bounce?: number;
      liftMin?: number;
      liftMax?: number;
      lifeMin?: number;
      lifeMax?: number;
      spread?: number;
    }
  ): void {
    const gravity = opts?.gravity ?? -22.0;
    const bounce = opts?.bounce ?? 0.48;
    const liftMin = opts?.liftMin ?? 2.8;
    const liftMax = opts?.liftMax ?? 7.2;
    const lifeMin = opts?.lifeMin ?? 0.55;
    const lifeMax = opts?.lifeMax ?? 1.25;
    const spread = opts?.spread ?? 0.4;

    let colorDirty = false;
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const s = this.slots[idx];
      s.active = true;
      s.x = x + (Math.random() - 0.5) * spread;
      s.y = y + Math.random() * Math.max(0.2, spread);
      s.z = z + (Math.random() - 0.5) * spread;

      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.9);
      s.vx = Math.cos(ang) * spd;
      s.vy = liftMin + Math.random() * (liftMax - liftMin);
      s.vz = Math.sin(ang) * spd;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 14;
      s.vry = (Math.random() - 0.5) * 14;
      s.vrz = (Math.random() - 0.5) * 14;
      s.gravity = gravity;
      s.bounce = bounce;
      s.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      s.life = s.maxLife;
      s.baseScale = sizeMin + Math.random() * (sizeMax - sizeMin);

      this.tmpColor.setHex(colors[i % colors.length]);
      this.mesh.setColorAt(idx, this.tmpColor);
      colorDirty = true;
    }
    if (colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  update(dt: number): void {
    let alive = 0;
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.position.set(0, -20, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      alive++;
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;

      const floorY = s.baseScale * 0.52;
      if (s.y < floorY && s.gravity < 0) {
        s.y = floorY;
        s.vy = Math.abs(s.vy) * s.bounce;
        s.vx *= 0.74;
        s.vz *= 0.74;
        s.vrx *= 0.7;
        s.vrz *= 0.7;
      }

      const fade = Math.min(1, s.life / 0.26);
      const sc = Math.max(0.004, s.baseScale * fade);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.activeCount = alive;
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
