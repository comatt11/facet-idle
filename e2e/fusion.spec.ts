import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

// Y3 Fusion Press: Open 10 with the Press owned fuses shattered triples in the bulk grid.

/** Every family gem at 5 stars, the Press owned, `packs` Brilliant packs queued. */
export async function seedFusion(page: Page, packs = 11) {
  await page.evaluate((n) => {
    const store = window.__facet!;
    const s = structuredClone(store.state.value);
    for (const g of store.content.gems)
      if (g.family !== null)
        s.collection[g.id] = { stars: 5, overflow: 4, firstFound: 1, seen: true, radiant: false };
    s.run.upgrades['fusion-press'] = 1;
    s.packQueue = Array.from({ length: n }, () => ({
      tier: 'brilliant' as const,
      seal: null,
      family: null,
      source: 'bought' as const,
    }));
    // Test-only: the store exposes state read-only; the signal underneath is writable.
    (store.state as unknown as { value: typeof s }).value = s;
  }, packs);
}

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('Open 10 with the Fusion Press slams triples and counts fusions', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await seedFusion(page);
  await page.evaluate(() => {
    const w = window as unknown as { __slams: number[] };
    w.__slams = [];
    window.__facet!.events.on('fusion.slam', (p) => w.__slams.push(p.chain));
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  // One single open to reach the summary bar, then Open 10.
  await page.getByTestId('pack').tap();
  const openTen = page.getByTestId('open-ten');
  // Advance the reveal; stop on the summary (a tap there opens the next pack).
  const opening = page.getByTestId('opening');
  for (let i = 0; i < 20 && (await opening.getAttribute('data-phase')) !== 'summary'; i++) {
    await opening.tap({ position: { x: 20, y: 300 } });
    await page.waitForTimeout(150);
  }
  // The last advancing tap can land on a card as it becomes pickable for a reroll.
  if (await page.getByTestId('reroll-bar').isVisible())
    await page.getByTestId('reroll-bar').getByRole('button', { name: 'Cancel' }).tap();
  await openTen.tap();
  const counter = page.getByTestId('fusion-counter');
  await expect(counter.locator('.fusion-counter__pill')).toBeVisible();
  const fusions = await page.evaluate(() => window.__facet!.state.value.stats.fusions);
  expect(fusions).toBeGreaterThan(0);
  await expect(counter).toContainText(`×${fusions}`, { timeout: 15_000 });
  const slams = await page.evaluate(
    () => (window as unknown as { __slams: number[] }).__slams.length,
  );
  expect(slams).toBe(fusions);
  await expect(page.getByTestId('fusion-output').first()).toBeVisible();
  expect(errors).toEqual([]);
});
