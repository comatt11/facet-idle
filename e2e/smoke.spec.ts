import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('app boots in portrait with HUD and nav', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('hud')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.getByTestId('screen-collection')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every screen is reachable and the nav clears the viewport', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  for (const name of ['Packs', 'Upgrades', 'Mine']) {
    await page.getByRole('navigation').getByRole('button', { name, exact: true }).tap();
    await expect(page.getByTestId(`screen-${name.toLowerCase()}`)).toBeVisible();
  }
  await page.getByRole('navigation').getByRole('button', { name: 'More', exact: true }).tap();
  await page.getByTestId('more-refine').tap();
  await expect(page.getByTestId('screen-refine')).toBeVisible();
  await page.getByTestId('back').tap();
  await page.getByTestId('more-settings').tap();
  await expect(page.getByTestId('screen-settings')).toBeVisible();
  await expect(page.getByTestId('install-panel')).toBeVisible();
  const nav = await page.getByRole('navigation').boundingBox();
  expect(nav).not.toBeNull();
  expect(nav!.y + nav!.height).toBeLessThanOrEqual(844);
  for (const btn of await page.getByRole('navigation').getByRole('button').all()) {
    const box = await btn.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(errors).toEqual([]);
});

test('tapping the mine earns Dust without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const before = await page.evaluate(() => window.__facet!.state.value.currencies.dust);
  await page.getByTestId('mine-tap').tap();
  await expect
    .poll(() => page.evaluate(() => window.__facet!.state.value.currencies.dust))
    .toBeGreaterThan(before);
  expect(errors).toEqual([]);
});

test('debug panel shows with ?debug', async ({ page }) => {
  await page.goto('/?debug');
  await expect(page.getByTestId('debug-panel')).toBeVisible();
});

test('art gallery shows 132 gems and 5 packs', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/gallery.html');
  await expect(page.getByTestId('gallery')).toBeVisible();
  await expect(page.locator('[data-testid^="family-"] .card')).toHaveCount(132);
  await expect(page.locator('[data-testid="packs"] svg.pack')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('collection screen renders full and empty fixtures', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?fixture=full');
  await page.getByRole('navigation').getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.getByTestId('collection-score')).toBeVisible();
  await expect(page.locator('.gem-card--owned')).toHaveCount(132);
  await page.locator('.gem-card--owned').first().tap();
  await expect(page.getByTestId('gem-sheet')).toBeVisible();
  await page.goto('/?fixture=empty');
  await page.getByRole('navigation').getByRole('button', { name: 'Collection', exact: true }).tap();
  await expect(page.locator('.gem-card--unowned')).toHaveCount(132);
  expect(errors).toEqual([]);
});
