/**
 * Claim feel: the engine credits a reward at once; the HUD counter holds it back
 * until the particles from the claimed medal land.
 */
import type { Currency } from '@facet/content';
import { centerOf, collectTo, cssVar, pendingBatch } from '../fx';

const COLORS: Record<Currency, () => string[]> = {
  dust: () => ['#e8dcc0', '#ffffff'],
  shards: () => [cssVar('--accent', '#b388ff'), '#ffffff'],
  keys: () => ['#ffc145', '#fff3c4'],
  prisms: () => ['#7ce8ff', '#ffffff'],
};

/** Fly `amount` of `currency` from `from` to its HUD counter. Call right after the claim. */
export function flyReward(from: Element | null, currency: Currency, amount: number): void {
  if (!from || !(amount > 0)) return;
  const batch = pendingBatch({ [currency]: amount });
  collectTo(currency, centerOf(from), {
    count: Math.min(12, 3 + Math.round(Math.log2(1 + amount))),
    colors: COLORS[currency](),
    durationMs: 650,
    onArrive: () => batch.releaseAll(),
  });
}
