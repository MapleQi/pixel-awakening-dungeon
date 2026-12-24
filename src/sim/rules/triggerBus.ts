import { EffectContext } from '../core/types';

export const MAX_CHAIN_DEPTH = 4;
export const MAX_EVENTS_PER_TICK = 320;

export interface TriggerEventPayloads {
  OnAttack: { aimAngle: number; attackIndex: number; ctx: EffectContext };
  OnHit: { enemyId: number; damage: number; isCrit: boolean; x: number; y: number; ctx: EffectContext };
  OnCrit: { enemyId: number; damage: number; x: number; y: number; ctx: EffectContext };
  OnKill: { enemyId: number; enemyMaxHp: number; x: number; y: number; isBoss: boolean; ctx: EffectContext };
  OnDash: { startX: number; startY: number; dirX: number; dirY: number; ctx: EffectContext };
  OnDamaged: { rawDamage: number; finalDamage: number; absorbedByShield: number; ctx: EffectContext };
  OnHeal: { amount: number; overflow: number; ctx: EffectContext };
  OnRoomClear: { roomId: number; isBossRoom: boolean; ctx: EffectContext };
  OnTick: { dt: number; simTime: number; ctx: EffectContext };
}

export type TriggerEventName = keyof TriggerEventPayloads;

export interface RegisteredHook<K extends TriggerEventName = TriggerEventName> {
  id: string;
  sourceId: string;
  event: K;
  priority: number;
  icdSec: number;
  lastFiredAt: number;
  handler: (payload: TriggerEventPayloads[K]) => void;
}

/**
 * Recursion-safe, ICD-protected Trigger-Effect Event Bus.
 * Guarantees zero infinite loops even when 100+ cards cross-trigger each other.
 */
export class TriggerBus {
  private readonly hooksByEvent = new Map<TriggerEventName, RegisteredHook[]>();
  private eventsThisTick = 0;
  private simTime = 0;

  resetTickBudget(simTime: number): void {
    this.eventsThisTick = 0;
    this.simTime = simTime;
  }

  register<K extends TriggerEventName>(opts: {
    id: string;
    sourceId: string;
    event: K;
    priority?: number;
    icdSec?: number;
    handler: (payload: TriggerEventPayloads[K]) => void;
  }): void {
    let list = this.hooksByEvent.get(opts.event);
    if (!list) {
      list = [];
      this.hooksByEvent.set(opts.event, list);
    }
    const existingIdx = list.findIndex((h) => h.id === opts.id);
    const entry: RegisteredHook<K> = {
      id: opts.id,
      sourceId: opts.sourceId,
      event: opts.event,
      priority: opts.priority ?? 0,
      icdSec: opts.icdSec ?? 0,
      lastFiredAt: -999,
      handler: opts.handler,
    };
    if (existingIdx >= 0) {
      list[existingIdx] = entry as unknown as RegisteredHook;
    } else {
      list.push(entry as unknown as RegisteredHook);
    }
    list.sort((a, b) => b.priority - a.priority);
  }

  unregisterBySource(sourceId: string): void {
    for (const list of this.hooksByEvent.values()) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].sourceId === sourceId) list.splice(i, 1);
      }
    }
  }

  clear(): void {
    this.hooksByEvent.clear();
    this.eventsThisTick = 0;
  }

  emit<K extends TriggerEventName>(event: K, payload: TriggerEventPayloads[K]): void {
    if (payload.ctx.chainDepth > MAX_CHAIN_DEPTH) return;
    if (this.eventsThisTick >= MAX_EVENTS_PER_TICK) return;
    this.eventsThisTick++;

    const list = this.hooksByEvent.get(event);
    if (!list || list.length === 0) return;

    // Iterate snapshot so hooks can safely add/remove other hooks
    const snapshot = list.slice();
    for (let i = 0; i < snapshot.length; i++) {
      const hook = snapshot[i];
      if (hook.icdSec > 0 && this.simTime - hook.lastFiredAt < hook.icdSec) {
        continue;
      }
      hook.lastFiredAt = this.simTime;
      (hook.handler as (p: TriggerEventPayloads[K]) => void)(payload);
    }
  }

  getEventCountThisTick(): number {
    return this.eventsThisTick;
  }
}
