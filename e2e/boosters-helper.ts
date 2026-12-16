import type { Page } from '@playwright/test';

/**
 * Specs about other systems load saves (or debug-grant gems) that complete
 * sets; the booster forge would cover the screen. Keep it from opening by
 * itself (the Power panel's Form button still opens it).
 */
export async function skipBoosterReveals(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('facet.boosters.defer', '1');
  });
}
