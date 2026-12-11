import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';
import {
  PERF,
  THROTTLE,
  expectFrameBudget,
  measureBaseline,
  startFrames,
  stopFrames,
  throttle,
} from './frame-budget';

// Real app, real engine, WP7 gem art: Royal pack with a forced Mythic on the
// Pixel 7 profile, CPU throttled 4x via CDP to approximate a mid-range phone.

test(`royal + mythic reveal in the real app holds the frame budget ${PERF}`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await skipBoosterReveals(page);
  // Design: a Royal pack with a Mythic reveals in up to ~8 s.
  const baseline = await measureBaseline(page, 8000);
  await page.goto('/?debug');
  await page.evaluate(() => {
    const store = window.__facet!;
    const s = store.state.value;
    store.actions.replaceState({
      ...s,
      run: { ...s.run, unlockedTiers: ['rough', 'polished', 'brilliant', 'royal'] },
    });
    store.actions.debug.grant('dust', 1e9);
    store.actions.buyPack('royal', 1);
    store.actions.debug.forceRarity('mythic');
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  const opening = page.getByTestId('opening');
  await expect(opening).toHaveAttribute('data-phase', 'idle');

  await throttle(page, THROTTLE);
  await startFrames(page);
  await page.getByTestId('pack').tap();
  await expect(opening).toHaveAttribute('data-active-rarity', 'mythic', { timeout: 15_000 });
  await expect(opening).toHaveAttribute('data-phase', 'summary', { timeout: 20_000 });
  const perf = await stopFrames(page);
  await throttle(page, 1);
  expectFrameBudget('real-app royal+mythic, 4x CPU throttle', perf, baseline);
  expect(errors).toEqual([]);
});
