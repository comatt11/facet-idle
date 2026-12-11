import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { GameStore } from '@facet/engine';

const StoreContext = createContext<GameStore | null>(null);

export const StoreProvider = StoreContext.Provider;

export function useStore(): GameStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore outside <StoreProvider>');
  return store;
}

/** The store, or null outside a provider (pure panels rendered in tests). */
export const useOptionalStore = (): GameStore | null => useContext(StoreContext);
