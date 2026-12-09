/**
 * Idle Dust arrives on turret hits. The engine still credits income every tick
 * (totals, saves and offline maths are untouched); while the Mine screen shows
 * firing turrets, each tick's Dust is held back as pending on the HUD counter
 * and released when a bolt lands, so the counter steps up per hit.
 */
import type { GameStore } from '@facet/engine';
import { useEffect, useRef } from 'preact/hooks';
import { addPending, releasePending } from '../fx';

/** If no hit lands for this long (paused animations, background tab), show the Dust anyway. */
export const MAX_HOLD_MS = 2000;

export interface HeldIncome {
  /**
   * Release Dust held since the last hit for a hit pop; returns the amount.
   * Only whole Dust is released (the fraction stays held), so a hit never shows +0:
   * below 1 held Dust it returns 0 and the caller shows nothing.
   */
  take: () => number;
}

export function createHeldIncome(store: GameStore, now: () => number = () => performance.now()) {
  let held = 0;
  let last = now();
  /** Release everything (safety and dispose). */
  const flush = (): number => {
    const n = held;
    held = 0;
    last = now();
    if (n > 0) releasePending('dust', n);
    return n;
  };
  /** Release whole Dust for a hit; keep the fraction. */
  const take = (): number => {
    if (held < 1) return 0;
    // Past the point where formatNumber shows decimals, the fraction no longer matters.
    const n = held >= 1e6 ? held : Math.floor(held);
    held -= n;
    last = now();
    releasePending('dust', n);
    return n;
  };
  const off = store.events.on('hud.dust.tick', ({ dust }) => {
    if (!(dust > 0)) return;
    held += dust;
    addPending('dust', dust);
    if (now() - last > MAX_HOLD_MS) flush();
  });
  return {
    take,
    flush,
    held: () => held,
    sinceTakeMs: () => now() - last,
    dispose() {
      off();
      flush();
    },
  };
}

/** Hold idle Dust while `active` (turrets visibly firing). Releases all on unmount. */
export function useHeldIncome(store: GameStore, active: boolean): HeldIncome {
  const ref = useRef<ReturnType<typeof createHeldIncome> | null>(null);
  useEffect(() => {
    if (!active) return;
    const h = createHeldIncome(store);
    ref.current = h;
    // Ticks stop while the tab is hidden; this catches a stalled release too.
    const id = setInterval(() => {
      if (h.held() > 0 && h.sinceTakeMs() > MAX_HOLD_MS) h.flush();
    }, 500);
    return () => {
      clearInterval(id);
      h.dispose();
      ref.current = null;
    };
  }, [store, active]);
  return { take: () => ref.current?.take() ?? 0 };
}
