export type SceneMode = 'title' | 'town' | 'dungeon';

export type SimState =
  | 'title'
  | 'town'
  | 'dungeon_playing'
  | 'spire_choice'
  | 'paused'
  | 'dungeon_victory'
  | 'dungeon_defeat'
  | 'dungeon_extracted';

export type BiomeId =
  | 'library_cellar'
  | 'alchemy_lab'
  | 'arcane_gym'
  | 'star_clocktower';

export type Difficulty = 'normal' | 'elite' | 'nightmare';
export type WeaponArchetype = 'pen_blade' | 'cube_gun' | 'alch_cannon' | 'star_staff';
export type EquipSlot = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'accessory';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type RoomType = 'start' | 'combat' | 'treasure' | 'shrine' | 'boss';
export type RoomState = 'unvisited' | 'locked' | 'cleared';

export type DamageTag =
  | 'primary'
  | 'slash'
  | 'skill'
  | 'ultimate'
  | 'orb'
  | 'lightning'
  | 'laser'
  | 'explosion'
  | 'thorns'
  | 'aura'
  | 'vortex'
  | 'dot'
  | 'pet'
  | 'proc';

export type ProjectileShape = 'bullet' | 'rocket' | 'star_orb' | 'slash_wave' | 'enemy_orb';
export type PickupKind = 'xp' | 'credits' | 'material' | 'equip' | 'gem' | 'heart';

export interface EffectContext {
  chainDepth: number;
  procCoeff: number;
  tags: Set<DamageTag>;
  sourceId: string;
}

export function createEffectContext(
  sourceId: string,
  tags: DamageTag[],
  procCoeff = 1.0,
  chainDepth = 0
): EffectContext {
  return {
    sourceId,
    tags: new Set(tags),
    procCoeff,
    chainDepth,
  };
}

export function childEffectContext(
  parent: EffectContext,
  sourceId: string,
  extraTags: DamageTag[],
  procCoeff = 0
): EffectContext {
  const tags = new Set<DamageTag>(parent.tags);
  tags.add('proc');
  for (const t of extraTags) tags.add(t);
  return {
    sourceId,
    tags,
    procCoeff,
    chainDepth: parent.chainDepth + 1,
  };
}

export interface InputState {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  aimDirX: number;
  aimDirY: number;
  useAimDir: boolean;
  smartAutoAim: boolean;
  fireHeld: boolean;
  autoFire: boolean;
  dashPressed: boolean;
  skillPressed?: boolean;
  ultPressed?: boolean;
  interactPressed: boolean;
  potionPressed: boolean;
}

export type SimPresentationEvent =
  | { type: 'sfx'; name: string }
  | { type: 'bgm'; mode: 'idle' | 'town' | 'battle' | 'boss' }
  | { type: 'shake'; mag: number }
  | { type: 'hitstop'; sec: number }
  | { type: 'zoom_pulse'; amount: number }
  | { type: 'burst'; x: number; y: number; color: number; count: number; speed: number }
  | { type: 'slash'; x: number; y: number; angle: number; radius: number; arc: number; color: number; life: number }
  | { type: 'text'; x: number; y: number; text: string; color: string; size: number }
  | { type: 'notice'; text: string; kind: 'wave' | 'boss' | 'loot' | 'room' | 'levelup' }
  | { type: 'beam'; x1: number; y1: number; x2: number; y2: number; width: number; color: number; life: number }
  | { type: 'lightning'; points: Array<{ x: number; y: number }>; color: number; thick?: boolean; life: number }
  | { type: 'ring'; x: number; y: number; radius: number; color: number; life: number }
  | { type: 'afterimage'; x: number; y: number; scale: number; flipX: boolean; tint?: number };
