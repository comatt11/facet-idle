import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A schema 8 save with complete sets (6 fragments) and a Colossus defeat (1): one booster on load.
const v8 = readFileSync(
  new URL('../src/persistence/fixtures/save-v8.json', import.meta.url),
  'utf8',
);

test('an old save with complete sets forms boosters in the forge', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v8);
  await page.goto('/');
  // Welcome-back first; the forge waits for it.
  await expect(page.getByTestId('booster-forge')).toHaveCount(0);
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();

  const forge = page.getByTestId('booster-forge');
  await expect(forge).toBeVisible();
  await expect(forge).toHaveAttribute('data-phase', 'pick');
  const cards = page.getByTestId('booster-card');
  await expect(cards).toHaveCount(3);
  // Three cards fit across the screen.
  for (const box of await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox())))
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  const effect = await cards.nth(1).getAttribute('data-effect');
  await cards.nth(1).tap();
  await page.getByTestId('booster-keep').tap();

  // Put the rest off; the kept booster shows on the Mine's Power panel.
  const later = page.getByTestId('booster-later');
  await page.waitForTimeout(900);
  if (await forge.count()) await later.tap();
  await expect(forge).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: 'Mine', exact: true }).tap();
  await expect(page.locator(`[data-testid="booster-mini"][data-effect="${effect}"]`)).toHaveCount(
    1,
  );
  await expect(page.getByTestId('fragment-meter')).toBeVisible();
  expect(errors).toEqual([]);
});
