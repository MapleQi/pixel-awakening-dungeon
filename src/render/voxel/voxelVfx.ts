import { EnemyEntity, INK_GAP_HALF_ANGLE, inkGapDirection } from '../../sim/ai/brains';
import * as THREE from 'three';
import { RARITY_META } from '../../content/items/items';
import { getTitleDef } from '../../content/titles';
import { ItemRarity, SimPresentationEvent } from '../../sim/core/types';
import { GameSimulation } from '../../sim/simulation';
import { TILE_SIZE, TileType } from '../../sim/world/tileGrid';
import { VoxelParticlePool } from './voxelOpt';
import { createTelegraphLaneTexture, createTelegraphReticleTexture } from './voxelTextures';

interface ActiveSlash {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseYaw: number;
  dir: number;
}

interface ActiveAfterimage {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ActiveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface ActiveBeam {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ActiveLightning {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  el: HTMLDivElement;
}

interface PickupVisual {
  group: THREE.Group;
  core: THREE.Mesh;
  beam?: THREE.Mesh;
}

const MAX_PLAYER_PROJS = 180;
const MAX_ENEMY_PROJS = 220;

const RARITY_BEAM_HEX: Record<ItemRarity, number> = {
  common: 0xe8dec6,
  uncommon: 0x4ade80,
  rare: 0x38bdf8,
  epic: 0xc084fc,
  legendary: 0xf7c954,
};

/**
 * High-Performance 3D Voxel Combat VFX & Screen-Projected World HUD Overlay:
 * - Zero-GC 280-slot `VoxelParticlePool` (1 draw call for all shatters/sparks/dust!)
 * - InstancedMesh Player & Enemy Projectiles (3 draw calls max even during bullet-hell bosses!)
 * - 3D Crescent Slashes, Shockwave Rings, Beams, Chain Lightning, Gravity Wells, Orbital Strikes, Chronos Domain
 * - Frame-exact screen-projected DOM overhead tags, HP bars, `[E]` interact badges, loot tags & elastic crit numbers
 */
export class VoxelVfxSystem {
  readonly group = new THREE.Group();
  readonly particles: VoxelParticlePool;

  private readonly playerProjMesh: THREE.InstancedMesh;
  private readonly enemyProjCore: THREE.InstancedMesh;
  private readonly enemyProjGlow: THREE.InstancedMesh;
  private readonly soulOrbMeshes: THREE.Mesh[] = [];

  private readonly slashes: ActiveSlash[] = [];
  private readonly afterimages: ActiveAfterimage[] = [];
  private readonly rings: ActiveRing[] = [];
  private readonly beams: ActiveBeam[] = [];
  private readonly lightnings: ActiveLightning[] = [];
  private readonly dynamicTelegraphs = new THREE.Group();
  private readonly pickupVisuals = new Map<number, PickupVisual>();
  private readonly pickupGroup = new THREE.Group();

  // Shared disposable geometries for dash silhouettes
  private readonly ghostHeadGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
  private readonly ghostTorsoGeo = new THREE.BoxGeometry(0.48, 0.72, 0.28);
  private readonly ghostLegsGeo = new THREE.BoxGeometry(0.44, 0.72, 0.24);

  // Screen-projected DOM overlay pool
  private readonly overlayRoot: HTMLElement | null;
  private readonly floatingTexts: FloatingText[] = [];
  private readonly staticLabelLayer: HTMLDivElement | null = null;
  private readonly floatTextLayer: HTMLDivElement | null = null;
  private readonly labelPool: HTMLDivElement[] = [];
  private readonly hpBarPool: Array<{ wrap: HTMLDivElement; fill: HTMLDivElement; ward: HTMLDivElement }> = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();
  private readonly tmpVec = new THREE.Vector3();
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  // Shared disposable geometries for pickups & zones
  private readonly pickupCubeGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly pickupCoinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 8);
  private readonly beamColGeo = new THREE.CylinderGeometry(0.08, 0.24, 3.6, 8, 1, true);

  private readonly telegraphRingGeo = new THREE.RingGeometry(0.92, 1, 48);
  private readonly telegraphThickRingGeo = new THREE.RingGeometry(0.84, 1, 48);
  private readonly telegraphPool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly safeSectorGeo = new THREE.RingGeometry(0.06, 1, 28, 1, -INK_GAP_HALF_ANGLE, INK_GAP_HALF_ANGLE * 2);
  private readonly dangerSectorGeo = new THREE.RingGeometry(
    0.06,
    1,
    36,
    1,
    -(Math.PI * 0.5 - INK_GAP_HALF_ANGLE),
    Math.PI - INK_GAP_HALF_ANGLE * 2
  );
  private readonly telegraphFillGeo = new THREE.CircleGeometry(1.0, 32);
  private readonly telegraphDecalGeo = new THREE.PlaneGeometry(2.0, 2.0);
  private readonly telegraphLaneGeo = new THREE.PlaneGeometry(1.0, 1.0).translate(0.5, 0, 0);
  private readonly telegraphPillarGeo = new THREE.CylinderGeometry(0.16, 0.58, 3.6, 12, 1, true).translate(0, 1.8, 0);
  private readonly arenaClipPlanes: THREE.Plane[] = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), 100),
  ];
  private arenaClipFloorSig = '';

  private readonly reticleImpactTex = createTelegraphReticleTexture('impact');
  private readonly reticleSummonTex = createTelegraphReticleTexture('summon');
  private readonly reticleWhirlTex = createTelegraphReticleTexture('whirlwind');
  private readonly dangerLaneTex = createTelegraphLaneTexture('danger');
  private readonly safeLaneTex = createTelegraphLaneTexture('safe');
  private bossChargeSparkTimer = 0;

  constructor() {
    this.particles = new VoxelParticlePool(280);
    this.group.add(this.particles.mesh);
    this.group.add(this.dynamicTelegraphs);
    this.group.add(this.pickupGroup);

    // 1. Instanced Player Projectiles (1 draw call for up to 180 projectiles!)
    const pProjGeo = new THREE.OctahedronGeometry(0.2, 0);
    const pProjMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.playerProjMesh = new THREE.InstancedMesh(pProjGeo, pProjMat, MAX_PLAYER_PROJS);
    this.playerProjMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.playerProjMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PLAYER_PROJS; i++) {
      this.playerProjMesh.setMatrixAt(i, this.zeroMat);
      this.playerProjMesh.setColorAt(i, this.tmpCol.setHex(0x38bdf8));
    }
    this.group.add(this.playerProjMesh);

    // 2. Instanced Enemy Bullets (High-Contrast Inner Bright White + Outer Saturated Glow = 2 draw calls!)
    const eCoreGeo = new THREE.SphereGeometry(0.16, 8, 6);
    const eCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8f0 });
    this.enemyProjCore = new THREE.InstancedMesh(eCoreGeo, eCoreMat, MAX_ENEMY_PROJS);
    this.enemyProjCore.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyProjCore.frustumCulled = false;

    const eGlowGeo = new THREE.SphereGeometry(0.26, 8, 6);
    const eGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enemyProjGlow = new THREE.InstancedMesh(eGlowGeo, eGlowMat, MAX_ENEMY_PROJS);
    this.enemyProjGlow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyProjGlow.frustumCulled = false;

    for (let i = 0; i < MAX_ENEMY_PROJS; i++) {
      this.enemyProjCore.setMatrixAt(i, this.zeroMat);
      this.enemyProjGlow.setMatrixAt(i, this.zeroMat);
      this.enemyProjGlow.setColorAt(i, this.tmpCol.setHex(0xff5252));
    }
    this.group.add(this.enemyProjCore, this.enemyProjGlow);

    // 3. Up to 5 Soul Orbs
    const orbGeo = new THREE.OctahedronGeometry(0.18, 0);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.visible = false;
      this.soulOrbMeshes.push(m);
      this.group.add(m);
    }

    // 4. DOM Overlay Root
    this.overlayRoot = typeof document !== 'undefined' ? document.getElementById('world-overlay-root') : null;
    if (this.overlayRoot) {
      this.overlayRoot.innerHTML = '';
      this.staticLabelLayer = document.createElement('div');
      this.staticLabelLayer.className = 'wov-layer';
      this.floatTextLayer = document.createElement('div');
      this.floatTextLayer.className = 'wov-layer';
      this.overlayRoot.appendChild(this.staticLabelLayer);
      this.overlayRoot.appendChild(this.floatTextLayer);
    }
  }

  clearWorld(): void {
    this.particles.clear();
    for (const s of this.slashes) {
      this.group.remove(s.group);
      s.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      s.outerMat.dispose();
      s.innerMat.dispose();
    }
    this.slashes.length = 0;

    for (const a of this.afterimages) {
      this.group.remove(a.group);
      a.mat.dispose();
    }
    this.afterimages.length = 0;

    for (const r of this.rings) {
      this.group.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mat.dispose();
    }
    this.rings.length = 0;

    for (const b of this.beams) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mat.dispose();
    }
    this.beams.length = 0;

    for (const l of this.lightnings) {
      this.group.remove(l.line);
      l.line.geometry.dispose();
      l.mat.dispose();
    }
    this.lightnings.length = 0;

    for (const pv of this.pickupVisuals.values()) {
      this.pickupGroup.remove(pv.group);
    }
    this.pickupVisuals.clear();

    for (const ft of this.floatingTexts) {
      ft.el.remove();
    }
    this.floatingTexts.length = 0;
    this.hideAllStaticLabels();
  }

  consumeEvents(events: SimPresentationEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'burst') {
        const wx = ev.x / TILE_SIZE;
        const wz = ev.y / TILE_SIZE;
        const spd = Math.min(8.5, Math.max(1.8, ev.speed / 42));
        this.particles.spawnBurst(wx, 0.55, wz, [ev.color, 0xfff8dc], Math.min(34, ev.count), spd, 0.08, 0.16);
      } else if (ev.type === 'slash') {
        this.spawnSlash(
          ev.x / TILE_SIZE,
          ev.y / TILE_SIZE,
          ev.angle,
          ev.radius / TILE_SIZE,
          ev.arc,
          ev.color,
          ev.life,
          ev.dir ?? 1
        );
      } else if (ev.type === 'ring') {
        this.spawnRing(ev.x / TILE_SIZE, ev.y / TILE_SIZE, ev.radius / TILE_SIZE, ev.color, ev.life);
      } else if (ev.type === 'beam') {
        this.spawnBeam(
          ev.x1 / TILE_SIZE,
          ev.y1 / TILE_SIZE,
          ev.x2 / TILE_SIZE,
          ev.y2 / TILE_SIZE,
          Math.max(0.14, ev.width / TILE_SIZE),
          ev.color,
          ev.life
        );
      } else if (ev.type === 'lightning') {
        this.spawnLightning(ev.points, ev.color, ev.life);
      } else if (ev.type === 'afterimage') {
        this.spawnAfterimageGhost(ev.x / TILE_SIZE, ev.y / TILE_SIZE, ev.yaw ?? 0, ev.tint ?? 0x5ae2ff);
        this.particles.spawnBurst(
          ev.x / TILE_SIZE,
          0.65,
          ev.y / TILE_SIZE,
          [ev.tint ?? 0x5ae2ff, 0xf7c954],
          5,
          1.35,
          0.09,
          0.16,
          { gravity: -4, lifeMin: 0.18, lifeMax: 0.3, liftMin: 0.3, liftMax: 1.1 }
        );
      } else if (ev.type === 'text') {
        this.spawnFloatingText(ev.x / TILE_SIZE, 1.55, ev.y / TILE_SIZE, ev.text, ev.color, ev.size);
      }
    }
  }

  spawnFootstepDust(wx: number, wz: number): void {
    this.particles.spawnBurst(wx, 0.08, wz, [0xd6c3a5, 0xbfa98b], 3, 0.9, 0.05, 0.09, {
      gravity: -6,
      liftMin: 0.4,
      liftMax: 1.0,
      lifeMin: 0.22,
      lifeMax: 0.38,
      spread: 0.22,
    });
  }

  spawnEnemyShatter(wx: number, wz: number, colors: number[], isBoss: boolean): void {
    this.particles.spawnBurst(
      wx,
      isBoss ? 1.2 : 0.65,
      wz,
      colors,
      isBoss ? 52 : 24,
      isBoss ? 7.8 : 4.8,
      isBoss ? 0.14 : 0.09,
      isBoss ? 0.28 : 0.18,
      {
        liftMin: isBoss ? 4.2 : 2.8,
        liftMax: isBoss ? 9.5 : 6.6,
        lifeMin: 0.65,
        lifeMax: 1.35,
        spread: isBoss ? 1.1 : 0.45,
      }
    );
  }

  private spawnAfterimageGhost(wx: number, wz: number, yaw: number, tint: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const g = new THREE.Group();
    const legs = new THREE.Mesh(this.ghostLegsGeo, mat);
    legs.position.y = 0.36;
    const torso = new THREE.Mesh(this.ghostTorsoGeo, mat);
    torso.position.y = 1.08;
    torso.rotation.x = 0.32;
    const head = new THREE.Mesh(this.ghostHeadGeo, mat);
    head.position.set(0, 1.66, 0.08);
    g.add(legs, torso, head);
    g.position.set(wx, 0, wz);
    g.rotation.y = yaw;
    this.group.add(g);
    this.afterimages.push({ group: g, mat, life: 0.28, maxLife: 0.28 });
  }

  private spawnSlash(
    wx: number,
    wz: number,
    simAngle: number,
    radius: number,
    arc: number,
    color: number,
    life: number,
    dir: 1 | -1 = 1
  ): void {
    const outerInnerR = Math.max(0.25, radius * 0.42);
    const outerGeo = new THREE.RingGeometry(outerInnerR, radius, 22, 1, -arc * 0.5, arc);
    const outerMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerGeo = new THREE.RingGeometry(radius * 0.74, radius * 1.02, 22, 1, -arc * 0.44, arc * 0.88);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xfff7d6,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const g = new THREE.Group();
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.z = 0.03;
    g.add(outerMesh, innerMesh);

    g.rotation.order = 'YXZ';
    g.rotation.x = -Math.PI * 0.5;
    // Slight diagonal tilt that alternates cleanly between L/R swings!
    g.rotation.y = dir * 0.14;
    g.rotation.z = -simAngle - dir * 0.32;
    g.position.set(wx, 0.9, wz);
    this.group.add(g);
    this.slashes.push({
      group: g,
      outerMat,
      innerMat,
      life,
      maxLife: Math.max(0.05, life),
      baseYaw: -simAngle,
      dir,
    });
  }

  private spawnRing(wx: number, wz: number, maxRadius: number, color: number, life: number): void {
    const geo = new THREE.RingGeometry(0.78, 1.0, 28);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(wx, 0.08, wz);
    mesh.scale.setScalar(0.18);
    this.group.add(mesh);
    this.rings.push({ mesh, mat, life, maxLife: Math.max(0.08, life), maxRadius });
  }

  private spawnBeam(x1: number, z1: number, x2: number, z2: number, width: number, color: number, life: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(0.2, Math.hypot(dx, dz));
    const geo = new THREE.CylinderGeometry(width * 0.5, width * 0.5, len, 8);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x1 + x2) * 0.5, 0.92, (z1 + z2) * 0.5);
    const yaw = Math.atan2(dx, dz);
    mesh.rotation.set(Math.PI * 0.5, yaw, 0);
    mesh.rotation.order = 'YXZ';
    this.group.add(mesh);
    this.beams.push({ mesh, mat, life, maxLife: Math.max(0.06, life) });
  }

  private spawnLightning(points: Array<{ x: number; y: number }>, color: number, life: number): void {
    if (points.length < 2) return;
    const verts: THREE.Vector3[] = [];
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      const wx = pt.x / TILE_SIZE;
      const wz = pt.y / TILE_SIZE;
      verts.push(new THREE.Vector3(wx, 1.0 + (Math.random() - 0.5) * 0.25, wz));
      if (i < points.length - 1) {
        const next = points[i + 1];
        const mx = (wx + next.x / TILE_SIZE) * 0.5 + (Math.random() - 0.5) * 0.4;
        const mz = (wz + next.y / TILE_SIZE) * 0.5 + (Math.random() - 0.5) * 0.4;
        verts.push(new THREE.Vector3(mx, 1.15 + Math.random() * 0.25, mz));
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(verts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this.lightnings.push({ line, mat, life, maxLife: Math.max(0.06, life) });
  }

  private spawnFloatingText(x: number, y: number, z: number, text: string, color: string, size: number): void {
    if (!this.floatTextLayer) return;
    if (this.floatingTexts.length >= 42) {
      const old = this.floatingTexts.shift();
      old?.el.remove();
    }
    const el = document.createElement('div');
    el.className = size >= 18 ? 'wov-dmg crit' : 'wov-dmg';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${Math.max(12, Math.min(26, Math.round(size * 0.96)))}px`;
    this.floatTextLayer.appendChild(el);
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 0.35,
      y,
      z: z + (Math.random() - 0.5) * 0.2,
      vy: size >= 18 ? 3.2 : 2.35,
      text,
      color,
      size,
      life: 0.78,
      maxLife: 0.78,
      el,
    });
  }

  update(dt: number, time: number, sim: GameSimulation): void {
    this.particles.update(dt);

    // 1. Update transient slashes, dash afterimages, rings, beams, lightnings
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.group.remove(s.group);
        s.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
        s.outerMat.dispose();
        s.innerMat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      const sweep = 1 - Math.pow(1 - t, 2.6);
      s.outerMat.opacity = (1 - t) * 0.86;
      s.innerMat.opacity = Math.max(0, 1 - t * 1.35) * 0.96;
      s.group.scale.setScalar(0.84 + sweep * 0.34);
      s.group.rotation.z = s.baseYaw + (sweep - 0.48) * 0.78 * s.dir;
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.group.remove(a.group);
        a.mat.dispose();
        this.afterimages.splice(i, 1);
        continue;
      }
      const r = a.life / a.maxLife;
      a.mat.opacity = r * 0.48;
      a.group.scale.setScalar(0.92 + r * 0.08);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.group.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 2.4);
      r.mesh.scale.setScalar(Math.max(0.15, r.maxRadius * eased));
      r.mat.opacity = (1 - t) * 0.82;
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      const ratio = b.life / b.maxLife;
      b.mat.opacity = ratio * 0.95;
      b.mesh.scale.set(ratio, 1, ratio);
    }

    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.group.remove(l.line);
        l.line.geometry.dispose();
        l.mat.dispose();
        this.lightnings.splice(i, 1);
        continue;
      }
      l.mat.opacity = l.life / l.maxLife;
    }

    // 2. Sync Instanced Player Projectiles
    let pIdx = 0;
    sim.playerProjs.forEachActive((pr) => {
      if (pIdx >= MAX_PLAYER_PROJS) return;
      const wx = pr.x / TILE_SIZE;
      const wz = pr.y / TILE_SIZE;
      const ang = Math.atan2(pr.vy, pr.vx);
      const yaw = Math.PI * 0.5 - ang;
      const sc = Math.max(0.65, pr.radius / 6.5);
      this.dummy.position.set(wx, 0.92, wz);
      this.dummy.rotation.set(0, yaw, time * 8);
      if (pr.shape === 'star_orb') {
        this.dummy.scale.set(sc * 1.25, sc * 1.25, sc * 1.25);
      } else {
        this.dummy.scale.set(sc * 0.9, sc * 0.9, sc * 1.45);
      }
      this.dummy.updateMatrix();
      this.playerProjMesh.setMatrixAt(pIdx, this.dummy.matrix);
      this.playerProjMesh.setColorAt(pIdx, this.tmpCol.setHex(pr.color));
      pIdx++;
    });
    for (let i = pIdx; i < MAX_PLAYER_PROJS; i++) {
      this.playerProjMesh.setMatrixAt(i, this.zeroMat);
    }
    this.playerProjMesh.instanceMatrix.needsUpdate = true;
    if (this.playerProjMesh.instanceColor) this.playerProjMesh.instanceColor.needsUpdate = true;

    // 3. Sync Instanced Enemy Bullets
    let eIdx = 0;
    sim.enemyProjs.forEachActive((pr) => {
      if (eIdx >= MAX_ENEMY_PROJS) return;
      const wx = pr.x / TILE_SIZE;
      const wz = pr.y / TILE_SIZE;
      const sc = Math.max(0.85, pr.radius / 7.0);
      this.dummy.position.set(wx, 0.9, wz);
      this.dummy.rotation.set(time * 5, time * 7, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.enemyProjCore.setMatrixAt(eIdx, this.dummy.matrix);
      this.enemyProjGlow.setMatrixAt(eIdx, this.dummy.matrix);
      this.enemyProjGlow.setColorAt(eIdx, this.tmpCol.setHex(pr.color));
      eIdx++;
    });
    for (let i = eIdx; i < MAX_ENEMY_PROJS; i++) {
      this.enemyProjCore.setMatrixAt(i, this.zeroMat);
      this.enemyProjGlow.setMatrixAt(i, this.zeroMat);
    }
    this.enemyProjCore.instanceMatrix.needsUpdate = true;
    this.enemyProjGlow.instanceMatrix.needsUpdate = true;
    if (this.enemyProjGlow.instanceColor) this.enemyProjGlow.instanceColor.needsUpdate = true;

    // 4. Sync Soul Orbs
    const orbs = sim.player.orbPositions;
    for (let i = 0; i < this.soulOrbMeshes.length; i++) {
      const m = this.soulOrbMeshes[i];
      if (sim.sceneMode === 'dungeon' && i < orbs.length) {
        m.visible = true;
        m.position.set(orbs[i].x / TILE_SIZE, 0.95 + Math.sin(time * 6 + i) * 0.14, orbs[i].y / TILE_SIZE);
        m.rotation.y = time * 4 + i;
      } else {
        m.visible = false;
      }
    }

    // 5. Sync Ground Telegraphs (Enemy Bombs, Spawn Portals, Gravity Traps, Meteors, Burning Grounds)
    this.syncDynamicTelegraphs(sim, dt, time);

    // 6. Sync Pickups & Cathedral Rarity Loot Pillars
    this.syncPickups(sim, time);

    // 7. Advance Floating Text parabolic hop physics
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy -= 5.2 * dt; // Crisp gravity arc for lively damage number bounce!
    }
  }

  private syncDynamicTelegraphs(sim: GameSimulation, dt: number, time: number): void {
    let used = 0;
    for (const m of this.telegraphPool) m.visible = false;
    if (sim.sceneMode !== 'dungeon') return;

    // Keep all ground telegraphs clipped razor-sharp inside the library room's walkable walls (zero void bleed!)
    if (sim.floor) {
      const sig = `${sim.floor.floorIndex}_${sim.floor.seed}_${sim.floor.grid.cols}_${sim.floor.grid.rows}`;
      if (sig !== this.arenaClipFloorSig) {
        this.arenaClipFloorSig = sig;
        const g = sim.floor.grid;
        let minX = g.cols;
        let maxX = 0;
        let minZ = g.rows;
        let maxZ = 0;
        for (let ty = 0; ty < g.rows; ty++) {
          for (let tx = 0; tx < g.cols; tx++) {
            const tile = g.get(tx, ty);
            if (tile === TileType.FLOOR || tile === TileType.PILLAR || tile === TileType.BOOKSHELF) {
              if (tx < minX) minX = tx;
              if (tx + 1 > maxX) maxX = tx + 1;
              if (ty < minZ) minZ = ty;
              if (ty + 1 > maxZ) maxZ = ty + 1;
            }
          }
        }
        if (maxX <= minX) {
          minX = 1;
          maxX = g.cols - 1;
          minZ = 1;
          maxZ = g.rows - 1;
        }
        this.arenaClipPlanes[0].constant = -(minX + 0.02);
        this.arenaClipPlanes[1].constant = maxX - 0.02;
        this.arenaClipPlanes[2].constant = -(minZ + 0.02);
        this.arenaClipPlanes[3].constant = maxZ - 0.02;
      }
    }

    this.dangerLaneTex.repeat.set(3.2, 1);
    this.dangerLaneTex.offset.set(-time * 2.1, 0);
    this.safeLaneTex.repeat.set(3.4, 1);
    this.safeLaneTex.offset.set(-time * 1.65, 0);

    const acquire = (
      geo: THREE.BufferGeometry,
      color: number,
      opacity: number,
      opts?: { map?: THREE.Texture | null; additive?: boolean; order?: number }
    ): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => {
      let mesh = this.telegraphPool[used++];
      if (!mesh) {
        mesh = new THREE.Mesh(
          geo,
          new THREE.MeshBasicMaterial({
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
            clippingPlanes: this.arenaClipPlanes,
          })
        );
        this.dynamicTelegraphs.add(mesh);
        this.telegraphPool.push(mesh);
      }
      mesh.geometry = geo;
      mesh.visible = true;
      const mat = mesh.material;
      const nextMap = opts?.map ?? null;
      if (mat.map !== nextMap) {
        mat.map = nextMap;
        mat.needsUpdate = true;
      }
      const nextBlend = opts?.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      if (mat.blending !== nextBlend) {
        mat.blending = nextBlend;
        mat.needsUpdate = true;
      }
      mat.color.setHex(color);
      mat.opacity = opacity;
      mesh.renderOrder = opts?.order ?? 1;
      return mesh;
    };

    const addFlat = (
      geo: THREE.BufferGeometry,
      wx: number,
      wy: number,
      wz: number,
      sx: number,
      sy: number,
      rotZ: number,
      color: number,
      opacity: number,
      opts?: { map?: THREE.Texture | null; additive?: boolean; order?: number }
    ) => {
      const m = acquire(geo, color, opacity, opts);
      m.position.set(wx, wy, wz);
      m.rotation.set(-Math.PI * 0.5, 0, rotZ);
      m.scale.set(Math.max(0.02, sx), Math.max(0.02, sy), 1);
    };

    const addPillar = (
      wx: number,
      wz: number,
      radXZ: number,
      scaleY: number,
      color: number,
      opacity: number,
      rotY = 0
    ) => {
      const m = acquire(this.telegraphPillarGeo, color, opacity, { additive: true, order: 4 });
      m.position.set(wx, 0.05, wz);
      m.rotation.set(0, rotY, 0);
      m.scale.set(Math.max(0.03, radXZ), Math.max(0.2, scaleY), Math.max(0.03, radXZ));
    };

    const boss = sim.activeBoss;
    const bossAlive = boss && boss.hp > 0 ? boss : null;
    if (bossAlive) {
      const bx = bossAlive.x / TILE_SIZE;
      const bz = bossAlive.y / TILE_SIZE;
      const st = bossAlive.aiState;

      // Converging charge sparks on the Boss during any windup so the silhouette telegraphs immediately
      if (st.endsWith('_windup') || st === 'ink_wave_second') {
        this.bossChargeSparkTimer -= dt;
        if (this.bossChargeSparkTimer <= 0) {
          this.bossChargeSparkTimer = 0.11;
          const sparkCols =
            st === 'summon_windup'
              ? [0xc084fc, 0xf5d0fe]
              : st === 'ink_wave_windup' || st === 'ink_wave_second'
                ? [0x6df5d4, 0xf43f5e, 0x818cf8]
                : [0xff5a45, 0xfde047];
          this.particles.spawnBurst(bx, 1.35, bz, sparkCols, 5, 2.1, 0.07, 0.13, {
            gravity: 3.8,
            liftMin: 0.4,
            liftMax: 1.8,
            lifeMin: 0.25,
            lifeMax: 0.42,
            spread: 1.15,
          });
        }
      }

      // 1. Phase 3 Full-Screen Ink Wave: Crimson-Indigo DANGER Sectors + Luminous Cyan SAFE Corridors + Guard Rails!
      if (st === 'ink_wave_windup' || st === 'ink_wave_second') {
        const second = st === 'ink_wave_second';
        const maxDur = second ? 0.55 : 1.05;
        const prog = Math.max(0, Math.min(1, 1 - bossAlive.aiSubTimer / maxDur));
        const a = inkGapDirection(bossAlive.aimAngle, second);
        const arenaR = 11.4;
        const pulse = 0.5 + 0.5 * Math.sin(time * 18);

        // Huge Crimson/Indigo DANGER sectors covering every non-safe angle!
        for (const dangerDir of [a + Math.PI * 0.5, a - Math.PI * 0.5]) {
          addFlat(
            this.dangerSectorGeo,
            bx,
            0.058,
            bz,
            arenaR,
            arenaR,
            -dangerDir,
            0xe11d48,
            0.22 + prog * 0.22 + pulse * 0.06,
            { order: 1 }
          );
          // Expanding charge-up wave arc sweeping across the danger sectors toward launch!
          addFlat(
            this.dangerSectorGeo,
            bx,
            0.066,
            bz,
            arenaR * Math.max(0.18, prog),
            arenaR * Math.max(0.18, prog),
            -dangerDir,
            0xff4d6d,
            0.28 + prog * 0.24,
            { additive: true, order: 2 }
          );
        }

        // Luminous Jade-Cyan SAFE Corridors + Scrolling Safe Chevrons + 4 Razor-Sharp Side Guard Rails!
        for (const safeDir of [a, a + Math.PI]) {
          addFlat(
            this.safeSectorGeo,
            bx,
            0.074,
            bz,
            arenaR,
            arenaR,
            -safeDir,
            0x2dd4bf,
            0.34 + pulse * 0.14,
            { additive: true, order: 3 }
          );
          // Outward-scrolling safe guide chevron ribbon down the middle of the safe gap
          addFlat(
            this.telegraphLaneGeo,
            bx,
            0.084,
            bz,
            arenaR * 0.92,
            1.75,
            -safeDir,
            0xa7ffeb,
            0.66 + pulse * 0.24,
            { map: this.safeLaneTex, additive: true, order: 4 }
          );
          // Crisp twin boundary guard rails marking the exact edges of safety!
          for (const edgeSign of [-1, 1]) {
            addFlat(
              this.telegraphLaneGeo,
              bx,
              0.088,
              bz,
              arenaR,
              0.15,
              -(safeDir + edgeSign * INK_GAP_HALF_ANGLE),
              0xe0fff8,
              0.88,
              { additive: true, order: 5 }
            );
          }
        }

        // Boss center expanding launch pulse ring + vertical beacon
        const launchR = 1.6 + prog * (arenaR - 1.6);
        addFlat(
          this.telegraphThickRingGeo,
          bx,
          0.092,
          bz,
          launchR,
          launchR,
          0,
          prog > 0.8 ? 0xfff3b0 : 0xff4d6d,
          0.72 + prog * 0.25,
          { additive: true, order: 5 }
        );
        addPillar(bx, bz, 1.35 * (1.15 - prog * 0.55), 1.25, 0xf43f5e, 0.28 + prog * 0.3, time * 2);
      }

      // 2. Aimed Laser Corridor Lanes (Grimoire Ink Triple Burst = 3 lanes; Catalog Keeper Ink Bolt = 1 lane)
      if (st === 'ink_burst_windup' || st === 'catalog_ink_windup') {
        const prog = Math.max(0, Math.min(1, 1 - bossAlive.aiSubTimer / 0.85));
        const locked = bossAlive.aiSubTimer <= 0.28;
        const laneAngles =
          st === 'ink_burst_windup'
            ? [bossAlive.aimAngle - 0.2, bossAlive.aimAngle, bossAlive.aimAngle + 0.2]
            : [bossAlive.aimAngle];
        const laneColor = locked ? 0xfff0a6 : 0xff4742;
        const laneLen = 10.6;
        const laneW = locked ? 0.62 : 0.52 + prog * 0.14;
        for (const la of laneAngles) {
          addFlat(
            this.telegraphLaneGeo,
            bx,
            0.076,
            bz,
            laneLen,
            laneW,
            -la,
            laneColor,
            locked ? 0.92 : 0.52 + prog * 0.36,
            { map: this.dangerLaneTex, additive: true, order: 4 }
          );
        }
      }

      // 3. Mini-Boss 360° Paper Whirlwind Cyclone Telegraph
      if (st === 'whirlwind_windup') {
        const prog = Math.max(0, Math.min(1, 1 - bossAlive.aiSubTimer / 0.85));
        const r = 4.6;
        addFlat(
          this.telegraphDecalGeo,
          bx,
          0.072,
          bz,
          r,
          r,
          time * 3.8,
          prog > 0.82 ? 0xfff2a8 : 0xff8c42,
          0.68 + prog * 0.28,
          { map: this.reticleWhirlTex, additive: true, order: 3 }
        );
        addFlat(
          this.telegraphThickRingGeo,
          bx,
          0.078,
          bz,
          r * Math.max(0.2, prog),
          r * Math.max(0.2, prog),
          0,
          0xfde047,
          0.85,
          { additive: true, order: 4 }
        );
        // 7 crossing full-diameter spoke beams (= 14 radial launch indicators!)
        for (let k = 0; k < 7; k++) {
          const sa = (k / 7) * Math.PI + time * 1.1;
          addFlat(
            this.telegraphLaneGeo,
            bx - Math.cos(sa) * r,
            0.075,
            bz - Math.sin(sa) * r,
            r * 2,
            0.13,
            -sa,
            0xffd166,
            0.42 + prog * 0.45,
            { additive: true, order: 4 }
          );
        }
      }
    }

    // 4. All Ground Zones (`enemy_bomb` slams / Page-Blade drops & `boss_telegraph` rings)
    for (const z of sim.zones) {
      const wx = z.x / TILE_SIZE;
      const wz = z.y / TILE_SIZE;
      const r = z.radius / TILE_SIZE;
      const prog = Math.max(0, Math.min(1, 1 - z.life / Math.max(0.05, z.maxLife)));
      const style = z.style ?? (z.kind === 'enemy_bomb' ? 'impact' : 'impact');

      if (style === 'summon') {
        // Royal Violet Summoning Sigil (clearly distinct from red damage zones!)
        addFlat(
          this.telegraphDecalGeo,
          wx,
          0.068,
          wz,
          r,
          r,
          time * 1.8,
          0xd8b4fe,
          0.58 + prog * 0.34,
          { map: this.reticleSummonTex, additive: true, order: 3 }
        );
        addFlat(
          this.telegraphRingGeo,
          wx,
          0.074,
          wz,
          r * (1.06 - prog * 0.14),
          r * (1.06 - prog * 0.14),
          0,
          0xc084fc,
          0.85,
          { additive: true, order: 4 }
        );
        addPillar(wx, wz, r * 0.42, 0.85 + prog * 0.45, 0xa855f7, 0.26 + prog * 0.26, time * 2.4);
      } else if (style === 'ink_wave' || style === 'whirlwind') {
        // Already rendered with full bespoke multi-layer boss telegraphs above; add crisp base aura under boss
        addFlat(
          this.telegraphRingGeo,
          wx,
          0.069,
          wz,
          r,
          r,
          0,
          style === 'ink_wave' ? 0xf43f5e : 0xf59e0b,
          0.55 + prog * 0.3,
          { additive: true, order: 2 }
        );
      } else if (style === 'aim_burst') {
        // Subtle crisp charge ring at Boss base complementing the directional laser lanes
        addFlat(
          this.telegraphThickRingGeo,
          wx,
          0.07,
          wz,
          r * (1.15 - prog * 0.35),
          r * (1.15 - prog * 0.35),
          0,
          prog > 0.7 ? 0xfff0a6 : 0xff5252,
          0.62 + prog * 0.32,
          { additive: true, order: 3 }
        );
      } else {
        // High-Contrast Impact Zone (`enemy_bomb`: Guard Slam, Mini-Boss Strike, Final Boss Page-Blade Drops!)
        const peakFlash = prog > 0.82 ? 0.5 + 0.5 * Math.sin(time * 48) : 0;
        const rimColor = peakFlash > 0.45 ? 0xfff5c0 : 0xff3b36;

        // Textured hazard reticle base (double ring + perimeter caution ticks + center crosshair)
        addFlat(
          this.telegraphDecalGeo,
          wx,
          0.066,
          wz,
          r,
          r,
          time * 0.75,
          rimColor,
          0.74 + prog * 0.24,
          { map: this.reticleImpactTex, order: 2 }
        );
        // Expanding inner countdown fill disc showing exact detonation timing
        addFlat(
          this.telegraphFillGeo,
          wx,
          0.071,
          wz,
          r * Math.max(0.06, prog),
          r * Math.max(0.06, prog),
          0,
          peakFlash > 0.45 ? 0xffd166 : 0xff3b36,
          0.22 + prog * 0.36,
          { additive: true, order: 3 }
        );
        // Bright leading charge ring sweeping outward to meet the outer rim!
        addFlat(
          this.telegraphRingGeo,
          wx,
          0.076,
          wz,
          r * Math.max(0.08, prog),
          r * Math.max(0.08, prog),
          0,
          0xfff0b8,
          0.92,
          { additive: true, order: 4 }
        );
        // Vertical 3D Plunge Beacon Column (tightens sharply right before blade/slam impact!)
        addPillar(
          wx,
          wz,
          r * (0.44 - prog * 0.3),
          0.9 + prog * 0.45,
          peakFlash > 0.45 ? 0xfff4c2 : 0xff5040,
          0.2 + prog * 0.45,
          time * 3.5
        );
      }
    }

    for (const sp of sim.spawnPortals) {
      const prog = 1 - sp.timer / Math.max(0.05, sp.maxTimer);
      const r = (sp.isBoss ? 2.1 : 0.95) * (0.4 + prog * 0.6);
      addFlat(this.telegraphRingGeo, sp.x / TILE_SIZE, 0.068, sp.y / TILE_SIZE, r, r, 0, sp.color, 0.78, {
        additive: true,
        order: 2,
      });
    }

    for (const gw of sim.gravityWells) {
      const r = gw.radius / TILE_SIZE;
      addFlat(this.telegraphRingGeo, gw.x / TILE_SIZE, 0.066, gw.y / TILE_SIZE, r, r, 0, 0xa855f7, 0.5, {
        additive: true,
        order: 2,
      });
      const innerR = r * (0.35 + 0.15 * Math.sin(time * 9));
      addFlat(this.telegraphFillGeo, gw.x / TILE_SIZE, 0.064, gw.y / TILE_SIZE, innerR, innerR, 0, 0xc084fc, 0.35, {
        order: 1,
      });
    }

    for (const os of sim.orbitalStrikes) {
      const r = os.radius / TILE_SIZE;
      const prog = 1 - os.delay / Math.max(0.05, os.maxDelay);
      addFlat(this.telegraphRingGeo, os.x / TILE_SIZE, 0.069, os.y / TILE_SIZE, r, r, 0, 0xf97316, 0.85, {
        additive: true,
        order: 3,
      });
      addFlat(
        this.telegraphFillGeo,
        os.x / TILE_SIZE,
        0.066,
        os.y / TILE_SIZE,
        r * prog,
        r * prog,
        0,
        0xfbbf24,
        0.38,
        { additive: true, order: 2 }
      );
    }

    for (const bg of sim.burningGrounds) {
      const r = bg.radius / TILE_SIZE;
      const pulse = 0.88 + Math.sin(time * 12) * 0.12;
      addFlat(this.telegraphRingGeo, bg.x / TILE_SIZE, 0.065, bg.y / TILE_SIZE, r, r, 0, 0xf97316, 0.56, {
        additive: true,
        order: 2,
      });
      addFlat(
        this.telegraphFillGeo,
        bg.x / TILE_SIZE,
        0.062,
        bg.y / TILE_SIZE,
        r * pulse,
        r * pulse,
        0,
        0xea580c,
        0.28,
        { order: 1 }
      );
    }
  }

  private syncPickups(sim: GameSimulation, time: number): void {
    const aliveIds = new Set<number>();
    for (const pk of sim.pickups) {
      aliveIds.add(pk.id);
      let vis = this.pickupVisuals.get(pk.id);
      if (!vis) {
        const g = new THREE.Group();
        let hex = 0xf7c954;
        if (pk.kind === 'xp') hex = 0x38bdf8;
        else if (pk.kind === 'credits') hex = 0xf7c954;
        else if (pk.kind === 'heart') hex = 0x4ade80;
        else if (pk.kind === 'material') hex = 0xf59e0b;
        else if (pk.kind === 'gem') {
          hex = pk.gemColor === 'red' ? 0xf87171 : pk.gemColor === 'blue' ? 0x60a5fa : 0x4ade80;
        } else if (pk.rarity) hex = RARITY_BEAM_HEX[pk.rarity];

        const coreMat = new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.9,
          roughness: 0.25,
          metalness: 0.4,
        });
        const core = new THREE.Mesh(pk.kind === 'credits' ? this.pickupCoinGeo : this.pickupCubeGeo, coreMat);
        core.position.y = 0.28;
        g.add(core);

        let beam: THREE.Mesh | undefined;
        if (pk.rarity && (pk.rarity === 'rare' || pk.rarity === 'epic' || pk.rarity === 'legendary')) {
          const bMat = new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity: pk.rarity === 'legendary' ? 0.36 : pk.rarity === 'epic' ? 0.28 : 0.2,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          beam = new THREE.Mesh(this.beamColGeo, bMat);
          beam.position.y = 1.85;
          g.add(beam);
        }
        this.pickupGroup.add(g);
        vis = { group: g, core, beam };
        this.pickupVisuals.set(pk.id, vis);
      }
      vis.group.position.set(pk.x / TILE_SIZE, 0, pk.y / TILE_SIZE);
      vis.core.position.y = 0.28 + Math.sin(time * 5.2 + pk.id) * 0.1;
      vis.core.rotation.y = time * 2.8 + pk.id;
      if (vis.beam) {
        const p = 0.9 + Math.sin(time * 4.5 + pk.id) * 0.12;
        vis.beam.scale.set(p, 1, p);
      }
    }

    for (const [id, vis] of this.pickupVisuals.entries()) {
      if (!aliveIds.has(id)) {
        this.pickupGroup.remove(vis.group);
        (vis.core.material as THREE.Material).dispose();
        if (vis.beam) (vis.beam.material as THREE.Material).dispose();
        this.pickupVisuals.delete(id);
      }
    }
  }

  private hideAllStaticLabels(): void {
    for (const el of this.labelPool) el.style.display = 'none';
    for (const bar of this.hpBarPool) bar.wrap.style.display = 'none';
  }

  private getLabelEl(index: number): HTMLDivElement | null {
    if (!this.staticLabelLayer) return null;
    while (this.labelPool.length <= index) {
      const el = document.createElement('div');
      el.className = 'wov-tag';
      el.style.display = 'none';
      this.staticLabelLayer.appendChild(el);
      this.labelPool.push(el);
    }
    return this.labelPool[index];
  }

  private getHpBarEl(index: number): { wrap: HTMLDivElement; fill: HTMLDivElement; ward: HTMLDivElement } | null {
    if (!this.staticLabelLayer) return null;
    while (this.hpBarPool.length <= index) {
      const wrap = document.createElement('div');
      wrap.className = 'wov-hp';
      wrap.style.display = 'none';
      const fill = document.createElement('div');
      fill.className = 'wov-hp-fill';
      const ward = document.createElement('div');
      ward.className = 'wov-ward-fill';
      wrap.appendChild(fill);
      wrap.appendChild(ward);
      this.staticLabelLayer.appendChild(wrap);
      this.hpBarPool.push({ wrap, fill, ward });
    }
    return this.hpBarPool[index];
  }

  private project(wx: number, wy: number, wz: number, cam: THREE.Camera, w: number, h: number): { sx: number; sy: number; ok: boolean } {
    this.tmpVec.set(wx, wy, wz).project(cam);
    const ok = this.tmpVec.z >= -1 && this.tmpVec.z <= 1;
    return {
      sx: (this.tmpVec.x * 0.5 + 0.5) * w,
      sy: (-this.tmpVec.y * 0.5 + 0.5) * h,
      ok,
    };
  }

  /**
   * Projects all overhead nameplates, HP bars, loot tags, and floating damage numbers
   * AFTER `camera.updateMatrixWorld(true)` so there is ZERO frame lag!
   */
  syncProjectedOverlay(
    sim: GameSimulation,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    heroX: number,
    heroZ: number
  ): void {
    if (!this.overlayRoot) return;
    if (sim.sceneMode === 'title') {
      this.hideAllStaticLabels();
      return;
    }

    let lblIdx = 0;
    let barIdx = 0;

    const placeTag = (wx: number, wy: number, wz: number, html: string, cls: string) => {
      const p = this.project(wx, wy, wz, camera, viewportW, viewportH);
      if (!p.ok) return;
      const el = this.getLabelEl(lblIdx++);
      if (!el) return;
      el.className = `wov-tag ${cls}`;
      if (el.innerHTML !== html) el.innerHTML = html;
      el.style.display = 'block';
      el.style.transform = `translate3d(${Math.round(p.sx)}px, ${Math.round(p.sy)}px, 0) translate(-50%, -100%)`;
    };

    // 1. Hero Title Overhead
    const titleDef = getTitleDef(sim.profile.activeTitleId);
    if (titleDef && (sim.sceneMode === 'town' || viewportH > 460)) {
      placeTag(heroX, 2.94, heroZ, `<span style="color:${titleDef.color}">【${titleDef.name}】</span>`, 'hero-title');
    }

    // 2. Town NPCs & Nearby [E] Prompt (clean stacked pill — zero overlap!)
    if (sim.sceneMode === 'town' && sim.town) {
      for (const npc of sim.town.npcs) {
        const isNear = sim.nearbyTownNpc?.id === npc.id;
        const headY = npc.id === 'portal_dungeon' ? 4.68 : npc.id.startsWith('portal') ? 3.4 : 2.35;
        const promptHtml = isNear ? `<div class="wov-e-pill">[E] 交互 · ${npc.name}</div>` : '';
        placeTag(
          npc.tileX,
          headY,
          npc.tileY,
          `${promptHtml}<div class="wov-npc-name">${npc.name}</div><div class="wov-npc-role">[${npc.roleTag}]</div>`,
          isNear ? 'npc-tag near' : 'npc-tag'
        );
      }
    }

    // 3. Dungeon Enemy HP Bars, Boss Overhead Cast Telegraph, Spire Portal Prompt & Loot Labels
    if (sim.sceneMode === 'dungeon') {
      const boss = sim.activeBoss;
      if (boss && boss.hp > 0) {
        const cast = this.resolveBossCastBadge(boss, sim);
        if (cast) {
          const headY = boss.isMiniBoss ? 3.55 : 3.75;
          const proj = this.project(boss.x / TILE_SIZE, headY, boss.y / TILE_SIZE, camera, viewportW, viewportH);
          // Avoid colliding with the top Boss HUD bar when the Boss stands right near the north edge
          if (proj.ok && proj.sy >= 168) {
            placeTag(
              boss.x / TILE_SIZE,
              headY,
              boss.y / TILE_SIZE,
              `<div class="wov-cast-title">${cast.title}</div><div class="wov-cast-bar"><div class="wov-cast-fill" style="width:${Math.round(cast.progress * 100)}%"></div></div>`,
              `boss-cast tone-${cast.tone}`
            );
          }
        }
      }
      for (const e of sim.enemies) {
        if (e.hp <= 0 || e.isBoss) continue;
        const wx = e.x / TILE_SIZE;
        const wz = e.y / TILE_SIZE;
        const p = this.project(wx, e.elite ? 2.64 : e.defId === 'paper_imp' ? 1.36 : 1.71, wz, camera, viewportW, viewportH);
        if (!p.ok) continue;
        const bar = this.getHpBarEl(barIdx++);
        if (!bar) continue;
        bar.wrap.className = e.elite ? 'wov-hp elite' : 'wov-hp';
        bar.wrap.style.display = 'block';
        bar.wrap.style.transform = `translate3d(${Math.round(p.sx)}px, ${Math.round(p.sy)}px, 0) translate(-50%, -100%)`;
        bar.fill.style.width = `${Math.max(0, Math.min(100, (e.hp / Math.max(1, e.maxHp)) * 100))}%`;
        bar.ward.style.width = '0%';
      }

      // Linear Old Library Stairs & Extraction Beacon (Floors 4 and 8)
      const run = sim.libraryRun;
      if (run) {
        const sx = run.stairsPos.x / TILE_SIZE;
        const sz = run.stairsPos.y / TILE_SIZE;
        const nearStairs = Math.hypot(heroX - sx, heroZ - sz) < 2.8;
        const stairsLbl =
          run.currentFloor >= run.maxFloors ? '凯旋阶梯（第一章通关）' : `下行楼梯 → 第 ${run.currentFloor + 1} 层`;
        if (run.floorCleared) {
          placeTag(
            sx,
            2.2,
            sz,
            `${nearStairs ? '<div class="wov-e-pill">[E] 踏入阶梯</div>' : ''}<div class="wov-npc-name">${stairsLbl}</div>`,
            nearStairs ? 'npc-tag near' : 'npc-tag'
          );
        } else if (nearStairs) {
          placeTag(sx, 2.1, sz, `<div class="wov-npc-role">请先肃清本层全部敌人</div>`, 'npc-tag');
        }

        if (run.extractPos) {
          const ex = run.extractPos.x / TILE_SIZE;
          const ez = run.extractPos.y / TILE_SIZE;
          const nearEx = Math.hypot(heroX - ex, heroZ - ez) < 2.8;
          if (run.floorCleared) {
            placeTag(
              ex,
              2.25,
              ez,
              `${nearEx ? '<div class="wov-e-pill">[E] 安全撤离（带走 100% 收获）</div>' : ''}<div class="wov-npc-name">星辉撤离阵</div>`,
              nearEx ? 'npc-tag near' : 'npc-tag'
            );
          } else if (nearEx) {
            placeTag(ex, 2.1, ez, `<div class="wov-npc-role">星辉撤离阵（清层后激活）</div>`, 'npc-tag');
          }
        }
      }

      // Notable Loot Labels (equip / gem / material)
      for (const pk of sim.pickups) {
        if (!pk.label) continue;
        const col = pk.rarity ? RARITY_META[pk.rarity].color : '#f7c954';
        placeTag(
          pk.x / TILE_SIZE,
          0.95,
          pk.y / TILE_SIZE,
          `<span style="color:${col}">${pk.label}</span>`,
          `loot-tag ${pk.rarity ?? 'common'}`
        );
      }
    }

    // Hide unused pooled static labels & HP bars
    for (let i = lblIdx; i < this.labelPool.length; i++) {
      this.labelPool[i].style.display = 'none';
    }
    for (let i = barIdx; i < this.hpBarPool.length; i++) {
      this.hpBarPool[i].wrap.style.display = 'none';
    }

    // 4. Update Floating Damage Numbers (elastic jump-pop scale!)
    for (const ft of this.floatingTexts) {
      const p = this.project(ft.x, ft.y, ft.z, camera, viewportW, viewportH);
      if (!p.ok) {
        ft.el.style.display = 'none';
        continue;
      }
      const elapsed = ft.maxLife - ft.life;
      const alpha = Math.min(1, ft.life / 0.22);
      const isCrit = ft.size >= 18;
      let pop = 1.0;
      if (elapsed < 0.08) {
        const u = elapsed / 0.08;
        pop = 0.65 + (isCrit ? 1.18 : 0.85) * u;
      } else if (elapsed < 0.22) {
        const u = (elapsed - 0.08) / 0.14;
        pop = (isCrit ? 1.83 : 1.5) - (isCrit ? 0.83 : 0.5) * (1 - Math.pow(1 - u, 2.4));
      }
      ft.el.style.display = 'block';
      ft.el.style.opacity = `${alpha.toFixed(2)}`;
      ft.el.style.transform = `translate3d(${Math.round(p.sx)}px, ${Math.round(p.sy)}px, 0) translate(-50%, -50%) scale(${pop.toFixed(2)})`;
    }
  }

  private resolveBossCastBadge(
    boss: EnemyEntity,
    sim: GameSimulation
  ): { title: string; progress: number; tone: 'danger' | 'safe' | 'summon' } | null {
    if (boss.staggerTimer > 0) return null;
    const st = boss.aiState;
    if (st === 'ink_wave_windup') {
      return {
        title: '全屏墨浪 · 躲入青色扇区！',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 1.05)),
        tone: 'safe',
      };
    }
    if (st === 'ink_wave_second') {
      return {
        title: '二段墨浪 · 安全区已旋转！',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.55)),
        tone: 'safe',
      };
    }
    if (st === 'ink_burst_windup') {
      return {
        title: boss.aiSubTimer <= 0.28 ? '墨弹三连 · 锁定！快侧移' : '墨弹三连 · 蓄力瞄准',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.85)),
        tone: 'danger',
      };
    }
    if (st === 'catalog_ink_windup') {
      return {
        title: '高能墨弹 · 避开射线',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.85)),
        tone: 'danger',
      };
    }
    if (st === 'whirlwind_windup') {
      return {
        title: '纸页旋风 · 360° 弹幕爆发',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.85)),
        tone: 'danger',
      };
    }
    if (st === 'strike_windup') {
      return {
        title: '目录重击 · 离开红圈',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.85)),
        tone: 'danger',
      };
    }
    if (st === 'summon_windup') {
      return {
        title: '召唤仪式 · 即将唤出随从',
        progress: Math.max(0, Math.min(1, 1 - boss.aiSubTimer / 0.9)),
        tone: 'summon',
      };
    }
    // Page-Blade falling zones spawned while Grimoire is in idle
    const bladeZone = sim.zones.find((z) => z.kind === 'enemy_bomb' && z.source?.includes('书页刀刃'));
    if (bladeZone) {
      return {
        title: '书页刀刃 · 躲避落点红圈',
        progress: Math.max(0, Math.min(1, 1 - bladeZone.life / Math.max(0.05, bladeZone.maxLife))),
        tone: 'danger',
      };
    }
    return null;
  }

  dispose(): void {
    this.clearWorld();
    this.particles.dispose();
    this.ghostHeadGeo.dispose();
    this.ghostTorsoGeo.dispose();
    this.ghostLegsGeo.dispose();
    this.playerProjMesh.geometry.dispose();
    (this.playerProjMesh.material as THREE.Material).dispose();
    this.enemyProjCore.geometry.dispose();
    (this.enemyProjCore.material as THREE.Material).dispose();
    this.enemyProjGlow.geometry.dispose();
    (this.enemyProjGlow.material as THREE.Material).dispose();
    this.pickupCubeGeo.dispose();
    this.pickupCoinGeo.dispose();
    this.beamColGeo.dispose();
    for (const mesh of this.telegraphPool) mesh.material.dispose();
    this.telegraphPool.length = 0;
    this.safeSectorGeo.dispose();
    this.dangerSectorGeo.dispose();
    this.telegraphRingGeo.dispose();
    this.telegraphThickRingGeo.dispose();
    this.telegraphFillGeo.dispose();
    this.telegraphDecalGeo.dispose();
    this.telegraphLaneGeo.dispose();
    this.telegraphPillarGeo.dispose();
    this.dangerLaneTex.dispose();
    this.safeLaneTex.dispose();
  }
}
