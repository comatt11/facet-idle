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
