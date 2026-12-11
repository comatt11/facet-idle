import type { Page } from '@playwright/test';
import { SETS } from '../src/content/sets';

/** Every set id, so a seeded save's booster cards count as already revealed. */
export const ALL_SET_IDS = SETS.map((s) => s.id);

/**
 * Specs about other systems load saves (or debug-grant gems) that complete
 * sets; the booster card reveal would cover the screen. Mark every card seen.
 */
export async function skipBoosterReveals(page: Page): Promise<void> {
  await page.addInitScript((ids) => {
    localStorage.setItem('facet.boosters.seen', JSON.stringify(ids));
  }, ALL_SET_IDS);
}
