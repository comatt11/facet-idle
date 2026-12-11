import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { computed, type ReadonlySignal } from '@preact/signals';
import { MAX_STARS } from '@facet/content';
import { starCapOf, type GameStore } from '@facet/engine';

const StoreContext = createContext<GameStore | null>(null);

export const StoreProvider = StoreContext.Provider;

export function useStore(): GameStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore outside <StoreProvider>');
  return store;
}

/** The store, or null outside a provider (pure panels rendered in tests). */
export const useOptionalStore = (): GameStore | null => useContext(StoreContext);

const starCaps = new WeakMap<GameStore, ReadonlySignal<number>>();

/**
 * Star cap of every gem (MAX_STARS, 6 with the Sixth Star Essence perk). A computed
 * per store, so star rows re-render only when the cap moves. MAX_STARS outside a provider.
 */
export function useStarCap(): number {
  const store = useOptionalStore();
  if (!store) return MAX_STARS;
  let cap = starCaps.get(store);
  if (!cap) {
    cap = computed(() => starCapOf(store.state.value, store.content));
    starCaps.set(store, cap);
  }
  return cap.value;
}
