import { expect, test } from '@playwright/test';

// Juice pass: collect flights, held-back counters, Mine tap feedback.

test('opened Shards and new gems count up on the overlay as their flights land', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.evaluate(() => {
    const s = window.__facet!;
    s.actions.debug.grant('dust', 1e9);
    s.actions.buyPack('rough', 12);
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  const owned = page.locator('.opening-overlay__stat [data-fx-target="collection"]');
  await expect(owned).toHaveText('0');
  await page.getByTestId('pack').tap();
  // Right after the tap the engine has already credited the gems; the counter waits.
  await expect(owned).toHaveText('0');
  await expect(page.getByTestId('fx-layer')).toHaveCount(1);
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'summary', {
    timeout: 10_000,
  });
  const real = await page.evaluate(
    () => Object.keys(window.__facet!.state.value.collection).length,
  );
  expect(real).toBeGreaterThan(0);
  await expect(owned).toHaveText(String(real), { timeout: 3000 });
  expect(errors).toEqual([]);
});

test('mine taps squash the gem, float numbers and send Dust to the HUD', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const mine = page.getByTestId('mine-tap');
  for (let i = 0; i < 5; i++) await mine.tap();
  await expect(page.locator('.burst').first()).toBeVisible();
  const anims = await page.locator('.mine__gem').evaluate((el) => el.getAnimations().length);
  expect(anims).toBeGreaterThan(0);
  const dust = page.getByTestId('hud-dust').locator('[data-fx-target="dust"]');
  await expect
    .poll(async () => Number((await dust.textContent()) ?? 0), { timeout: 3000 })
    .toBeGreaterThanOrEqual(5);
  expect(errors).toEqual([]);
});

test('Mine shows one swinging miner per miner bought, capped with a ×N badge (pixel sprites)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await expect(page.getByTestId('buy-mine')).toHaveText('Buy miner');
  const miners = page.getByTestId('miners').locator('.miner');
  await expect(miners).toHaveCount(1);
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1e12));
  await page.getByTestId('buy-mine').tap();
  await page.getByTestId('buy-mine').tap();
  await expect(miners).toHaveCount(3);
  await expect(page.getByTestId('mine-count')).toHaveText('3');
  const swinging = await miners
    .first()
    .locator('.miner__frame--strike')
    .evaluate((el) => el.getAnimations().length);
  expect(swinging).toBeGreaterThan(0);
  await page.evaluate(() => {
    for (let i = 0; i < 12; i++) window.__facet!.actions.buyMine();
  });
  await expect(miners).toHaveCount(12);
  await expect(page.getByTestId('miners-badge')).toHaveText('×15');
  expect(errors).toEqual([]);
});
