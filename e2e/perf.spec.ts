import { expect, test } from '@playwright/test';

// Real app, real engine, WP7 gem art: Royal pack with a forced Mythic on the
// Pixel 7 profile, CPU throttled 4x via CDP to approximate a mid-range phone.

test('royal + mythic reveal in the real app holds the frame budget', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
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

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.getByTestId('pack').tap();
  await expect(opening).toHaveAttribute('data-active-rarity', 'mythic', { timeout: 15_000 });
  await expect(opening).toHaveAttribute('data-phase', 'summary', { timeout: 20_000 });
  const perf = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__stop = true;
    const f = w.__frames.slice(1).sort((a, b) => a - b);
    const pick = (q: number) => f[Math.min(f.length - 1, Math.floor(f.length * q))] ?? 0;
    return {
      frames: f.length,
      median: pick(0.5),
      p95: pick(0.95),
      over50: f.filter((x) => x > 50).length,
    };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('real-app royal+mythic, 4x CPU throttle:', perf);
  expect(perf.median).toBeLessThanOrEqual(20);
  // Under 4x throttle with other specs running in parallel a few long frames slip through.
  expect(perf.over50).toBeLessThanOrEqual(Math.ceil(perf.frames * 0.02));
  expect(errors).toEqual([]);
});
