import * as THREE from 'three';

// Each rigid part uses one indexed, vertex-coloured mesh, including its inlaid details.
// Model coordinates are in metres. Local +Z faces the viewer, +Y is up.
const cube = new THREE.BoxGeometry();
const clay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77, metalness: 0.06 });
const luminous = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const library = new Map<string, THREE.BufferGeometry>();

export class Inlay {
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];
  private indices: number[] = [];
  private colour = new THREE.Color();
  private point = new THREE.Vector3();
  private rotation = new THREE.Euler();

  box(colour: number, x: number, y: number, z: number, w: number, h: number, d: number,
    roll = 0, pitch = 0, yaw = 0): this {
    const base = this.positions.length / 3;
    const { position, normal } = cube.attributes;
    this.colour.setHex(colour);
    this.rotation.set(pitch, yaw, roll, 'YXZ');
    for (let i = 0; i < position.count; i++) {
      const v = this.point.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d);
      v.applyEuler(this.rotation);
      this.positions.push(v.x + x, v.y + y, v.z + z);
      v.fromBufferAttribute(normal, i).applyEuler(this.rotation);
      this.normals.push(v.x, v.y, v.z);
      this.colours.push(this.colour.r, this.colour.g, this.colour.b);
    }
    for (const index of cube.index!.array) this.indices.push(base + index);
    return this;
  }

  bake(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }

  mesh(lit = false): THREE.Mesh {
    const mesh = new THREE.Mesh(this.bake(), lit ? luminous : clay);
    mesh.castShadow = mesh.receiveShadow = !lit;
    return mesh;
  }
}

// Only finite, named rig pieces may enter this cache. Transforms and flash materials
// belong to individual actors, so two simultaneous hits cannot affect one another.
export function part(key: string, sculpt: (shape: Inlay) => void, lit = false): THREE.Mesh {
  let geometry = library.get(key);
  if (!geometry) {
    const shape = new Inlay();
    sculpt(shape);
    geometry = shape.bake();
    library.set(key, geometry);
  }
  const mesh = new THREE.Mesh(geometry, lit ? luminous : clay);
  mesh.name = key;
  mesh.castShadow = mesh.receiveShadow = !lit;
  mesh.userData.sharedGeo = true;
  return mesh;
}

export function repeatDetail(parent: THREE.Group, shape: Inlay, sites: Array<[number, number, number]>, lit = false): void {
  if (!sites.length) return;
  const instances = new THREE.InstancedMesh(shape.bake(), lit ? luminous : clay, sites.length);
  const matrix = new THREE.Matrix4();
  sites.forEach(([x, y, z], i) => instances.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
  instances.receiveShadow = !lit;
  parent.add(instances);
}
