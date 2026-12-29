import { AudioEngine } from '../audio/audioEngine';
import { swordTier } from '../content/weapons/swordArts';
import { advanceItemAtBaron, buyBaseGear, buyStarterWeaponFromBaron } from '../content/shop/gearShop';
import { getUltimateSkill, isUltimateSkillUnlocked } from '../content/skills/skills';
import { InputManager } from '../platform/inputManager';
import { SaveManager } from '../platform/saveManager';
import { McSkinPresetId } from '../render/voxel/mcSkinLoader';
import { RenderDprSetting, VoxelRenderer } from '../render/voxel/voxelRenderer';
import { WeaponArchetype } from '../sim/core/types';
import {
  enhanceEquipment,
  mergeThreeGems,
  socketGemIntoItem,
  unsocketGemFromItem,
} from '../sim/rpg/blacksmith';
import {
  adoptShopPet,
  allocateAttribute,
  buyShopOffer,
  claimBountyReward,
  claimMainQuestReward,
  equipInventoryItem,
  respecAttributes,
  selectStarterWeapon,
  syncAchievementTitles,
} from '../sim/rpg/progression';
import {
  AttributeKey,
  FloorTransitionBanner,
  GemColor,
  RunLootTracker,
  UltimateSkillId,
} from '../sim/rpg/types';
import { GameSimulation } from '../sim/simulation';

export type ModalId =
  | 'none'
  | 'starter_weapon'
  | 'character'
  | 'forge'
  | 'shop'
  | 'gear_shop'
  | 'quest'
  | 'portal'
  | 'tower_preview'
  | 'pets_titles'
  | 'save_settings';

export interface NoticeBanner {
  id: number;
  text: string;
  kind: 'wave' | 'boss' | 'loot' | 'room' | 'levelup' | 'cp';
}

export class GameBridge {
  modal: ModalId = 'none';
  isTouchMode = false;
  forceTouchPreview = false;
  isPortraitBlocked = false;
  notice: NoticeBanner | null = null;
  cpDeltaBanner: { id: number; delta: number } | null = null;
  floorTransition: FloorTransitionBanner | null = null;
  settlement: { outcome: 'victory' | 'defeat' | 'extracted'; loot: RunLootTracker } | null = null;
  feedbackToast: { id: number; text: string; ok: boolean } | null = null;

  private listeners = new Set<() => void>();
  private noticeTimer: number | null = null;
  private cpTimer: number | null = null;
  private transitionTimer: number | null = null;
  private toastTimer: number | null = null;
  private seq = 1;
  version = 0;

  constructor(
    public readonly sim: GameSimulation,
    public readonly renderer: VoxelRenderer,
    public readonly audio: AudioEngine,
    public readonly input: InputManager,
    public readonly save: SaveManager
  ) {
    this.isTouchMode = input.isTouchMode;

    sim.onProfileMutated = () => {
      this.save.save();
      this.notify();
    };
    sim.onTownNpcInteract = (npcId) => {
      if (npcId === 'mentor') this.openModal('quest');
      else if (npcId === 'blacksmith') this.openModal('forge');
      else if (npcId === 'merchant') this.openModal('shop');
      else if (npcId === 'armorer') this.openModal('gear_shop');
      else if (npcId === 'portal_dungeon') this.openModal('portal');
      else if (npcId === 'portal_tower') this.openModal('tower_preview');
    };
    sim.onDungeonSettled = (outcome, loot) => {
      this.input.clearBuffers();
      this.settlement = { outcome, loot: { ...loot } };
      this.modal = 'none';
      this.notify();
    };
    sim.onFloorTransition = (info) => {
      this.floorTransition = { id: this.seq++, ...info };
      if (this.transitionTimer !== null) window.clearTimeout(this.transitionTimer);
      this.transitionTimer = window.setTimeout(() => {
        this.floorTransition = null;
        this.notify();
      }, 1150);
      this.notify();
    };
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(): void {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  setPortraitBlocked(blocked: boolean): void {
    if (this.isPortraitBlocked !== blocked) {
      if (blocked) this.input.clearBuffers();
      this.isPortraitBlocked = blocked;
      this.notify();
    }
  }

  setTouchMode(isTouch: boolean): void {
    if (this.isTouchMode !== isTouch) {
      this.isTouchMode = isTouch;
      this.notify();
    }
  }

  toggleTouchPreview(): void {
    this.forceTouchPreview = !this.forceTouchPreview;
    this.notify();
  }

  showTouchControls(): boolean {
    return this.isTouchMode || this.forceTouchPreview;
  }

  openModal(m: ModalId): void {
    this.audio.init();
    this.input.clearBuffers();
    this.modal = m;
    this.notify();
  }

  closeModal(): void {
    if (this.modal === 'starter_weapon') return;
    if (this.modal !== 'none') {
      this.input.clearBuffers();
      this.sim.setInteractCooldown(0.28);
      this.modal = 'none';
      this.notify();
    }
  }

  showNotice(text: string, kind: NoticeBanner['kind']): void {
    this.notice = { id: this.seq++, text, kind };
    if (this.noticeTimer !== null) window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.notice = null;
      this.notify();
    }, 3600);
    this.notify();
  }

  showToast(text: string, ok = true): void {
    this.feedbackToast = { id: this.seq++, text, ok };
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.feedbackToast = null;
      this.notify();
    }, 2800);
    this.notify();
  }

  private withCpCheck(fn: () => void): void {
    const beforeCp = this.sim.build.combatPower;
    fn();
    syncAchievementTitles(this.sim.profile);
    this.sim.syncBuildFromProfile(this.sim.sceneMode === 'dungeon');
    this.renderer.refreshHeroPortrait(this.sim);
    const afterCp = this.sim.build.combatPower;
    if (afterCp !== beforeCp) {
      this.cpDeltaBanner = { id: this.seq++, delta: afterCp - beforeCp };
      if (this.cpTimer !== null) window.clearTimeout(this.cpTimer);
      this.cpTimer = window.setTimeout(() => {
        this.cpDeltaBanner = null;
        this.notify();
      }, 2200);
    }
    this.save.save();
    this.notify();
  }

  // ==================== CORE ACTIONS ====================
  enterAcademyTown(): void {
    this.audio.init();
    this.settlement = null;
    this.sim.enterTown();
    this.renderer.refreshHeroPortrait(this.sim);
    if (!this.sim.profile.starterWeaponChosen) {
      this.modal = 'starter_weapon';
    } else {
      this.modal = 'none';
    }
    this.save.save();
    this.notify();
  }

  chooseStarterWeapon(weapon: WeaponArchetype): void {
    this.audio.init();
    this.withCpCheck(() => {
      selectStarterWeapon(this.sim.profile, weapon);
      this.audio.play('loot_rare');
    });
    this.modal = 'none';
    const label = weapon === 'sword' ? '见习烈焰剑' : weapon === 'gun' ? '见习魔导手铳' : '见习爆裂法杖';
    this.showToast(`已领取初始武器【${label}】和 2 瓶药水。防具与饰品可向巴伦购买。`, true);
    this.notify();
  }

  startOldLibrary(startFloor = 1, chapter = 1): void {
    this.audio.init();
    this.settlement = null;
    this.modal = 'none';
    if (!this.sim.startChapter(chapter, startFloor)) this.showToast('章节尚未解锁', false);
    this.notify();
  }

  safeExtract(): void {
    if (this.sim.extractFromDungeon()) {
      this.notify();
    } else {
      this.showToast('仅在第 4 / 8 层肃清本层全部敌人后可安全撤离！', false);
    }
  }

  interactDungeonExit(): void {
    this.input.clearBuffers();
    if (this.sim.interactDungeonExit()) {
      this.notify();
    }
  }

  // ==================== BARON (ADVANCEMENT & STARTER WEAPONS) ====================
  equipArt(art: 'dual' | 'flame'): void {
    const p = this.sim.profile;
    if (this.sim.state !== 'town' || !['dual','flame'].includes(art) || swordTier(p) < (art === 'dual' ? 2 : 1)) return;
    this.withCpCheck(() => { p.swordArt = art; });
    this.showToast(art === 'dual' ? '已装备双刃剑舞' : '已装备火焰附加');
  }

  buyArmor(id: string): void {
    if (this.sim.state !== 'town') return;
    const result = buyBaseGear(this.sim.profile,id);
    if (result.ok) this.withCpCheck(() => this.audio.play('forge'));
    this.showToast(result.message,result.ok);
  }

  buyStarterWeapon(archetype: WeaponArchetype, autoEquip = false): void {
    let res: { ok: boolean; item?: { uid: string }; message: string } = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = buyStarterWeaponFromBaron(this.sim.profile, archetype);
      if (res.ok) {
        this.audio.play('forge');
        if (autoEquip && res.item) {
          const eq = equipInventoryItem(this.sim.profile, res.item.uid);
          if (eq.ok) res.message = `${res.message} 并已穿戴！`;
        }
      }
    });
    this.showToast(res.message, res.ok);
  }

  advanceGearItem(itemUid: string): void {
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = advanceItemAtBaron(this.sim.profile, itemUid);
      if (res.ok) this.audio.play('loot_rare');
    });
    this.showToast(res.message, res.ok);
  }

  // ==================== HAWK (ENHANCE +20 & SOCKETS) ====================
  enhanceItem(uid: string): void {
    let res: { ok: boolean; succeeded?: boolean; message: string } = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = enhanceEquipment(this.sim.profile, uid);
      if (res.ok) this.audio.play('forge');
    });
    this.showToast(res.message, res.ok);
  }

  socketGem(itemUid: string, socketIdx: number, gemUid: string): void {
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = socketGemIntoItem(this.sim.profile, itemUid, socketIdx, gemUid);
      if (res.ok) this.audio.play('forge');
    });
    this.showToast(res.message, res.ok);
  }

  unsocketGem(itemUid: string, socketIdx: number): void {
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = unsocketGemFromItem(this.sim.profile, itemUid, socketIdx);
      if (res.ok) this.audio.play('pickup');
    });
    this.showToast(res.message, res.ok);
  }

  mergeGems(color: GemColor, tier: number): void {
    const res = mergeThreeGems(this.sim.profile, color, tier);
    if (res.ok) {
      this.audio.play('loot_rare');
      this.save.save();
    }
    this.showToast(res.message, res.ok);
    this.notify();
  }

  // ==================== SKILLS, STATS, SHOP, QUESTS, SETTINGS ====================
  setActiveUltimate(ultId: UltimateSkillId): void {
    const ult = getUltimateSkill(ultId);
    if (!isUltimateSkillUnlocked(this.sim.profile, ultId)) {
      this.showToast(`【${ult.name}】未解锁：${ult.unlockHint}`, false);
      return;
    }
    this.sim.profile.activeUltimateId = ultId;
    this.sim.player.ultMaxCd = ult.cooldown;
    this.audio.play('pickup');
    this.save.save();
    this.showToast(`已装备大招：【${ult.name}】`, true);
    this.notify();
  }

  setBgmVolume(v: number): void {
    this.audio.setBgmVolume(v);
    this.notify();
  }

  setSfxVolume(v: number): void {
    this.audio.setSfxVolume(v);
    this.notify();
  }

  setCameraViewSize(size: number): void {
    this.renderer.setCameraViewSize(size);
    this.notify();
  }

  setRenderDpr(dpr: RenderDprSetting): void {
    this.renderer.setRenderDpr(dpr);
    this.showToast(`3D 渲染清晰度已切换为 ${dpr.toFixed(2).replace(/\.00$/, '.0')}×`, true);
    this.notify();
  }

  async setMcSkinPreset(preset: McSkinPresetId): Promise<void> {
    await this.renderer.setMcSkinPreset(preset);
    this.audio.play('pickup');
    const label = preset === 'user_hoodie' ? '经典卫衣耳机皮肤' : preset === 'academy' ? '星辉学院默认皮肤' : '自定义 MC 皮肤';
    this.showToast(`已切换为【${label}】！`, true);
    this.notify();
  }

  async uploadCustomMcSkin(file: File): Promise<void> {
    if (!file.type.startsWith('image/')) {
      this.showToast('请选择标准的 PNG 格式 Minecraft 皮肤贴图（64×64 或 64×32）', false);
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    }).catch(() => '');
    if (!dataUrl) {
      this.showToast('读取皮肤图片失败，请重试', false);
      return;
    }
    const res = await this.renderer.setCustomMcSkinDataUrl(dataUrl);
    if (res.ok) {
      this.audio.play('loot_rare');
      const armTag = res.isSlim ? 'Alex 3px 细臂' : 'Steve 4px 标准臂';
      const fmtTag = res.isLegacy64x32 ? '64×32 经典版' : '64×64 双层版';
      this.showToast(`MC 皮肤换装成功！已自动识别：${armTag} · ${fmtTag}`, true);
    } else {
      this.showToast('无法解析该图片为 Minecraft 皮肤，请换一张 PNG 试试', false);
    }
    this.notify();
  }

  setShowSkinOverlay(show: boolean): void {
    this.renderer.setShowSkinOverlay(show);
    this.audio.play('pickup');
    this.notify();
  }

  setHideOuterArmor(hide: boolean): void {
    this.renderer.setHideOuterArmor(hide);
    this.renderer.refreshHeroPortrait(this.sim);
    this.audio.play('pickup');
    this.showToast(hide ? '已隐藏外穿护甲（纯展示你的 MC 皮肤）' : '已开启贴身 3D 外穿护甲展示', true);
    this.notify();
  }

  allocateStat(attr: AttributeKey, pts = 1): void {
    this.withCpCheck(() => {
      if (allocateAttribute(this.sim.profile, attr, pts)) {
        this.audio.play('pickup');
      }
    });
  }

  respecStats(): void {
    this.withCpCheck(() => {
      if (respecAttributes(this.sim.profile)) {
        this.audio.play('forge');
        this.showToast('已免费重置全部属性点！', true);
      }
    });
  }

  equipItem(uid: string): void {
    if (this.sim.state !== 'town') return;
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = equipInventoryItem(this.sim.profile, uid);
      if (res.ok) this.audio.play('forge');
    });
    this.showToast(res.message, res.ok);
  }

  buyOffer(offerId: string): void {
    const res = buyShopOffer(this.sim.profile, offerId);
    if (res.ok) {
      this.audio.play('pickup');
      this.save.save();
    }
    this.showToast(res.message, res.ok);
    this.notify();
  }

  claimMainQuest(): void {
    let msg = '';
    let ok = false;
    this.withCpCheck(() => {
      const r = claimMainQuestReward(this.sim.profile);
      ok = r.ok;
      msg = r.message;
      if (r.ok) this.audio.play('levelup');
    });
    this.showToast(msg, ok);
  }

  claimBounty(chapter: 1 | 2 = 1): void {
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = claimBountyReward(this.sim.profile,chapter);
      if (res.ok) this.audio.play('levelup');
    });
    this.showToast(res.message, res.ok);
  }

  setActivePet(petId: string): void {
    if (!this.sim.profile.unlockedPets.includes(petId)) return;
    this.withCpCheck(() => {
      this.sim.profile.activePetId = petId;
      this.audio.play('pickup');
    });
    this.showToast('已切换出战跟班！', true);
  }

  adoptPet(petId: string): void {
    let res = { ok: false, message: '' };
    this.withCpCheck(() => {
      res = adoptShopPet(this.sim.profile, petId);
      if (res.ok) this.audio.play('loot_rare');
    });
    this.showToast(res.message, res.ok);
  }

  setActiveTitle(titleId: string): void {
    if (!this.sim.profile.unlockedTitles.includes(titleId)) return;
    this.withCpCheck(() => {
      this.sim.profile.activeTitleId = titleId;
      this.audio.play('pickup');
    });
    this.showToast('头顶称号已更换！', true);
  }

  importSaveText(txt: string): void {
    const res = this.save.importFromText(txt);
    if (res.ok) {
      this.sim.profile = this.save.profile;
      this.sim.enterTown();
      this.modal = this.sim.profile.starterWeaponChosen ? 'none' : 'starter_weapon';
    }
    this.showToast(res.message, res.ok);
    this.notify();
  }

  resetSaveHard(): void {
    this.save.resetSave();
    this.sim.profile = this.save.profile;
    this.sim.enterTown();
    this.modal = 'starter_weapon';
    this.showToast('已重置档案，请选择你的初始武器开启旧书库之旅！', true);
    this.notify();
  }

  toggleFullscreen(): void {
    const doc = document as Document & { webkitExitFullscreen?: () => void };
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      try {
        const ori = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        void ori?.lock?.('landscape').catch(() => {});
      } catch {
        // Ignore on unsupported browsers
      }
    } else {
      if (document.exitFullscreen) void document.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    }
  }
}
