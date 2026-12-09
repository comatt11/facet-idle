/**
 * Engine event names (WP0 contract). The audio module (WP8) maps every one of
 * these to a clip; the UI (WP3/WP5) listens for juice. Add names here, never ad hoc.
 */
import type { Rarity } from '@facet/content';
import type { OpenResult, RefineResult, RevealedCard } from './types';

export interface GameEvents {
  'pack.hover': { tier: string };
  'pack.tell.rare': { tier: string };
  'pack.tell.epic': { tier: string };
  'pack.tear': { tier: string };
  'card.flip': { card: RevealedCard };
  'card.reveal.common': { card: RevealedCard };
  'card.reveal.uncommon': { card: RevealedCard };
  'card.reveal.rare': { card: RevealedCard };
  'card.reveal.epic': { card: RevealedCard };
  'card.reveal.legendary': { card: RevealedCard };
  'card.reveal.mythic': { card: RevealedCard };
  'card.new': { card: RevealedCard };
  'card.shatter': { card: RevealedCard };
  'hud.dust.tick': { dust: number };
  'hud.shards.count': { shards: number };
  'upgrade.buy': { id: string; level: number };
  'set.complete': { setId: string };
  'refine.start': Record<string, never>;
  'refine.done': RefineResult;
  /** Not a sound hook, but the UI needs them. */
  'pack.opened': OpenResult;
  'pack.bought': { tier: string; count: number };
  'tier.unlocked': { tier: string };
  'key.dropped': { amount: number };
  'achievement.unlocked': { id: string };
}

export type GameEventName = keyof GameEvents;

export const EVENT_NAMES = [
  'pack.hover',
  'pack.tell.rare',
  'pack.tell.epic',
  'pack.tear',
  'card.flip',
  'card.reveal.common',
  'card.reveal.uncommon',
  'card.reveal.rare',
  'card.reveal.epic',
  'card.reveal.legendary',
  'card.reveal.mythic',
  'card.new',
  'card.shatter',
  'hud.dust.tick',
  'hud.shards.count',
  'upgrade.buy',
  'set.complete',
  'refine.start',
  'refine.done',
  'pack.opened',
  'pack.bought',
  'tier.unlocked',
  'key.dropped',
  'achievement.unlocked',
] as const satisfies readonly GameEventName[];

export const revealEventFor = (rarity: Rarity): GameEventName => `card.reveal.${rarity}`;

export type Listener<E extends GameEventName> = (payload: GameEvents[E]) => void;

export interface EventEmitter {
  on<E extends GameEventName>(event: E, listener: Listener<E>): () => void;
  off<E extends GameEventName>(event: E, listener: Listener<E>): void;
  emit<E extends GameEventName>(event: E, payload: GameEvents[E]): void;
}

/** Minimal synchronous emitter. Pure; safe in the engine and in tests. */
export function createEmitter(): EventEmitter {
  const listeners = new Map<GameEventName, Set<(p: unknown) => void>>();
  return {
    on(event, listener) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener as (p: unknown) => void);
      return () => this.off(event, listener);
    },
    off(event, listener) {
      listeners.get(event)?.delete(listener as (p: unknown) => void);
    },
    emit(event, payload) {
      listeners.get(event)?.forEach((l) => l(payload));
    },
  };
}
