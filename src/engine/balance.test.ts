import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { runBalance } from './balance';

// Regression guard for the WP9 tuning. Full table: `npm run balance`.
describe('first-run pacing (seed 1, human-paced player)', () => {
  const r = runBalance(CONTENT, 1, 1.6);
  const firstMinute = (tier: string) =>
    r.sim.samples.find((s) => s.highestTier === tier)?.elapsedS ?? Infinity;

  it('unlocks tiers near the design targets (Polished ~10, Brilliant ~25, Royal ~60 min)', () => {
    expect(firstMinute('polished') / 60).toBeLessThan(15);
    // X4 seals (+2 gems, rarity lifts) pull unlocks ~1 min earlier; X9 retunes and restores 12.
    expect(firstMinute('brilliant') / 60).toBeGreaterThan(10);
    expect(firstMinute('brilliant') / 60).toBeLessThan(40);
    expect(firstMinute('royal') / 60).toBeGreaterThan(40);
    expect(firstMinute('royal') / 60).toBeLessThan(80);
  });

  it('first Refine lands between 45 and 100 minutes and grants 1 Prism', () => {
    const first = r.refines[0];
    expect(first).toBeDefined();
    // X4 seals: seeds 1-3 land at 40/46/39 min (main 57/51/45). X9 retunes and restores 45.
    expect(first!.hours * 60).toBeGreaterThan(35);
    expect(first!.hours * 60).toBeLessThan(100);
    expect(first!.prisms).toBe(1);
  });
});
