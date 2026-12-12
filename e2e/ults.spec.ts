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

/** Main-thread busy time (ms per s) over `ms`, unthrottled: steadier than frame counts. */
async function busyMsPerS(page: Page, ms: number): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const task = async () =>
    (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration')!
      .value;
  const a = await task();
  await page.waitForTimeout(ms);
  const b = await task();
  await cdp.detach();
  return ((b - a) * 1000 * 1000) / ms;
}

test(`300 turrets, a full ring and Bullet Storm hold the frame budget at 4x throttle ${PERF}`, async ({
  page,
}) => {
  test.setTimeout(60_000);
  const baseline = await measureBaseline(page, 4000);
  // The same Mine (300 turrets, full Mark V ring, live lode) without the ult bar or an ult,
  // then with Bullet Storm's 15 s burst running (after its opening moment).
  const lab = `/?debug&depth=12&break=2.5&turrets=300&ring=${SIX}&open=6&marks=5`;
  await page.goto(`${lab}&lab=mine`);
  await expect(page.getByTestId('lode-layer')).toBeVisible();
  await page.waitForTimeout(1500);
  const sceneBusy = await busyMsPerS(page, 3000);
  await throttle(page, THROTTLE);
  const scene = await measureFrames(page, 4000);
  await throttle(page, 1);

  await page.goto(`${lab}&lab=ults&chargeS=3000&charge=0.5&fire=gatling`);
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-sustain', /gatling/);
  await expect(page.getByTestId('ult-stage')).toHaveAttribute('data-moment', '', { timeout: 5000 });
  const stormBusy = await busyMsPerS(page, 3000);
  await throttle(page, THROTTLE);
  const perf = await measureFrames(page, 4000);
  await throttle(page, 1);
  console.log('main thread ms/s, unthrottled:', { scene: sceneBusy, storm: stormBusy });

  // The bar and the burst add at most a third to the scene's main-thread work (measured +5-12%;
  // unthrottled busy time on a shared runner varies about 10% run to run).
  expect(stormBusy).toBeLessThanOrEqual(sceneBusy * 1.35);
  // Where the scene itself holds 60 fps at 4x with headroom (no long tail), the storm must too.
  if (scene.median <= 17 && scene.p95 <= 25)
    expectFrameBudget('300 turrets + full ring + Bullet Storm, 4x CPU throttle', perf, baseline, {
      maxOver50: Math.max(Math.ceil(perf.frames * 0.02), scene.over50 + 2),
    });
  else console.log('scene misses 60 fps on this runner:', scene, 'storm:', perf);
});
