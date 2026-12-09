/**
 * The store is the one object the UI talks to (WP0 contract):
 *   state   : readonly signal of GameState. Never mutate it from the UI.
 *   derived : readonly signals computed from state and content.
 *   actions : the only way to change state.
 *   events  : juice hooks (sound, particles) and UI notifications.
 *   content : the validated catalog the store was created with.
 */
import type { ReadonlySignal } from '@preact/signals-core';
import { computed, signal } from '@preact/signals-core';
import type { Content, PackTier, Rarity } from '@facet/content';
import { assertValidContent } from '@facet/content';
import type { GameActions } from './actions';
import { NotImplementedError } from './errors';
import type { EventEmitter } from './events';
import { createEmitter } from './events';
import { createInitialState } from './state';
import type { GameState } from './types';

export interface Derived {
  /** Dust per second after every multiplier. */
  incomePerSecond: ReadonlySignal<number>;
  collectionScore: ReadonlySignal<number>;
  uniqueGems: ReadonlySignal<number>;
  /** Fraction of the 30-point luck cap in use, 0..1. */
  luckPoints: ReadonlySignal<number>;
  canRefine: ReadonlySignal<boolean>;
  /** Prisms a Refine would grant right now. */
  refinePreview: ReadonlySignal<number>;
  /** Effective price per tier after discounts. */
  packPrice: ReadonlySignal<Record<PackTier, number>>;
  /** Best rarity rolled for the pack at the head of the queue, for the pre-roll tell. Null if empty. */
  nextPackTell: ReadonlySignal<Rarity | null>;
}

export interface GameStore {
  readonly state: ReadonlySignal<GameState>;
  readonly derived: Derived;
  readonly actions: GameActions;
  readonly events: EventEmitter;
  readonly content: Content;
}

export interface StoreOptions {
  content: Content;
  initial?: GameState;
  /** Clock, injectable for tests and the simulator. Defaults to Date.now. */
  now?: () => number;
}

/**
 * WP0: returns a store with a real initial state and derived signals that
 * compute what they can from the empty catalog; every action throws
 * NotImplementedError. WP2 replaces the body of this function.
 */
export function createStore(opts: StoreOptions): GameStore {
  assertValidContent(opts.content);
  const now = opts.now ?? (() => Date.now());
  const state = signal<GameState>(opts.initial ?? createInitialState({ now: now() }));
  const events = createEmitter();

  const derived: Derived = {
    incomePerSecond: computed(() => state.value.run.mines),
    collectionScore: computed(() => 0),
    uniqueGems: computed(() => Object.keys(state.value.collection).length),
    luckPoints: computed(() => 0),
    canRefine: computed(() => false),
    refinePreview: computed(() => 0),
    packPrice: computed(
      () =>
        Object.fromEntries(opts.content.packs.map((p) => [p.id, p.price.amount])) as Record<
          PackTier,
          number
        >,
    ),
    nextPackTell: computed(() => null),
  };

  const stub = (name: string) => () => {
    throw new NotImplementedError(`actions.${name}`);
  };

  const actions: GameActions = {
    tick: stub('tick'),
    tap: stub('tap'),
    buyMine: stub('buyMine'),
    buyPack: stub('buyPack'),
    openPack: stub('openPack'),
    openPacks: stub('openPacks'),
    rerollCard: stub('rerollCard'),
    buyUpgrade: stub('buyUpgrade'),
    buyPrismPerk: stub('buyPrismPerk'),
    craftGem: stub('craftGem'),
    refine: stub('refine'),
    collectOffline: stub('collectOffline'),
    markSeen: stub('markSeen'),
    updateSettings(patch) {
      state.value = { ...state.value, settings: { ...state.value.settings, ...patch } };
    },
    replaceState(next) {
      state.value = next;
    },
    debug: {
      grant: stub('debug.grant'),
      forceRarity: stub('debug.forceRarity'),
      warp: stub('debug.warp'),
    },
  };

  return { state, derived, actions, events, content: opts.content };
}
