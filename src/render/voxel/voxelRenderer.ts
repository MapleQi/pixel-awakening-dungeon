import * as THREE from 'three';
import heroAcademySkinUrl from '../../assets/skins/hero_academy.png';
import userDefaultSkinUrl from '../../assets/user_mc_skin.png';
import { SimPresentationEvent } from '../../sim/core/types';
import { GameSimulation } from '../../sim/simulation';
import { TILE_SIZE } from '../../sim/world/tileGrid';
import { TitleBackdrop2D } from '../titleBackdrop2d';
import { UiIconRegistry } from '../uiIconRegistry';
import {
  createAcademyDefaultMcSkinCanvas,
  loadImageFromUrl,
  loadMcSkinPrefs,
  McSkinPreferences,
  McSkinPresetId,
  saveMcSkinPrefs,
} from './mcSkinLoader';
import { resolveHeroVoxelConfig, VoxelHeroRig } from './voxelHeroRig';
import { createVoxelEntityRig, preloadNpcSkins, VoxelRigHandle } from './voxelMobFactory';
import { disposeSubtreeGeometries } from './voxelOpt';
import {
  buildDungeonVoxelWorld,
  buildTitleDioramaWorld,
  buildTownVoxelWorld,
  BuiltVoxelWorld,
} from './voxelSceneBuilder';
import { VoxelVfxSystem } from './voxelVfx';

const CAMERA_PREFS_KEY = 'starlight_camera_prefs_v2';
const RENDER_DPR_KEY = 'starlight_render_dpr_v1';
const MIN_CAMERA_VIEW = 0.7;
const MAX_CAMERA_VIEW = 1.3;
const DEFAULT_CAMERA_VIEW = 1.0;

export type RenderDprSetting = 1.0 | 1.25 | 1.5;

export interface VoxelPerfStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  particles: number;
}

/**
 * Production Three.js 3D Minecraft Dungeons Voxel Renderer for 《星辉异象录》:
 * - Drop-in replacement for legacy `PixiRenderer` with 100% compatible contract
 * - Native 64x64 / 64x32 / 128x128 Minecraft Skin loading + form-fitting outer 3D RPG armor
 * - InstancedMesh 3D Town Plaza, Old Library galleries, and Live Rotating Title Diorama
 * - Single-draw-call GPU Particle Pool, Instanced Projectiles, and Frame-Exact Projected HUD Labels
 * - 1024x1024 PCFShadowMap with player-following tight frustum & configurable DPR budget (1.0 / 1.25 / 1.5)
 */
export class VoxelRenderer {
  readonly assets = new UiIconRegistry();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private accentPointLight!: THREE.PointLight;

  private heroRig!: VoxelHeroRig;
  private vfx!: VoxelVfxSystem;
  private titleBackdrop!: TitleBackdrop2D;
  private builtWorld: BuiltVoxelWorld | null = null;
  private worldSignature = '';

  // Live synced entities
  private readonly enemyRigs = new Map<number, VoxelRigHandle>();
  private readonly crateRigs = new Map<number, VoxelRigHandle>();
  private readonly chestRigs = new Map<number, VoxelRigHandle>();
  private readonly shrineRigs = new Map<string, VoxelRigHandle>();
  private stairsRig: VoxelRigHandle | null = null;
  private extractRig: VoxelRigHandle | null = null;
  private petRig: { id: string; handle: VoxelRigHandle } | null = null;
  private readonly entityGroup = new THREE.Group();

  // Camera, Raycast, & Shake State
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();
  private camFocusX = 0;
  private camFocusZ = 0;
  private camInitialized = false;
  private shakeTrauma = 0;
  private zoomPulse = 0;
  private elapsedTime = 0;
  private contextLost = false;
  private viewportW = 1280;
  private viewportH = 720;

  // User Preferences
  cameraViewSize = DEFAULT_CAMERA_VIEW;
  renderDpr: RenderDprSetting = 1.25;
  mcSkinPrefs: McSkinPreferences = loadMcSkinPrefs();

  private readonly bookCamera = new THREE.OrthographicCamera(-2.74, 2.74, 2.74, -2.74, 0.1, 45);
  // Title Screen Pointer Parallax
  pointerNormX = 0;
  pointerNormY = 0;

  // Live FPS / Draw Call Telemetry
  private fpsFrames = 0;
  private fpsAccum = 0;
  private cachedPerf: VoxelPerfStats = { fps: 60, drawCalls: 0, triangles: 0, particles: 0 };

  // Cached last config so skin updates can re-snapshot the Hero portrait cleanly
  private lastHeroCfg = {
    armorId: 'academy_default' as ReturnType<typeof resolveHeroVoxelConfig>['armorId'],
    weaponId: 'sword' as ReturnType<typeof resolveHeroVoxelConfig>['weaponId'],
    headgearId: 'none' as ReturnType<typeof resolveHeroVoxelConfig>['headgearId'],
    enchantTier: 0 as 0 | 1 | 2,
    accentColor: 0xf97316,
    showSkinOverlay: true,
  };

  constructor() {
    this.cameraViewSize = this.loadSavedCameraViewSize();
    this.renderDpr = this.loadSavedRenderDpr();
  }

  private loadSavedCameraViewSize(): number {
    try {
      const raw = window.localStorage.getItem(CAMERA_PREFS_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          return Math.max(MIN_CAMERA_VIEW, Math.min(MAX_CAMERA_VIEW, parsed));
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_CAMERA_VIEW;
  }

  private loadSavedRenderDpr(): RenderDprSetting {
    try {
      const raw = Number(window.localStorage.getItem(RENDER_DPR_KEY));
      if (raw === 1.0 || raw === 1.25 || raw === 1.5) return raw;
    } catch {
      // Ignore storage read errors
    }
    return 1.25;
  }

  setCameraViewSize(size: number): void {
    const clamped = Math.round(Math.max(MIN_CAMERA_VIEW, Math.min(MAX_CAMERA_VIEW, size)) * 100) / 100;
    this.cameraViewSize = clamped;
    try {
      window.localStorage.setItem(CAMERA_PREFS_KEY, String(clamped));
    } catch {
      // Ignore
    }
  }

  setRenderDpr(dpr: RenderDprSetting): void {
    this.renderDpr = dpr;
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.renderDpr));
      this.resize();
    }
    try {
      window.localStorage.setItem(RENDER_DPR_KEY, String(dpr));
    } catch {
      // Ignore
    }
  }

  getPerfStats(): VoxelPerfStats {
    return this.cachedPerf;
  }

  getSkinSummary(): { isSlim: boolean; isLegacy64x32: boolean } {
    return this.heroRig ? this.heroRig.getSkinSummary() : { isSlim: false, isLegacy64x32: false };
  }

  async init(canvas: HTMLCanvasElement): Promise<void> {
    await this.assets.loadUiIcons();

    this.viewportW = Math.max(320, window.innerWidth);
    this.viewportH = Math.max(240, window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.renderDpr));
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Context Loss & Recovery handling (per threejs-scene-setup best practices)
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.resize();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x191522);
    this.scene.fog = new THREE.FogExp2(0x191522, 0.017);

    this.camera = new THREE.PerspectiveCamera(34, this.viewportW / this.viewportH, 0.2, 110);

    // 3-Point Warm Arcane Lighting Rig (Hemisphere + Shadow-Casting Key Sun + 1 Pooled Accent Light)
    this.hemiLight = new THREE.HemisphereLight(0xcfe2ff, 0x4d3a2c, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    this.sunLight.position.set(10, 17, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    const sc = this.sunLight.shadow.camera;
    sc.near = 2;
    sc.far = 48;
    sc.left = -12;
    sc.right = 12;
    sc.top = 12;
    sc.bottom = -12;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.accentPointLight = new THREE.PointLight(0x38d9ff, 1.6, 8.5, 1.8);
    this.accentPointLight.position.set(0, 2.4, 0);
    this.scene.add(this.accentPointLight);

    this.heroRig = new VoxelHeroRig();
    this.vfx = new VoxelVfxSystem();
    this.titleBackdrop = new TitleBackdrop2D(
      document.getElementById('title-bg-canvas') as HTMLCanvasElement | null
    );
    this.heroRig.onFootstep = (wx, wz) => this.vfx.spawnFootstepDust(wx, wz);

    this.scene.add(this.entityGroup);
    this.scene.add(this.heroRig.root);
    this.scene.add(this.vfx.group);

    await Promise.all([this.applySavedMcSkin(), preloadNpcSkins()]);
    this.bakeAllEntityPortraits();

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  async applySavedMcSkin(): Promise<void> {
    const p = this.mcSkinPrefs;
    try {
      if (p.preset === 'custom' && p.customDataUrl) {
        const img = await loadImageFromUrl(p.customDataUrl);
        this.heroRig.setMinecraftSkin(img);
      } else if (p.preset === 'user_hoodie') {
        const img = await loadImageFromUrl(userDefaultSkinUrl);
        this.heroRig.setMinecraftSkin(img);
      } else {
        const img = await loadImageFromUrl(heroAcademySkinUrl);
        this.heroRig.setMinecraftSkin(img);
      }
    } catch {
      this.heroRig.setMinecraftSkin(createAcademyDefaultMcSkinCanvas());
    }
  }

  async setMcSkinPreset(preset: McSkinPresetId): Promise<void> {
    this.mcSkinPrefs = { ...this.mcSkinPrefs, preset };
    saveMcSkinPrefs(this.mcSkinPrefs);
    await this.applySavedMcSkin();
    this.bakeHeroPortraitOnly();
  }

  async setCustomMcSkinDataUrl(dataUrl: string): Promise<{ ok: boolean; isSlim: boolean; isLegacy64x32: boolean }> {
    try {
      const img = await loadImageFromUrl(dataUrl);
      const bundle = this.heroRig.setMinecraftSkin(img);
      this.mcSkinPrefs = {
        ...this.mcSkinPrefs,
        preset: 'custom',
        customDataUrl: dataUrl,
      };
      saveMcSkinPrefs(this.mcSkinPrefs);
      this.bakeHeroPortraitOnly();
      return { ok: true, isSlim: bundle.isSlim, isLegacy64x32: bundle.isLegacy64x32 };
    } catch {
      return { ok: false, isSlim: false, isLegacy64x32: false };
    }
  }

  setShowSkinOverlay(show: boolean): void {
    this.mcSkinPrefs = { ...this.mcSkinPrefs, showOverlay: show };
    saveMcSkinPrefs(this.mcSkinPrefs);
    this.bakeHeroPortraitOnly();
  }

  setHideOuterArmor(hide: boolean): void {
    this.mcSkinPrefs = { ...this.mcSkinPrefs, hideOuterArmor: hide };
    saveMcSkinPrefs(this.mcSkinPrefs);
    this.bakeHeroPortraitOnly();
  }

  /**
   * Renders crisp 128x128 transparent 3D isometric portraits directly from our real Three.js rigs
   * into `this.assets` so TitleScreen, PortalModal, QuestModal, and PetsTitlesModal show 100% matching 3D art!
   */
  private bakeAllEntityPortraits(): void {
    const keys: Array<{ key: string; camDist: number; targetY: number }> = [
      { key: 'pet_cat', camDist: 2.0, targetY: 0.45 },
      { key: 'pet_owl', camDist: 2.2, targetY: 1.05 },
      { key: 'pet_plane', camDist: 2.2, targetY: 1.1 },
      { key: 'npc_mentor', camDist: 3.6, targetY: 1.15 },
      { key: 'npc_blacksmith', camDist: 3.6, targetY: 1.15 },
      { key: 'npc_merchant', camDist: 3.6, targetY: 1.15 },
      { key: 'npc_armorer', camDist: 3.6, targetY: 1.15 },
      { key: 'mini_boss_catalog', camDist: 5.0, targetY: 1.65 },
      { key: 'boss_grimoire', camDist: 5.4, targetY: 1.75 },
      { key: 'boss_reactor', camDist: 5.8, targetY: 1.9 },
      { key: 'boss_coach', camDist: 6.0, targetY: 1.9 },
      { key: 'boss_clock', camDist: 6.2, targetY: 2.0 },
      { key: 'portal_tower', camDist: 5.2, targetY: 1.5 },
    ];

    this.runPortraitSnapshotSession((snap) => {
      this.snapshotHeroRig(snap);

      // 2. All NPCs, Pets, Bosses & Portals
      for (const item of keys) {
        const rig = createVoxelEntityRig(item.key);
        rig.update(0.016, 0.5);
        snap(item.key, rig.root, item.camDist, item.targetY);
        disposeSubtreeGeometries(rig.root);
      }
    });
  }

  refreshHeroPortrait(sim?: GameSimulation): void {
    if (sim) {
      this.lastHeroCfg = resolveHeroVoxelConfig(sim, this.mcSkinPrefs);
    }
    this.bakeHeroPortraitOnly();
  }

  private snapshotHeroRig(
    snap: (key: string, obj: THREE.Object3D, camDist: number, targetY: number) => void
  ): void {
    const heroParent = this.heroRig.root.parent;
    const saved = {
      x: this.heroRig.x,
      z: this.heroRig.z,
      vx: this.heroRig.vx,
      vz: this.heroRig.vz,
      yaw: this.heroRig.yaw,
      aimYaw: this.heroRig.aimYaw,
      attackTimer: this.heroRig.attackTimer,
      dashTimer: this.heroRig.dashTimer,
      skillTimer: this.heroRig.skillTimer,
      hitFlash: this.heroRig.hitFlash,
      hasShield: this.heroRig.hasShield,
      pos: this.heroRig.root.position.clone(),
      rot: this.heroRig.root.rotation.clone(),
    };

    this.heroRig.x = 0;
    this.heroRig.z = 0;
    this.heroRig.vx = 0;
    this.heroRig.vz = 0;
    this.heroRig.yaw = 0.32;
    this.heroRig.aimYaw = 0.32;
    this.heroRig.attackTimer = 0;
    this.heroRig.dashTimer = 0;
    this.heroRig.skillTimer = 0;
    this.heroRig.hitFlash = 0;
    this.heroRig.hasShield = false;
    this.heroRig.update(0.016, 0.6, {
      ...this.lastHeroCfg,
      armorId: this.mcSkinPrefs.hideOuterArmor ? 'none' : this.lastHeroCfg.armorId,
      headgearId: this.mcSkinPrefs.hideOuterArmor ? 'none' : this.lastHeroCfg.headgearId,
      showSkinOverlay: this.mcSkinPrefs.showOverlay,
    });
    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.set(0, 0.32, 0);

    snap('student', this.heroRig.root, 3.55, 1.08);

    this.heroRig.x = saved.x;
    this.heroRig.z = saved.z;
    this.heroRig.vx = saved.vx;
    this.heroRig.vz = saved.vz;
    this.heroRig.yaw = saved.yaw;
    this.heroRig.aimYaw = saved.aimYaw;
    this.heroRig.attackTimer = saved.attackTimer;
    this.heroRig.dashTimer = saved.dashTimer;
    this.heroRig.skillTimer = saved.skillTimer;
    this.heroRig.hitFlash = saved.hitFlash;
    this.heroRig.hasShield = saved.hasShield;
    this.heroRig.root.position.copy(saved.pos);
    this.heroRig.root.rotation.copy(saved.rot);
    if (heroParent) heroParent.add(this.heroRig.root);
  }

  private bakeHeroPortraitOnly(): void {
    if (!this.renderer || !this.heroRig || this.contextLost) return;
    this.runPortraitSnapshotSession((snap) => {
      this.snapshotHeroRig(snap);
    });
  }

  private runPortraitSnapshotSession(
    fn: (snap: (key: string, obj: THREE.Object3D, camDist: number, targetY: number) => void) => void
  ): void {
    const size = 192;
    const pScene = new THREE.Scene();
    const pCam = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    pScene.add(new THREE.HemisphereLight(0xdcebff, 0x5c4430, 1.35));
    const key = new THREE.DirectionalLight(0xfff4dd, 2.4);
    key.position.set(4, 7, 6);
    pScene.add(key);

    const prevPr = this.renderer.getPixelRatio();
    const prevAlpha = this.renderer.getClearAlpha();
    const prevShadow = this.renderer.shadowMap.enabled;
    const tmp2d = document.createElement('canvas');
    tmp2d.width = size;
    tmp2d.height = size;
    const ctx2d = tmp2d.getContext('2d')!;

    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.renderer.setClearColor(0x000000, 0);

    try {
      fn((keyName, obj, camDist, targetY) => {
        pScene.add(obj);
        pCam.position.set(camDist * 0.42, targetY + camDist * 0.34, camDist * 0.94);
        pCam.lookAt(0, targetY, 0);
        this.renderer.clear();
        this.renderer.render(pScene, pCam);
        ctx2d.clearRect(0, 0, size, size);
        ctx2d.drawImage(this.renderer.domElement, 0, 0, size, size);
        this.assets.setPortraitUrl(keyName, tmp2d.toDataURL('image/png'));
        pScene.remove(obj);
      });
    } finally {
      this.renderer.shadowMap.enabled = prevShadow;
      this.renderer.setClearAlpha(prevAlpha);
      this.renderer.setPixelRatio(prevPr);
      this.renderer.setSize(this.viewportW, this.viewportH, false);
    }
  }

  resize(): void {
    if (!this.renderer || !this.camera) return;
    this.viewportW = Math.max(320, window.innerWidth);
    this.viewportH = Math.max(240, window.innerHeight);
    this.camera.aspect = this.viewportW / this.viewportH;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.renderDpr));
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.titleBackdrop?.resize(this.viewportW, this.viewportH);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    if (!this.camera) return { x: 560, y: 380 };
    this.ndc.set((sx / Math.max(1, this.viewportW)) * 2 - 1, -(sy / Math.max(1, this.viewportH)) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
      return {
        x: this.rayHit.x * TILE_SIZE,
        y: this.rayHit.z * TILE_SIZE,
      };
    }
    return { x: this.camFocusX * TILE_SIZE, y: this.camFocusZ * TILE_SIZE };
  }

  consumeEvents(events: SimPresentationEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'shake') {
        this.shakeTrauma = Math.min(1.0, this.shakeTrauma + ev.mag * 0.085);
      } else if (ev.type === 'zoom_pulse') {
        this.zoomPulse = Math.min(0.14, this.zoomPulse + Math.abs(ev.amount) * 0.9);
      }
    }
    this.vfx?.consumeEvents(events);
  }

  spawnTitleBurst(screenX: number, screenY: number): void {
    this.titleBackdrop?.spawnClickBurst(screenX, screenY);
  }

  private ensureWorldSynced(sim: GameSimulation): void {
    const sig =
      sim.sceneMode === 'title'
        ? 'title'
        : sim.sceneMode === 'town' && sim.town
          ? `town_${sim.town.def.id}`
          : sim.sceneMode === 'dungeon' && sim.floor
            ? `dungeon_${sim.floor.floorIndex}_${sim.floor.biome}_${sim.floor.seed}`
            : 'title';

    if (sig === this.worldSignature) return;
    this.worldSignature = sig;

    if (this.builtWorld) {
      this.scene.remove(this.builtWorld.root);
      this.builtWorld.dispose();
      this.builtWorld = null;
    }
    this.clearDynamicEntities();
    this.vfx.clearWorld();
    this.camInitialized = false;

    if (sim.sceneMode === 'town' && sim.town) {
      this.builtWorld = buildTownVoxelWorld(sim.town);
    } else if (sim.sceneMode === 'dungeon' && sim.floor) {
      this.builtWorld = buildDungeonVoxelWorld(sim.floor);
    } else {
      this.builtWorld = buildTitleDioramaWorld();
    }

    this.scene.add(this.builtWorld.root);

    // Apply Biome / Town lighting atmosphere cleanly
    const t = this.builtWorld.theme;
    this.scene.background = new THREE.Color(t.bgHex);
    this.scene.fog = new THREE.FogExp2(t.fogHex, sim.sceneMode === 'title' ? 0.02 : 0.0155);
    this.hemiLight.color.setHex(t.hemiSkyHex);
    this.hemiLight.groundColor.setHex(t.hemiGroundHex);
    this.sunLight.color.setHex(t.sunHex);
    this.accentPointLight.color.setHex(t.accentHex);
  }

  private clearDynamicEntities(): void {
    for (const r of this.enemyRigs.values()) {
      this.entityGroup.remove(r.root);
      disposeSubtreeGeometries(r.root);
    }
    this.enemyRigs.clear();

    for (const r of this.crateRigs.values()) {
      this.entityGroup.remove(r.root);
      disposeSubtreeGeometries(r.root);
    }
    this.crateRigs.clear();

    for (const r of this.chestRigs.values()) {
      this.entityGroup.remove(r.root);
      disposeSubtreeGeometries(r.root);
    }
    this.chestRigs.clear();

    for (const r of this.shrineRigs.values()) {
      this.entityGroup.remove(r.root);
      disposeSubtreeGeometries(r.root);
    }
    this.shrineRigs.clear();

    if (this.stairsRig) {
      this.entityGroup.remove(this.stairsRig.root);
      disposeSubtreeGeometries(this.stairsRig.root);
      this.stairsRig = null;
    }
    if (this.extractRig) {
      this.entityGroup.remove(this.extractRig.root);
      disposeSubtreeGeometries(this.extractRig.root);
      this.extractRig = null;
    }
  }

  private syncDynamicEntities(sim: GameSimulation, dt: number, alpha: number): void {
    // 1. Companion Pet
    const petId = sim.sceneMode !== 'title' ? sim.profile.activePetId : null;
    if (petId) {
      if (!this.petRig || this.petRig.id !== petId) {
        if (this.petRig) {
          this.entityGroup.remove(this.petRig.handle.root);
          disposeSubtreeGeometries(this.petRig.handle.root);
        }
        const handle = createVoxelEntityRig(petId);
        this.entityGroup.add(handle.root);
        this.petRig = { id: petId, handle };
      }
      const px = THREE.MathUtils.lerp(sim.pet.prevX, sim.pet.x, alpha) / TILE_SIZE;
      const pz = THREE.MathUtils.lerp(sim.pet.prevY, sim.pet.y, alpha) / TILE_SIZE;
      const dx = sim.pet.x - sim.pet.prevX;
      const dy = sim.pet.y - sim.pet.prevY;
      const moving = Math.hypot(dx, dy) > 0.3;
      this.petRig.handle.root.position.set(px, 0, pz);
      if (moving) {
        const targetYaw = Math.atan2(dx, dy);
        const diff = Math.atan2(
          Math.sin(targetYaw - this.petRig.handle.root.rotation.y),
          Math.cos(targetYaw - this.petRig.handle.root.rotation.y)
        );
        this.petRig.handle.root.rotation.y += diff * Math.min(1, dt * 12);
      }
      this.petRig.handle.update(dt, this.elapsedTime, { moving });
    } else if (this.petRig) {
      this.entityGroup.remove(this.petRig.handle.root);
      disposeSubtreeGeometries(this.petRig.handle.root);
      this.petRig = null;
    }

    if (sim.sceneMode !== 'dungeon') return;

    // 2. Dungeon Enemies & Giant Bosses
    const aliveEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      if (e.hp <= 0) continue;
      aliveEnemyIds.add(e.id);
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        rig = createVoxelEntityRig(e.spriteKey);
        if (e.lab?.small) rig.root.scale.setScalar(0.68);
        if (e.elite && !e.isBoss) {
          rig.root.scale.setScalar(1.22);
        }
        this.entityGroup.add(rig.root);
        this.enemyRigs.set(e.id, rig);
      }
      const ex = THREE.MathUtils.lerp(e.prevX, e.x, alpha) / TILE_SIZE;
      const ez = THREE.MathUtils.lerp(e.prevY, e.y, alpha) / TILE_SIZE;
      rig.root.position.set(ex, 0, ez);

      // Face player smoothly
      const locked = (e.aiState === 'tentacle' || e.aiState === 'charge' || e.aiState === 'charge_ready' || e.aiState === 'spray') && e.aiSubTimer > 0;
      const angToP = locked ? e.aimAngle : Math.atan2(sim.player.y - e.y, sim.player.x - e.x);
      // Keep the fixed vessel bolted down. Its eye follows the target within the visible face.
      const targetYaw = e.brain === 'boss_reactor' ? 0 : Math.PI * 0.5 - angToP;
      const yDiff = Math.atan2(
        Math.sin(targetYaw - rig.root.rotation.y),
        Math.cos(targetYaw - rig.root.rotation.y)
      );
      rig.root.rotation.y += yDiff * Math.min(1, dt * 10);

      rig.setHitFlash?.(e.hitFlash > 0.01);
      rig.update(dt, this.elapsedTime + e.id * 0.37, {
        aim: Math.PI * 0.5 - angToP, staggered: e.staggerTimer > 0, phase: e.phase, action: e.aiState,
        timer: e.aiState === 'aiming' ? e.aiTimer : e.aiSubTimer,
        moving: Math.abs(e.x - e.prevX) + Math.abs(e.y - e.prevY) > 0.1,
      });
    }
    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!aliveEnemyIds.has(id)) {
        // Shatter into bouncing voxel cubes on death!
        this.vfx.spawnEnemyShatter(rig.root.position.x, rig.root.position.z, rig.shatterColors, rig.height >= 3.0);
        this.entityGroup.remove(rig.root);
        disposeSubtreeGeometries(rig.root);
        this.enemyRigs.delete(id);
      }
    }

    // 3. Crates
    const aliveCrates = new Set<number>();
    for (const c of sim.crates) {
      if (c.hp <= 0) continue;
      aliveCrates.add(c.id);
      let rig = this.crateRigs.get(c.id);
      if (!rig) {
        rig = createVoxelEntityRig('crate');
        this.entityGroup.add(rig.root);
        this.crateRigs.set(c.id, rig);
      }
      rig.root.position.set(c.x / TILE_SIZE, 0, c.y / TILE_SIZE);
      rig.setHitFlash?.(c.hitFlash > 0.01);
    }
    for (const [id, rig] of this.crateRigs.entries()) {
      if (!aliveCrates.has(id)) {
        this.vfx.spawnEnemyShatter(rig.root.position.x, rig.root.position.z, rig.shatterColors, false);
        this.entityGroup.remove(rig.root);
        disposeSubtreeGeometries(rig.root);
        this.crateRigs.delete(id);
      }
    }

    // 4. Chests
    const aliveChests = new Set<number>();
    for (const ch of sim.chests) {
      aliveChests.add(ch.id);
      let rig = this.chestRigs.get(ch.id);
      if (!rig) {
        rig = createVoxelEntityRig('chest');
        this.entityGroup.add(rig.root);
        this.chestRigs.set(ch.id, rig);
      }
      rig.root.position.set(ch.x / TILE_SIZE, 0, ch.y / TILE_SIZE);
      rig.update(dt, this.elapsedTime, { opened: ch.opened });
    }
    for (const [id, rig] of this.chestRigs.entries()) {
      if (!aliveChests.has(id)) {
        this.entityGroup.remove(rig.root);
        disposeSubtreeGeometries(rig.root);
        this.chestRigs.delete(id);
      }
    }

    // 5. Healing Shrines
    const aliveShrines = new Set<string>();
    for (let i = 0; i < sim.shrines.length; i++) {
      const sh = sim.shrines[i];
      const key = `${sh.roomId}_${Math.round(sh.x)}_${Math.round(sh.y)}`;
      aliveShrines.add(key);
      let rig = this.shrineRigs.get(key);
      if (!rig) {
        rig = createVoxelEntityRig('shrine');
        this.entityGroup.add(rig.root);
        this.shrineRigs.set(key, rig);
      }
      rig.root.position.set(sh.x / TILE_SIZE, 0, sh.y / TILE_SIZE);
      rig.update(dt, this.elapsedTime, { used: sh.used });
    }
    for (const [key, rig] of this.shrineRigs.entries()) {
      if (!aliveShrines.has(key)) {
        this.entityGroup.remove(rig.root);
        disposeSubtreeGeometries(rig.root);
        this.shrineRigs.delete(key);
      }
    }

    // 6. Linear Old Library East Staircase & Extraction Altar (Floors 4 and 8)
    const run = sim.libraryRun;
    if (run) {
      if (!this.stairsRig) {
        this.stairsRig = createVoxelEntityRig('prop_stairs');
        this.entityGroup.add(this.stairsRig.root);
      }
      this.stairsRig.root.position.set(run.stairsPos.x / TILE_SIZE, 0, run.stairsPos.y / TILE_SIZE);
      this.stairsRig.update(dt, this.elapsedTime, { active: run.floorCleared });

      if (run.extractPos) {
        if (!this.extractRig) {
          this.extractRig = createVoxelEntityRig('prop_extract_altar');
          this.entityGroup.add(this.extractRig.root);
        }
        this.extractRig.root.position.set(run.extractPos.x / TILE_SIZE, 0, run.extractPos.y / TILE_SIZE);
        this.extractRig.update(dt, this.elapsedTime, { active: run.floorCleared });
      } else if (this.extractRig) {
        this.entityGroup.remove(this.extractRig.root);
        disposeSubtreeGeometries(this.extractRig.root);
        this.extractRig = null;
      }
    }
  }

  render(sim: GameSimulation, dt: number, alpha = 1): void {
    if (!this.renderer || this.contextLost) return;
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.elapsedTime += clampedDt;

    // Original Candlelit Arcane Observatory & Engraved Brass Orrery Title Backdrop!
    if (sim.sceneMode === 'title') {
      this.titleBackdrop?.setVisible(true);
      this.titleBackdrop?.render(clampedDt, this.pointerNormX, this.pointerNormY);
      const box = document.querySelector('.title-pedestal')?.getBoundingClientRect();
      if (box && box.width > 0) {
        this.ensureWorldSynced(sim);
        this.scene.background = null;
        this.scene.fog = null;
        this.heroRig.x = -0.12;
        this.heroRig.z = 0.47;
        this.heroRig.vx = this.heroRig.vz = 0;
        this.heroRig.aimYaw = -0.21 + this.pointerNormX * 0.24;
        this.heroRig.update(clampedDt, this.elapsedTime, resolveHeroVoxelConfig(sim, this.mcSkinPrefs));
        this.heroRig.root.position.y = 0.095;
        for (const h of this.builtWorld!.animatedHandles) h.update(clampedDt, this.elapsedTime);
        const yaw = 0.27 + 0.108 * Math.sin(this.elapsedTime * 0.57) + this.pointerNormX * 0.16;
        this.bookCamera.position.set(10*Math.sin(yaw), 4.56 + this.pointerNormY * 0.56, 10*Math.cos(yaw));
        this.bookCamera.lookAt(0, 1.18, 0);
        this.sunLight.position.set(5, 8, 6);
        this.accentPointLight.position.set(-1.3, 2.4, 1.6);
        this.renderer.setViewport(box.left, this.viewportH - box.bottom, box.width, box.height);
        this.renderer.render(this.scene, this.bookCamera);
        this.renderer.setViewport(0, 0, this.viewportW, this.viewportH);
      }
      this.vfx.syncProjectedOverlay(sim, this.camera, this.viewportW, this.viewportH, 0, 0);
      return;
    }
    this.titleBackdrop?.setVisible(false);

    this.ensureWorldSynced(sim);

    const heroCfg = resolveHeroVoxelConfig(sim, this.mcSkinPrefs);
    this.lastHeroCfg = heroCfg;

    // 1. Update Hero Rig and Scene World Props
    {
      const hx = THREE.MathUtils.lerp(sim.player.prevX, sim.player.x, alpha) / TILE_SIZE;
      const hz = THREE.MathUtils.lerp(sim.player.prevY, sim.player.y, alpha) / TILE_SIZE;
      this.heroRig.x = hx;
      this.heroRig.z = hz;
      this.heroRig.vx = sim.player.vx / TILE_SIZE;
      this.heroRig.vz = sim.player.vy / TILE_SIZE;
      this.heroRig.aimYaw = Math.PI * 0.5 - sim.player.aimAngle;
      this.heroRig.attackTimer = sim.player.attackSwingTimer;
      this.heroRig.attackDuration = sim.player.attackDuration;
      this.heroRig.swingDir = sim.player.attackSwingDir;
      this.heroRig.comboStep = sim.player.comboStep;
      this.heroRig.recoil = sim.player.recoil;
      this.heroRig.muzzleFlash = sim.player.muzzleFlash;
      this.heroRig.staffChargeProg =
        sim.player.staffChargePending && sim.player.staffChargeDuration > 0
          ? Math.max(0.02, Math.min(1, 1 - sim.player.staffChargeTimer / sim.player.staffChargeDuration))
          : 0;
      this.heroRig.dashTimer = sim.player.dashTime;
      this.heroRig.skillTimer = sim.player.skillCastTimer;
      this.heroRig.frenzyActive = sim.player.frenzyTimer > 0;
      this.heroRig.hitFlash = sim.player.hurtFlash;
      this.heroRig.hasShield = sim.player.shield > 1;
      this.heroRig.update(clampedDt, this.elapsedTime, heroCfg);
    }

    // Animate static world handles (NPCs, portals, astrolabe, torches)
    if (this.builtWorld) {
      this.builtWorld.labView?.update(sim, this.elapsedTime);
      for (const h of this.builtWorld.animatedHandles) {
        h.update(clampedDt, this.elapsedTime);
      }
      if (this.builtWorld.astrolabeSpinner) {
        this.builtWorld.astrolabeSpinner.rotation.z = this.elapsedTime * 0.25;
      }
      for (let i = 0; i < this.builtWorld.torchFlames.length; i++) {
        const fl = this.builtWorld.torchFlames[i];
        const s = 0.85 + Math.sin(this.elapsedTime * 11 + i * 1.7) * 0.2;
        fl.scale.set(s, s * 1.35, s);
        fl.rotation.y = this.elapsedTime * 3 + i;
      }
      for (const item of this.builtWorld.npcRings) {
        const near = sim.nearbyTownNpc?.id === item.npc.id;
        const sc = near ? 1.15 + Math.sin(this.elapsedTime * 6) * 0.08 : 1.0;
        item.ring.scale.setScalar(sc);
        (item.ring.material as THREE.MeshBasicMaterial).opacity = near ? 0.82 : 0.36;
      }
    }

    // 2. Sync Dynamic Entities (Pet, Monsters, Bosses, Crates, Chests, Shrines, Spire Portal)
    this.syncDynamicEntities(sim, clampedDt, alpha);

    // 3. Sync Combat VFX & Pickups
    this.vfx.update(clampedDt, this.elapsedTime, sim);

    // 4. Camera Tracking, Isometric Elevation, View Size Zoom & Trauma² Shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - clampedDt * 2.4);
    this.zoomPulse = Math.max(0, this.zoomPulse - clampedDt * 0.75);
    const shakeSq = this.shakeTrauma * this.shakeTrauma;
    const shakeX = (Math.random() - 0.5) * 0.85 * shakeSq;
    const shakeZ = (Math.random() - 0.5) * 0.85 * shakeSq;

    if (!this.camInitialized) {
      this.camFocusX = this.heroRig.x;
      this.camFocusZ = this.heroRig.z;
      this.camInitialized = true;
    } else {
      const follow = 1 - Math.exp(-9.5 * clampedDt);
      this.camFocusX += (this.heroRig.x - this.camFocusX) * follow;
      this.camFocusZ += (this.heroRig.z - this.camFocusZ) * follow;
    }

    const viewScale = Math.max(0.65, this.cameraViewSize - this.zoomPulse);
    const camY = 12.2 * viewScale;
    const camZ = 10.2 * viewScale;
    this.camera.position.set(this.camFocusX + shakeX, camY, this.camFocusZ + camZ + shakeZ);
    this.camera.lookAt(this.camFocusX + shakeX * 0.3, 0.75, this.camFocusZ + shakeZ * 0.3);

    // Keep tight 1024x1024 shadow frustum centered directly over the Hero for razor-sharp shadows!
    this.sunLight.position.set(this.camFocusX + 8.5, 16.5, this.camFocusZ + 9.5);
    this.sunLight.target.position.set(this.camFocusX, 0, this.camFocusZ);
    this.accentPointLight.position.set(this.heroRig.x, 2.2, this.heroRig.z);

    // Critical: update camera world matrix BEFORE projecting screen-space DOM overlays (zero lag!)
    this.camera.updateMatrixWorld(true);
    this.sunLight.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);

    // 5. Project Overhead Nameplates, HP Bars, Loot Labels & Damage Numbers
    this.vfx.syncProjectedOverlay(
      sim,
      this.camera,
      this.viewportW,
      this.viewportH,
      this.heroRig.x,
      this.heroRig.z
    );

    // 6. Lightweight Performance Telemetry
    this.fpsFrames++;
    this.fpsAccum += clampedDt;
    if (this.fpsAccum >= 0.45) {
      this.cachedPerf = {
        fps: Math.round(this.fpsFrames / this.fpsAccum),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        particles: this.vfx.particles.getActiveCount(),
      };
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }
  }
}
