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
  await page.getByRole('button', { name: 'Buy 10 Rough Pack' }).tap();
  await expect(page.getByTestId('queue-count')).toHaveText('10');
  await page.getByTestId('open-packs').tap();
  await page.getByTestId('pack').tap();
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('summary')).toBeVisible();
  const owned = await page.evaluate(
    () => Object.keys(window.__facet!.state.value.collection).length,
  );
  expect(owned).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__facet!.state.value.packQueue.length)).toBe(9);
  await page.getByTestId('opening-close').tap();
  await nav.getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.locator('.gem-card--owned')).toHaveCount(owned);
  expect(errors).toEqual([]);
});

test('settings export produces a code that imports back', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1234));
  await page.getByRole('navigation').getByRole('button', { name: 'More', exact: true }).tap();
  await page.getByTestId('more-settings').tap();
  await page.getByTestId('export-save').tap();
  const code = await page.getByTestId('export-code').inputValue();
  expect(code.length).toBeGreaterThan(20);
  await page.getByTestId('import-code').fill(code);
  await page.getByTestId('import-save').tap();
  await expect(page.getByTestId('import-summary')).toBeVisible();
});

test('collection fits a 360 px phone without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/?fixture=full');
  await page.getByRole('navigation').getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.getByTestId('collection-score')).toBeVisible();
  const overflow = await page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.collection *')];
    return els.filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5).length;
  });
  expect(overflow).toBe(0);
  const card = await page.locator('.gem-card').first().boundingBox();
  expect(card!.width).toBeGreaterThanOrEqual(44);
});
