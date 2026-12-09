/**
 * Amounts already credited by the engine but still "in flight" on screen. The
 * engine applies a pack's Shards and new gems the instant it opens; counters
 * subtract the pending amount so they tick up when the particles land instead.
 */
import { signal } from '@preact/signals';

export const pending = signal<Readonly<Record<string, number>>>({});

export function addPending(name: string, amount: number): void {
  if (!(amount > 0)) return;
  const p = pending.peek();
  pending.value = { ...p, [name]: (p[name] ?? 0) + amount };
}

export function releasePending(name: string, amount: number): void {
  const p = pending.peek();
  const cur = p[name] ?? 0;
  if (cur <= 0 || !(amount > 0)) return;
  pending.value = { ...p, [name]: Math.max(0, cur - amount) };
}

/** A batch of pending amounts that can be released piecemeal or all at once. */
export function pendingBatch(amounts: Record<string, number>) {
  const left: Record<string, number> = {};
  for (const [k, v] of Object.entries(amounts)) {
    if (v > 0) {
      left[k] = v;
      addPending(k, v);
    }
  }
  return {
    release(name: string, amount: number) {
      const a = Math.min(amount, left[name] ?? 0);
      if (a <= 0) return;
      left[name]! -= a;
      releasePending(name, a);
    },
    releaseAll() {
      for (const [k, v] of Object.entries(left)) {
        if (v > 0) releasePending(k, v);
        left[k] = 0;
      }
    },
  };
}
export type PendingBatch = ReturnType<typeof pendingBatch>;
