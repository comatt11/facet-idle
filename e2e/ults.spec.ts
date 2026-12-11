import { expect, test, type Page } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';
import {
  PERF,
  THROTTLE,
  expectFrameBudget,
  measureBaseline,
  measureFrames,
  throttle,
} from './frame-budget';

// H3: the ult bar under the Mine, the screen moments, and their perf budget.
const SIX = 'gatling,railgun,orbital,smelter,beacon,tesla';
const LAB = `/?debug&lab=ults&ring=${SIX}&open=6&turrets=60`;

test.beforeEach(({ page }) => skipBoosterReveals(page));

const boxes = (page: Page) =>
  page
    .getByTestId('ult-button')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));

test('lab bar: one 48 px button per manned slot, ready ones fire a moment', async ({ page }) => {
  await page.goto(`${LAB}&charge=1&chargeS=600`);
  const bar = page.getByTestId('ult-bar');
  await expect(bar).toHaveAttribute('data-count', '6');
  for (const b of await boxes(page)) {
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  // The bar sits under the Mine: it never covers the tap target.
  const mine = await page.getByTestId('mine-tap').boundingBox();
  const barBox = await bar.boundingBox();
  expect(barBox!.y).toBeGreaterThanOrEqual(mine!.y + mine!.height - 1);

  const storm = page.locator('[data-testid="ult-button"][data-type="gatling"]');
  await expect(storm).toHaveAttribute('data-state', 'ready');
  await storm.tap();
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-moment', 'gatling');
  await expect(page.getByTestId('ult-callout')).toContainText('Bullet Storm');
  await expect(storm).toHaveAttribute('data-state', 'firing');
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-sustain', /gatling/);
  await expect(page.getByTestId('ult-timers')).toBeVisible();
});

test('an uncharged tap says when the ult is ready', async ({ page }) => {
  await page.goto(`${LAB}&charge=0.2&chargeS=600`);
  const pierce = page.locator('[data-testid="ult-button"][data-type="railgun"]');
  await expect(pierce).toHaveAttribute('data-state', 'charging');
  await pierce.tap();
  await expect(page.locator('.toasts')).toContainText('Piercer is charging');
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-moment', '');
});

test('seven buttons fit a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`/?debug&lab=ults&ring=${SIX},gatling&slots=7&open=7&charge=0.5`);
  await expect(page.getByTestId('ult-bar')).toHaveAttribute('data-count', '7');
  const b = await boxes(page);
  expect(b).toHaveLength(7);
  for (let i = 0; i < b.length; i++) {
    expect(b[i]!.width).toBeGreaterThanOrEqual(44);
    expect(b[i]!.x).toBeGreaterThanOrEqual(0);
    expect(b[i]!.x + b[i]!.width).toBeLessThanOrEqual(360);
    if (i > 0) expect(b[i]!.x).toBeGreaterThanOrEqual(b[i - 1]!.x + b[i - 1]!.width);
  }
});

test('the real store: a charged hardpoint fires its ult from the bar', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__facet !== undefined);
  await page.evaluate(() => {
    const f = window.__facet!;
    const s = structuredClone(f.state.value);
    const n = s.emplacements.loadout.length;
    s.emplacements.loadout[0] = 'gatling';
    if (!s.emplacements.unlocked.includes('gatling')) s.emplacements.unlocked.push('gatling');
    s.run.lode.depth = Math.max(s.run.lode.depth, 60);
    s.run.battery.ultCharge = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));
    s.run.battery.ultTypes = Array.from({ length: n }, (_, i) => (i === 0 ? 'gatling' : null));
    f.actions.replaceState(s);
  });
  const btn = page.locator('[data-testid="ult-button"][data-slot="0"]');
  await expect(btn).toHaveAttribute('data-state', 'ready');
  await btn.scrollIntoViewIfNeeded();
  await btn.tap();
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-moment', 'gatling');
  const active = await page.evaluate(() =>
    window.__facet!.derived.emplacements.value.activeUlts.map((u) => u.type),
  );
  expect(active).toContain('gatling');
  await expect(btn).toHaveAttribute('data-state', 'firing');
  expect(errors).toEqual([]);
});

test(`300 turrets, a full ring and Bullet Storm hold the frame budget at 4x throttle ${PERF}`, async ({
  page,
}) => {
  const baseline = await measureBaseline(page, 4000);
  await page.goto(
    `/?debug&lab=ults&ring=${SIX}&open=6&turrets=300&marks=5&chargeS=3000&fire=gatling`,
  );
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-sustain', /gatling/);
  // The 15 s burst itself, once its opening moment is over.
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-moment', '', { timeout: 5000 });
  await throttle(page, THROTTLE);
  const perf = await measureFrames(page, 4000);
  await throttle(page, 1);
  expectFrameBudget('300 turrets + full ring + Bullet Storm, 4x CPU throttle', perf, baseline);
});
