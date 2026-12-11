import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const v1 = readFileSync(
  new URL('../src/persistence/fixtures/save-v1.json', import.meta.url),
  'utf8',
);

// X5: a v1 save's duplicates past 5 stars show as Radiant charge in the Workshop.
// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('Workshop shows Radiant charge from a v1 save and opens the craft sheet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v1);
  await page.goto('/');
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  await page.locator('nav').getByText('Collection').tap();
  await page.getByTestId('collection-seg-workshop').tap();
  const radiant = page.getByTestId('workshop-radiant');
  await expect(radiant).toBeVisible();
  await expect(radiant.locator('.workshop__row').first()).toContainText('duplicates');
  // The save has no Crafting Bench: the sheet shows the lock and the pin.
  await expect(page.getByTestId('workshop-craft-locked')).toBeVisible();
  const tile = page.locator('[data-testid^="craft-tile-"]').first();
  await tile.scrollIntoViewIfNeeded();
  await tile.tap();
  await expect(page.getByTestId('craft-locked')).toBeVisible();
  await page.getByTestId('wishlist-btn').tap();
  await expect(page.getByTestId('wishlist-btn')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
