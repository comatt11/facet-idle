/**
 * Where the Mine screen reads its lode from. The store source reads the real
 * engine (X1); the lab source (mock-lode.ts) runs a local stand-in so the
 * screen can be built and profiled before the engine lands.
 */
import type { ReadonlySignal } from '@preact/signals';
import { computed } from '@preact/signals';
import type { EventEmitter, GameStore, LodeState, LodeView } from '@facet/engine';

export interface LodeSource {
  lode: ReadonlySignal<LodeState>;
  view: ReadonlySignal<LodeView>;
  /** Show the lode HUD (HP bar, depth). False while the engine has never damaged a lode. */
  live: ReadonlySignal<boolean>;
  events: Pick<EventEmitter, 'on'>;
  /** Break payouts are real store credits (hold them on the HUD until the flight lands). */
  credits: boolean;
  /** Tap the gem. Returns the Dust it paid (for the +N pop). */
  tap(weak: boolean): number;
  challenge(): void;
  destroy(): void;
}

export function storeLodeSource(store: GameStore): LodeSource {
  const lode = computed(() => store.state.value.run.lode);
  return {
    lode,
    view: store.derived.lode,
    // Before the lodes engine lands the lode never takes damage: keep today's
    // Mine (no frozen full HP bar) until something has actually been chipped.
    live: computed(() => {
      const s = store.state.value;
      const l = s.run.lode;
      return l.depth > 1 || l.hp < l.maxHp || s.stats.lodesBroken > 0 || s.records.bestDepth > 1;
    }),
    events: store.events,
    credits: true,
    tap(weak) {
      const before = store.state.peek().currencies.dust;
      store.actions.tap({ weak });
      return store.state.peek().currencies.dust - before;
    },
    challenge() {
      store.actions.challengeBoss();
    },
    destroy() {},
  };
}
