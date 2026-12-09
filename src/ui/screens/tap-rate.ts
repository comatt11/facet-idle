/**
 * Rolling Dust per second from taps, separate from turret (idle) income.
 * UI-only: samples what each tap actually credited over the last few seconds.
 */
import { useSignal, type ReadonlySignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';

export const TAP_WINDOW_S = 3;

export function createTapRate(windowS = TAP_WINDOW_S) {
  const samples: { t: number; amount: number }[] = [];
  const prune = (nowMs: number) => {
    const cutoff = nowMs - windowS * 1000;
    while (samples.length && samples[0]!.t <= cutoff) samples.shift();
  };
  return {
    add(amount: number, nowMs: number) {
      if (amount > 0) samples.push({ t: nowMs, amount });
    },
    /** Dust per second over the window ending now. 0 once taps stop for a full window. */
    rate(nowMs: number): number {
      prune(nowMs);
      return samples.reduce((s, x) => s + x.amount, 0) / windowS;
    },
    get size() {
      return samples.length;
    },
  };
}

/** Tap Dust/s as a signal, refreshed 4x a second while taps are in the window. */
export function useTapRate(): { add: (amount: number) => void; rate: ReadonlySignal<number> } {
  const meter = useRef(createTapRate());
  const rate = useSignal(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  const refresh = () => {
    const m = meter.current;
    rate.value = m.rate(performance.now());
    if (m.size === 0 && timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  };
  return {
    add(amount) {
      meter.current.add(amount, performance.now());
      refresh();
      if (!timer.current) timer.current = setInterval(refresh, 250);
    },
    rate,
  };
}
