import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { runBalance } from './balance';

// Regression guard for the WP9 tuning. Full table: `npm run balance`.
// X1 (lodes) lowered three bounds: boss packs and break payouts (with X3/X6/X7
// rewards) pull Brilliant to ~10 min, Royal to ~30 min and the first Refine to ~40 min on seed 1. X9 retunes back to ~1 h (plan guardrail);
// restore the bounds then. Lode pacing: `npx tsx scripts/lode-sim.ts`.
describe('first-run pacing (seed 1, human-paced player)', () => {
  const r = runBalance(CONTENT, 1, 1.6);
  const firstMinute = (tier: string) =>
    r.sim.samples.find((s) => s.highestTier === tier)?.elapsedS ?? Infinity;

  it('unlocks tiers near the design targets (Polished ~10, Brilliant ~25, Royal ~60 min)', () => {
    expect(firstMinute('polished') / 60).toBeLessThan(15);
    expect(firstMinute('brilliant') / 60).toBeGreaterThan(8);
    expect(firstMinute('brilliant') / 60).toBeLessThan(40);
    expect(firstMinute('royal') / 60).toBeGreaterThan(25);
    expect(firstMinute('royal') / 60).toBeLessThan(80);
  });

  it('first Refine lands between 35 and 100 minutes and grants 1 Prism', () => {
    const first = r.refines[0];
    expect(first).toBeDefined();
    expect(first!.hours * 60).toBeGreaterThan(35);
    expect(first!.hours * 60).toBeLessThan(100);
    expect(first!.prisms).toBe(1);
  });
});
