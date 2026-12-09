/**
 * The UI-side game loop. Calls actions.tick(dt) on an interval; the engine
 * owns all simulation. While WP2 is pending, tick throws NotImplementedError
 * and the loop stops after the first attempt instead of spamming.
 */
import { useEffect } from 'preact/hooks';
import type { GameStore } from '@facet/engine';
import { NotImplementedError } from '@facet/engine';

export const TICK_MS = 100;
/** Cap one tick at this many seconds; longer gaps belong to offline earnings. */
export const MAX_TICK_S = 1;

export function startGameLoop(store: GameStore, now: () => number = () => Date.now()): () => void {
  let last = now();
  let stopped = false;
  const id = setInterval(() => {
    if (stopped) return;
    const t = now();
    const dt = Math.min(MAX_TICK_S, (t - last) / 1000);
    last = t;
    try {
      store.actions.tick(dt);
    } catch (e) {
      if (e instanceof NotImplementedError) {
        stopped = true;
        clearInterval(id);
        return;
      }
      throw e;
    }
  }, TICK_MS);
  return () => {
    stopped = true;
    clearInterval(id);
  };
}

export function useGameLoop(store: GameStore): void {
  useEffect(() => startGameLoop(store), [store]);
}
