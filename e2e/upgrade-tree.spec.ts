import { expect, test } from '@playwright/test';

// Upgrade tree expansion (2026-12-16): four Shard trees, rows grouped by branch,
// tier-2 nodes behind their capstone, endless nodes that never show MAX.

test('Breaker tree: branches, tier-2 unlock, endless node keeps selling', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?debug');
  await expect(page.getByTestId('lode')).toBeVisible();
  await page.evaluate(() => window.__facet!.actions.debug.grant('shards', 1e12));

  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('button', { name: 'Upgrades', exact: true }).tap();
  await page.getByTestId('tree-breaker').tap();
  const view = page.getByTestId('tree-view-breaker');
  await expect(view).toBeVisible();
  for (const id of ['root', 'heavy-rounds', 'finisher', 'core-tap'])
    await expect(page.getByTestId(`branch-${id}`)).toBeVisible();

  // Pressure (endless) is locked behind Heavy Rounds, which is behind Boss Clock.
  const pressure = page.getByTestId('upgrade-pressure');
  await expect(pressure.getByRole('button')).toBeDisabled();
  await page.getByTestId('upgrade-boss-clock').getByRole('button').tap();
  await page.getByTestId('upgrade-heavy-rounds').getByRole('button').tap();
  await expect(pressure.getByRole('button')).toBeEnabled();
  for (let i = 0; i < 6; i++) await pressure.getByRole('button').tap();
  await expect(pressure.locator('.row__level')).toHaveText('Lv 6');
  await expect(pressure.getByRole('button')).not.toHaveText('MAX');

  // Rows stay tappable and inside the viewport.
  const btn = (await pressure.getByRole('button').boundingBox())!;
  expect(btn.height).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
