/**
 * Colossus tuning (Phase 2, expansion plan feature 14). Starting data at the
 * plan's numbers. Owned by the Colossus package (Y5).
 */
import type { Family, PackTier } from './types';

export const COLOSSUS_TUNING = {
  /**
   * Max HP = this x the Dust of the best run so far. Runs grow 2-10x each early
   * on, so a small multiple dies inside the next run (Y7: 3x died in 15 min).
   * Family mastery multiplies Colossus damage (x2.5 to x3 by the time it
   * arrives) and Radiant score brings Prisms sooner, so the coherence pass
   * raised this from 300: 8 seeds, median 6.3 h of play from arrival to kill
   * (300 without mastery: 6.8 h; 300 with mastery: 2.4 h).
   */
  hpBestRunDustMult: 6000,
  /** The first Colossus arrives with this Refine (later runs grow slower, so it lasts). */
  firstAtRefine: 5,
  /** The next Colossus arrives this long after a kill (real time). */
  respawnMs: 7 * 24 * 3600 * 1000,
  /** A crack shows at every 10% of HP lost (9 stages before the kill). */
  crackStep: 0.1,
  /** The kill pays this many packs of this tier. */
  reward: { tier: 'relic' as PackTier, count: 1 },
  /** Family order; each Colossus is a different family than the last. */
  families: ['ember', 'tide', 'verdant', 'storm', 'umbra', 'lumen'] as readonly Family[],
} as const;
