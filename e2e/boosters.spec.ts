import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A schema 1 save with complete sets: its booster cards are granted on load and revealed once.
const v1 = readFileSync(
  new URL('../src/persistence/fixtures/save-v1.json', import.meta.url),
  'utf8',
);

test('an old save with complete sets gets its booster cards, revealed once', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v1);
  await page.goto('/');
  // Welcome-back first; the reveal waits for it.
  await expect(page.getByTestId('booster-reveal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();

  const reveal = page.getByTestId('booster-reveal');
  await expect(reveal).toBeVisible();
  await expect(reveal).toHaveAttribute('data-phase', 'burst');
  const all = page.getByTestId('booster-collect-all');
  if (await all.count()) await all.tap();
  else await page.getByTestId('booster-collect').tap();
  await expect(reveal).toHaveCount(0);

  // Owned cards show on the Mine's Power panel.
  await page.getByRole('navigation').getByRole('button', { name: 'Mine', exact: true }).tap();
  const cards = await page.getByTestId('booster-mini').count();
  expect(cards).toBeGreaterThan(0);
  await expect(page.getByTestId('power-boosters')).toContainText('x');

  // Seen cards do not reveal again.
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('booster-reveal')).toHaveCount(0);
  expect(errors).toEqual([]);
});
