import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

// Juice pass: collect flights, held-back counters, Mine tap feedback.

// Packs bought or warped here can complete a set at random; its booster card
// reveal would cover the screen. This spec is about other systems.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('opened Shards and new gems count up on the overlay as their flights land', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.evaluate(() => {
    const s = window.__facet!;
    s.actions.debug.grant('dust', 1e9);
    // Three packs: what the pack supply holds at the start of a run.
    s.actions.buyPack('rough', 3);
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

test('Mine draws every turret owned, no cap or badge', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await expect(page.getByTestId('buy-mine')).toHaveText(/^Buy turret\s*95 Dust/);
  const turrets = page.getByTestId('turrets');
  await expect(turrets).toHaveAttribute('data-drawn', '1');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1e300));
  await page.getByTestId('buy-mine').tap();
  await page.getByTestId('buy-mine').tap();
  await expect(turrets).toHaveAttribute('data-drawn', '3');
  await page.evaluate(() => {
    for (let i = 0; i < 250; i++) window.__facet!.actions.buyMine();
  });
  const count = await turrets.getAttribute('data-count');
  expect(Number(count)).toBeGreaterThanOrEqual(253);
  await expect(turrets).toHaveAttribute('data-drawn', count!);
  expect(Number(await turrets.getAttribute('data-pixel'))).toBeLessThan(2);
  await expect(page.locator('[data-testid="turrets-badge"]')).toHaveCount(0);
  // The battery is painted (non-empty base canvas).
  const painted = await page.getByTestId('turrets-base').evaluate((c) => {
    const cv = c as HTMLCanvasElement;
    const d = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k]! > 0) n++;
    return n;
  });
  expect(painted).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('idle Dust lands on the HUD as turret bolts hit, with a +N pop at the gem', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.evaluate(() => {
    const s = window.__facet!;
    s.actions.debug.grant('dust', 1e6);
    for (let i = 0; i < 5; i++) s.actions.buyMine();
  });
  await expect(page.locator('.turret-payout').first()).toBeVisible({ timeout: 4000 });
  const dust = page.getByTestId('hud-dust').locator('[data-fx-target="dust"]');
  // The counter never runs ahead of the engine, and catches up within the hold limit.
  const shown = async () => Number(((await dust.textContent()) ?? '0').replace(/[^0-9.]/g, ''));
  const real = await page.evaluate(() => window.__facet!.state.value.currencies.dust);
  expect(await shown()).toBeLessThanOrEqual(Math.ceil(real));
  expect(errors).toEqual([]);
});

test('turret hits never show +0, even when hits outpace income', async ({ page }) => {
  await page.goto('/?debug');
  // Low income (a few Dust/s) spread over several staggered turrets: many hits under 1 Dust.
  await page.evaluate(() => {
    const s = window.__facet!;
    s.actions.debug.grant('dust', 500);
    for (let i = 0; i < 3; i++) s.actions.buyMine();
  });

  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __payouts: string[] }).__payouts = seen;
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement && n.classList.contains('turret-payout'))
            seen.push(n.textContent ?? '');
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.waitForTimeout(5000);
  const payouts = await page.evaluate(
    () => (window as unknown as { __payouts: string[] }).__payouts,
  );
  expect(payouts.length).toBeGreaterThan(0);
  expect(payouts.filter((t) => !/^\+[1-9]/.test(t))).toEqual([]);
});

test('tap Dust/s is shown apart from turret Dust/s and decays when tapping stops', async ({
  page,
}) => {
  await page.goto('/');
  const tapRate = page.getByTestId('mine-tap-income');
  await expect(tapRate).toHaveText('0');
  const mine = page.getByTestId('mine-tap');
  for (let i = 0; i < 8; i++) await mine.tap();
  await expect
    .poll(async () => Number(await tapRate.textContent()), { timeout: 2000 })
    .toBeGreaterThan(0);
  await expect(page.getByTestId('mine-income')).not.toHaveText('');
  await expect(tapRate).toHaveText('0', { timeout: 5000 });
});
