/**
 * What the Attune layer shows: the current Attune (from attune.start, filled
 * by attune.done) and Sigils waiting for their moment. Module signals, so the
 * opening hook and labs can read them without a provider.
 */
import { signal } from '@preact/signals';
import type { RealmId } from '@facet/content';
import type { AttuneResult, GameStore } from '@facet/engine';

export interface AttuneShow {
  /** Bumps per Attune; the sequence restarts only when it changes. */
  id: number;
  realm: RealmId;
  from: RealmId | null;
  /** Null between attune.start and attune.done (same tick in the store). */
  result: AttuneResult | null;
}

export interface SigilShow {
  realm: RealmId;
  essence: number;
}

/** The Attune sequence on screen, or null. */
export const attuneShow = signal<AttuneShow | null>(null);
/** Sigils earned and not yet shown, oldest first. */
export const sigilQueue = signal<readonly SigilShow[]>([]);

let nextId = 1;

export function playAttune(show: Omit<AttuneShow, 'id'>): void {
  attuneShow.value = { ...show, id: nextId++ };
}

/** attune.done: fill the running sequence's result (or start one if none runs). */
export function finishAttune(result: AttuneResult): void {
  const cur = attuneShow.peek();
  if (cur && cur.realm === result.realm && cur.result === null)
    attuneShow.value = { ...cur, result };
  else playAttune({ realm: result.realm, from: result.from, result });
}

export function closeAttune(): void {
  attuneShow.value = null;
}

export function queueSigil(s: SigilShow): void {
  if (sigilQueue.peek().some((q) => q.realm === s.realm)) return;
  sigilQueue.value = [...sigilQueue.peek(), s];
}

export function shiftSigil(): void {
  sigilQueue.value = sigilQueue.peek().slice(1);
}

export function resetAttuneLayer(): void {
  attuneShow.value = null;
  sigilQueue.value = [];
}

/** Subscribes the layer to the store's events. Returns the unsubscribe. */
export function listenAttune(store: GameStore): () => void {
  const offs = [
    store.events.on('attune.start', ({ realm, from }) => playAttune({ realm, from, result: null })),
    store.events.on('attune.done', finishAttune),
    store.events.on('sigil.earned', (p) => queueSigil(p)),
  ];
  return () => offs.forEach((off) => off());
}
