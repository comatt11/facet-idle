/**
 * Seam ranks (T4 owns): six plating palettes (iron, bronze, steel, cobalt,
 * violet, gold) that repeat with one, two and three chevron pips: 18 ranks.
 * rank = Derived.battery.rank (Seams struck this run). Until T4 lands every
 * rank draws the starting plating.
 */
export const RANK_COUNT = 18;

export interface RankStyle {
  /** Plating palette index 0..5. */
  plating: number;
  /** Chevron pips 0..3 (0 below the first Seam). */
  pips: number;
}

export function rankStyle(_rank: number): RankStyle {
  return { plating: 0, pips: 0 };
}
