import { getUnlockedStartFloorsForMaxCleared } from '../content/dungeon/ch1Floors';
import { MATERIALS } from '../content/acts/act1_academy';
import { ALL_EQUIP_SLOTS, getItemTemplate } from '../content/items/items';
import { WeaponArchetype } from '../sim/core/types';
import { createStarterEquipped } from '../sim/rpg/itemFactory';
import { syncAchievementTitles } from '../sim/rpg/progression';
import { GemColor, GemInstance, RpgSaveProfile, UltimateSkillId } from '../sim/rpg/types';

export const SAVE_VERSION = 7;
export const SAVE_KEY = 'starlight_anomaly_save_v7';
export const BACKUP_KEY = 'starlight_anomaly_save_v7_backup';

function normalizeGemColor(raw: unknown): GemColor {
  if (raw === 'red' || raw === 'blue' || raw === 'green') return raw;
  if (raw === 'purple') return 'blue';
  if (raw === 'yellow') return 'green';
  return 'red';
}

function normalizeGem(raw: unknown): GemInstance | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Partial<GemInstance> & { gemColor?: unknown };
  if (typeof g.uid !== 'string') return null;
  return {
    uid: g.uid,
    kind: 'gem',
    gemColor: normalizeGemColor(g.gemColor),
    tier: Math.max(1, Math.min(5, Math.floor(typeof g.tier === 'number' ? g.tier : 1))),
  };
}

export function createFreshRpgProfile(starterWeapon: WeaponArchetype = 'sword', starterChosen = false): RpgSaveProfile {
  const profile: RpgSaveProfile = {
    version: SAVE_VERSION,
    act: 'academy',
    name: '星辉见习生',
    starterWeaponChosen: starterChosen,
    ch1MaxClearedFloor: 0,
    ch1UnlockedStartFloors: [1],
    ch2UnlockedStartFloors: [1], ch2MaxClearedFloor: 0,
    enteredCh2: false, swordArt: 'flame',
    level: 1,
    xp: 0,
    statPoints: 0,
    allocated: { log: 0, foc: 0, vit: 0, ins: 0 },
    credits: 0,
    potions: 2,
    materials: Object.fromEntries(Object.keys(MATERIALS).map(key => [key, 0])),
    equipped: createStarterEquipped(starterWeapon),
    inventory: [],
    gems: [],
    unlockedPets: [],
    activePetId: null,
    unlockedTitles: ['title_freshman'],
    activeTitleId: 'title_freshman',
    activeMainQuestId: 'q1_library_extract',
    completedQuests: [],
    bountyKills: 0, labBountyKills: 0,
    clearedChapters: {},
    flags: {},
    activeUltimateId: 'astral_judgment',
    stats: {
      totalKills: 0,
      miniBossKills: 0,
      bossKills: 0,
      runsCompleted: 0,
      runsExtracted: 0,
      runsDefeated: 0,
      enhancementsDone: 0,
      maxEnhanceReached: 0,
      advancesDone: 0,
      gemsSocketed: 0,
      highestHit: 0,
    },
  };
  syncAchievementTitles(profile);
  return profile;
}

// Only v7 profiles participate in the two-chapter economy. Rebuild progression from cleared floors.
export function migrateSaveProfile(raw: unknown): RpgSaveProfile {
  const base = createFreshRpgProfile('sword', false);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<RpgSaveProfile> & { version?: number };
  if (obj.version !== SAVE_VERSION) {
    return base;
  }

  const maxFloor =
    typeof obj.ch1MaxClearedFloor === 'number' ? Math.max(0, Math.min(8, Math.floor(obj.ch1MaxClearedFloor))) : 0;
  const unlockedStartFloors = getUnlockedStartFloorsForMaxCleared(maxFloor);

  const activeUltimateId: UltimateSkillId = 'astral_judgment';
  const enteredCh2 = maxFloor === 8 && obj.enteredCh2 === true;
  const labFloor = enteredCh2 ? Math.min(8, Math.max(0, Math.floor(Number(obj.ch2MaxClearedFloor) || 0))) : 0;

  const overflowGems: GemInstance[] = [];

  const normalizeSockets = (rawSockets: unknown): Array<GemInstance | null> => {
    if (!Array.isArray(rawSockets)) return [null];
    const first = normalizeGem(rawSockets[0]);
    for (let i = 1; i < rawSockets.length; i++) {
      const extra = normalizeGem(rawSockets[i]);
      if (extra) overflowGems.push(extra);
    }
    return [first];
  };

  const equipped: RpgSaveProfile['equipped'] = { ...base.equipped };
  const inventory: RpgSaveProfile['inventory'] = [];
  const validSlots = new Set<string>();
  function restore(it: RpgSaveProfile['inventory'][number], wearing: boolean) {
    if (!it || typeof it.uid !== 'string' || typeof it.templateId !== 'string') return;
    const tpl = getItemTemplate(it.templateId);
    if (it.templateId !== tpl.id || it.slot !== tpl.slot || (tpl.tier === 3 && !enteredCh2)) return;
    const key = tpl.weaponArchetype ?? tpl.slot;
    if (validSlots.has(key)) return;
    validSlots.add(key);
    const item = {
      uid: it.uid, templateId: tpl.id, name: tpl.name, slot: tpl.slot, rarity: tpl.rarity, tier: tpl.tier,
      enhanceLevel: tpl.tier === 3 ? 0 : Math.min(20, Math.max(0, Math.floor(Number(it.enhanceLevel) || 0))),
      socketCount: 1, sockets: normalizeSockets(it.sockets),
    };
    if (wearing) equipped[tpl.slot] = item;
    else inventory.push(item);
  }
  for (const slot of ALL_EQUIP_SLOTS) {
    const it = obj.equipped?.[slot];
    if (it && it.slot === slot) restore(it, true);
  }
  if (Array.isArray(obj.inventory)) for (const it of obj.inventory) restore(it, false);
  const level = Math.max(1, Math.min(60, Math.floor(Number(obj.level) || 1)));
  let points = (level - 1) * 4;
  const allocated = { ...base.allocated };
  for (const k of Object.keys(allocated) as Array<keyof typeof allocated>) {
    allocated[k] = Math.min(points, Math.max(0, Math.floor(Number(obj.allocated?.[k]) || 0)));
    points -= allocated[k];
  }

  const gems = [
    ...(Array.isArray(obj.gems) ? obj.gems.map(normalizeGem).filter((g): g is GemInstance => Boolean(g)) : []),
    ...overflowGems,
  ];

  const merged: RpgSaveProfile = {
    ...base,
    ...Object.fromEntries(Object.keys(base).filter(k => k in obj).map(k => [k, obj[k as keyof RpgSaveProfile]])),
    enteredCh2, ch2MaxClearedFloor: labFloor, ch2UnlockedStartFloors: getUnlockedStartFloorsForMaxCleared(labFloor),
    level, statPoints: points, potions: Math.min(5, Math.max(0, Math.floor(Number(obj.potions) || 0))),
    swordArt: obj.swordArt === 'dual' && [...Object.values(equipped), ...inventory].some(i =>
      i && i.tier >= 2 && getItemTemplate(i.templateId).weaponArchetype === 'sword') ? 'dual' : 'flame',
    version: SAVE_VERSION,
    starterWeaponChosen: Boolean(obj.starterWeaponChosen),
    ch1MaxClearedFloor: maxFloor,
    ch1UnlockedStartFloors: unlockedStartFloors,
    allocated,
    materials: Object.fromEntries(Object.keys(base.materials).map(k => [k, Math.max(0, Math.floor(Number(obj.materials?.[k]) || 0))])),
    equipped,
    inventory,
    gems,
    unlockedPets: Array.isArray(obj.unlockedPets) ? obj.unlockedPets : [],
    unlockedTitles: Array.isArray(obj.unlockedTitles) ? obj.unlockedTitles : ['title_freshman'],
    completedQuests: Array.isArray(obj.completedQuests) ? obj.completedQuests : [],
    clearedChapters: { ch1: maxFloor === 8, ch2: labFloor === 8 },
    flags: obj.flags && typeof obj.flags === 'object' ? { ...obj.flags } : {},
    activeUltimateId,
    stats: { ...base.stats, ...(obj.stats ?? {}) },
  };
  syncAchievementTitles(merged);
  return merged;
}

export class SaveManager {
  profile: RpgSaveProfile;

  constructor() {
    this.profile = this.load();
  }

  private load(): RpgSaveProfile {
    if (typeof localStorage === 'undefined') return createFreshRpgProfile();
    const candidates = [SAVE_KEY, BACKUP_KEY];
    for (const key of candidates) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SAVE_VERSION) {
          return migrateSaveProfile(parsed);
        }
      } catch {
        // Fallback cleanly to backup or fresh save
      }
    }
    return createFreshRpgProfile();
  }

  save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  exportJson(): string {
    return JSON.stringify(this.profile, null, 2);
  }

  exportCode(): string {
    const json = JSON.stringify(this.profile);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `SLAC7:${btoa(bin)}`;
  }

  importFromText(input: string): { ok: boolean; message: string } {
    try {
      const trimmed = input.trim();
      let jsonStr = trimmed;
      if (trimmed.startsWith('SLAC7:')) {
        const bin = atob(trimmed.slice(6));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
        return { ok: false, message: '存档版本号不匹配（仅支持两章版 v7 存档）' };
      }
      this.profile = migrateSaveProfile(parsed);
      this.save();
      return { ok: true, message: `存档导入成功！欢迎回来，Lv.${this.profile.level} ${this.profile.name}` };
    } catch {
      return { ok: false, message: '存档内容损坏或无法解析' };
    }
  }

  resetSave(): void {
    this.profile = createFreshRpgProfile('sword', false);
    this.save();
  }
}
