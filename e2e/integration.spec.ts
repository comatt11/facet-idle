import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('buy and open real packs, gems land in the collection', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1e5));
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Packs', exact: true }).tap();
  // The pack supply starts a run with 3 packs: buy those one at a time.
  await expect(page.getByTestId('pack-supply')).toContainText('3 packs ready');
  for (let i = 0; i < 3; i++)
    await page.getByRole('button', { name: 'Buy Rough Pack', exact: true }).tap();
  await expect(page.getByTestId('queue-count')).toHaveText('3');
  await expect(page.getByTestId('pack-supply')).toContainText('Supply empty');
  await page.getByTestId('open-packs').tap();
  await page.getByTestId('pack').tap();
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('summary')).toBeVisible();
  const owned = await page.evaluate(
    () => Object.keys(window.__facet!.state.value.collection).length,
  );
  expect(owned).toBeGreaterThan(0);
  // Count bought packs only: idle turrets can break a Geode lode mid-test and queue its pack.
  const bought = await page.evaluate(
    () => window.__facet!.state.value.packQueue.filter((p) => p.source === 'bought').length,
  );
  expect(bought).toBe(2);
  await page.getByTestId('opening-close').tap();
  await nav.getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.locator('.gem-card--owned')).toHaveCount(owned);
  expect(errors).toEqual([]);
});

test('settings export produces a code that imports back', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1234));
  await page.getByTestId('open-settings').tap();
  await page.getByTestId('export-save').tap();
  const code = await page.getByTestId('export-code').inputValue();
  expect(code.length).toBeGreaterThan(20);
  await page.getByTestId('import-code').fill(code);
  await page.getByTestId('import-save').tap();
  await expect(page.getByTestId('import-summary')).toBeVisible();
});
