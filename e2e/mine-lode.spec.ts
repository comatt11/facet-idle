import { expect, test } from '@playwright/test';
import {
  PERF,
  THROTTLE,
  expectFrameBudget,
  measureBaseline,
  measureFrames,
  throttle,
} from './frame-budget';

// X2 Mine: the breakable lode, on the lab mock (?debug&lab=mine) until the
// lodes engine (X1) lands.

test('a lode cracks, breaks and the next depth drops in', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug&lab=mine&depth=7&break=1.5');
  const lode = page.getByTestId('lode');
  await expect(page.getByTestId('lode-hp')).toBeVisible();
  await expect(page.getByTestId('lode-preview')).toContainText('Boss');
  // Depths 1 to 10 are the Ember layer.
  await expect(page.getByTestId('lode-layer')).toContainText('Ember layer');
  await expect(lode).toHaveAttribute('data-crack', /[1-3]/, { timeout: 3000 });
  await expect(page.getByTestId('lode-depth')).toContainText('8', { timeout: 4000 });
  await expect(lode).toHaveAttribute('data-depth', '8');
  expect(errors).toEqual([]);
});

test('boss: timer ring, weak point tap hits hard', async ({ page }) => {
  await page.goto('/?debug&lab=mine&depth=30&boss=1&break=30');
  await expect(page.getByTestId('boss-timer-ring')).toBeVisible();
  await expect(page.getByTestId('boss-timer')).toHaveText(/0:[23]\d/);
  const weak = page.getByTestId('boss-weak-point');
  await expect(weak).toBeVisible({ timeout: 6000 });
  const hp = page.getByTestId('lode-hp');
  const before = Number(await hp.getAttribute('data-frac'));
  const box = (await weak.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect
    .poll(async () => before - Number(await hp.getAttribute('data-frac')))
    .toBeGreaterThan(0.04);
});

test('boss waiting: Challenge starts the fight', async ({ page }) => {
  await page.goto('/?debug&lab=mine&depth=30&boss=wait&break=60');
  await expect(page.getByTestId('boss-panel')).toBeVisible();
  // Depth 30 closes the Verdant layer: its boss drops Verdant gems.
  await expect(page.getByTestId('boss-panel')).toContainText('pack of Verdant gems');
  await expect(page.getByTestId('lode-layer')).toHaveAttribute('data-family', 'verdant');
  await page.getByTestId('boss-challenge').tap();
  await expect(page.getByTestId('boss-timer')).toBeVisible();
  await expect(page.getByTestId('boss-panel')).toBeHidden();
});

test('reduced motion: breaks still advance depth, no shatter canvas work', async ({ browser }) => {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  await page.goto('/?debug&lab=mine&depth=4&break=1');
  await expect(page.locator('.lode--still')).toBeVisible();
  await expect(page.getByTestId('lode-depth')).toContainText('5', { timeout: 4000 });
  await ctx.close();
});

test('fresh game before the lodes engine: Mine looks as before', async ({ page }) => {
  // A fresh game owns one turret; its first hit chips the lode and brings the HUD
  // in. Freeze Date.now (timers still run, every tick is 0 s) so the check sees
  // the untouched lode however slow the runner is.
  await page.clock.setFixedTime(Date.now());
  await page.goto('/');
  await expect(page.getByTestId('mine-tap')).toBeVisible();
  await expect(page.getByTestId('lode-hud')).toHaveCount(0);
});

test(`300 turrets through breaks hold the frame budget at 4x throttle ${PERF}`, async ({
  page,
}) => {
  const baseline = await measureBaseline(page, 5000);
  await page.goto('/?debug&lab=mine&depth=12&break=2.5&turrets=300');
  await expect(page.getByTestId('turrets')).toHaveAttribute('data-count', '300');
  const depthOf = async () => Number(await page.getByTestId('lode').getAttribute('data-depth'));
  const depth0 = await depthOf();
  await throttle(page, THROTTLE);
  const perf = await measureFrames(page, 5000);
  await throttle(page, 1);
  expect(await depthOf(), 'lodes broke while measuring').toBeGreaterThan(depth0);
  expectFrameBudget('mine 300 turrets + breaks, 4x CPU throttle', perf, baseline);
});
