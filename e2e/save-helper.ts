import { expect, type Page } from '@playwright/test';

/**
 * Write the save now, the way the app does when the page is hidden (pagehide
 * flushes; the timed autosave only runs every 10 s). Use before a reload instead
 * of sleeping: the save is checked to be stamped after this call.
 */
export async function flushSave(page: Page): Promise<void> {
  const savedAt = await page.evaluate(() => {
    const since = Date.now();
    window.dispatchEvent(new Event('pagehide'));
    const raw = localStorage.getItem('facet.save');
    const lastSeen = raw ? ((JSON.parse(raw) as { lastSeen?: number }).lastSeen ?? 0) : 0;
    return { since, lastSeen };
  });
  expect(savedAt.lastSeen, 'save written by the pagehide flush').toBeGreaterThanOrEqual(
    savedAt.since,
  );
}
