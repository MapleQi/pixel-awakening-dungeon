export type SimState =
  | 'title'
  | 'playing'
  | 'draft'
  | 'shrine'
  | 'paused'
  | 'victory'
  | 'gameover';

export type BuildTag = 'rapid' | 'vamp' | 'tank' | 'storm';
export type CardTier = 'silver' | 'gold' | 'prismatic';
export type BiomeId = 'crypt_stone' | 'void_tomb' | 'inferno_lair';
export type RoomType = 'start' | 'combat' | 'treasure' | 'shrine' | 'boss';
export type RoomState = 'unvisited' | 'locked' | 'cleared';

export type DamageTag =
  | 'primary'
  | 'orb'
  | 'lightning'
  | 'laser'
  | 'explosion'
  | 'thorns'
  | 'aura'
  | 'vortex'
  | 'dot'
  | 'proc';

export type ProjectileShape = 'bullet' | 'rocket' | 'axe' | 'enemy_orb';
export type PickupKind = 'xp' | 'heart' | 'magnet';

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
  fireHeld: boolean;
  autoFire: boolean;
  dashPressed: boolean;
  interactPressed: boolean;
}

export type DraftMode = 'starter' | 'levelup' | 'chest' | 'shrine';

export interface ShrineOption {
  id: string;
  title: string;
  desc: string;
  icon: string;
  kind: 'heal' | 'sacrifice_prismatic' | 'upgrade_stats';
}

/**
 * Presentation events emitted by the headless Simulation and consumed by Renderer & Audio.
 */
export type SimPresentationEvent =
  | { type: 'sfx'; name: string }
  | { type: 'bgm'; mode: 'idle' | 'battle' | 'boss' }
  | { type: 'shake'; mag: number }
  | { type: 'hitstop'; sec: number }
  | { type: 'zoom_pulse'; amount: number }
  | { type: 'burst'; x: number; y: number; color: number; count: number; speed: number }
  | { type: 'text'; x: number; y: number; text: string; color: string; size: number }
  | { type: 'notice'; text: string; kind: 'wave' | 'boss' | 'awakening' | 'room' }
  | { type: 'beam'; x1: number; y1: number; x2: number; y2: number; width: number; color: number; life: number }
  | { type: 'lightning'; points: Array<{ x: number; y: number }>; color: number; thick?: boolean; life: number }
  | { type: 'ring'; x: number; y: number; radius: number; color: number; life: number }
  | { type: 'afterimage'; x: number; y: number; scale: number; flipX: boolean };
