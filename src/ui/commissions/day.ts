/**
 * Local calendar day for Commissions. The engine has no clock; the UI passes
 * the day key to rollCommissions whenever it differs from the save's.
 */
import { useEffect } from 'preact/hooks';
import type { GameStore } from '@facet/engine';

/** "YYYY-MM-DD" in the device's local time zone. */
export function localDayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Roll today's Commissions if the save is on another day. Returns true when it rolled. */
export function syncCommissionDay(store: GameStore, now: Date = new Date()): boolean {
  const key = localDayKey(now);
  if (store.state.peek().commissions.dayKey === key) return false;
  try {
    store.actions.rollCommissions(key);
    return true;
  } catch (e) {
    console.warn('rollCommissions failed', e);
    return false;
  }
}

/** Keep Commissions on the local day: on mount, every few seconds, and on resume. */
export function useCommissionDay(store: GameStore, intervalMs = 5_000): void {
  useEffect(() => {
    const check = () => syncCommissionDay(store);
    check();
    const timer = setInterval(check, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [store, intervalMs]);
}
