import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('app boots in portrait with HUD and nav', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('hud')).toBeVisible();
  await page.getByRole('button', { name: 'Collection' }).tap();
  await expect(page.getByTestId('screen-collection')).toBeVisible();
  expect(errors).toEqual([]);
});

test('debug panel shows with ?debug', async ({ page }) => {
  await page.goto('/?debug');
  await expect(page.getByTestId('debug-panel')).toBeVisible();
});

test('collection screen renders full and empty fixtures', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?fixture=full');
  await page.getByRole('button', { name: 'Collection' }).tap();
  await expect(page.getByTestId('collection-score')).toBeVisible();
  await expect(page.locator('.gem-card--owned')).toHaveCount(132);
  await page.locator('.gem-card--owned').first().tap();
  await expect(page.getByTestId('gem-sheet')).toBeVisible();
  await page.goto('/?fixture=empty');
  await page.getByRole('button', { name: 'Collection' }).tap();
  await expect(page.locator('.gem-card--unowned')).toHaveCount(132);
  expect(errors).toEqual([]);
});
