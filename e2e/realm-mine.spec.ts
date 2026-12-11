import { expect, test } from '@playwright/test';

// E6 realm Mine visuals on the lab (?debug&lab=mine&realm=...): backdrops, rule
// chips, the Seed tray and the frame budget with every rule drawing at once.

const REALMS = ['fire', 'water', 'ice', 'nature', 'sand', 'metal'] as const;
const RULE = {
  fire: 'Burn',
  water: 'Flow',
  ice: 'Freeze',
  nature: 'Growth',
  sand: 'Erosion',
  metal: 'Temper',
};

for (const realm of REALMS) {
  test(`${realm}: backdrop and rule chip`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?debug&lab=mine&depth=12&realm=${realm}`);
    const mine = page.getByTestId('realm-mine');
    await expect(mine).toHaveAttribute('data-realm', realm);
    await expect(mine).toHaveAttribute('data-layer', 'realm');
    await expect(page.getByTestId('realm-backdrop')).toHaveCSS('opacity', '1');
    await expect(page.getByTestId('realm-chips')).toContainText(RULE[realm]);
    expect(errors).toEqual([]);
  });
}

test('surface layer while attuned: faint tint; Sigils alone: chips, no backdrop', async ({
  page,
}) => {
  await page.goto('/?debug&lab=mine&depth=12&realm=water&layer=0');
  await expect(page.getByTestId('realm-mine')).toHaveAttribute('data-layer', 'surface');
  const op = Number(
    await page.getByTestId('realm-backdrop').evaluate((e) => getComputedStyle(e).opacity),
  );
  expect(op).toBeGreaterThan(0);
  expect(op).toBeLessThan(0.5);
  await page.goto('/?debug&lab=mine&depth=12&sigils=fire,sand');
  await expect(page.getByTestId('realm-mine')).toHaveAttribute('data-realm', 'surface');
  await expect(page.getByTestId('realm-backdrop')).toHaveCount(0);
  await expect(page.getByTestId('realm-chips')).toContainText('Burn');
  await expect(page.getByTestId('realm-chips')).toContainText('Erosion -0.25%/s');
});

test('Seed tray: 44 px targets, a ripe Seed collects, growing ones stay', async ({ page }) => {
  await page.goto('/?debug&lab=mine&depth=12&realm=nature&seeds=0,400&break=30');
  const seeds = page.getByTestId('realm-seed');
  await expect(seeds).toHaveCount(2);
  for (const box of [await seeds.nth(0).boundingBox(), await seeds.nth(1).boundingBox()]) {
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await expect(seeds.nth(0)).toHaveAttribute('data-ripe', 'true');
  await seeds.nth(0).tap();
  await expect(seeds).toHaveCount(1);
  await expect(seeds.nth(0)).toHaveAttribute('data-ripe', 'false');
});

test('Freeze: the boss timer frosts over while paused', async ({ page }) => {
  await page.goto('/?debug&lab=mine&depth=30&realm=ice&boss=1&break=30');
  await expect(page.getByTestId('boss-timer-ring')).toBeVisible();
  await expect(page.getByTestId('realm-mine')).toHaveAttribute('data-frozen', 'true', {
    timeout: 6000,
  });
  await expect(page.getByTestId('realm-chips')).toContainText('Frozen');
});

test('300 turrets, all six rules, through breaks hold the frame budget at 4x throttle', async ({
  page,
}) => {
  await page.goto(
    '/?debug&lab=mine&depth=12&break=2.5&turrets=300&realm=fire&sigils=water,ice,nature,sand,metal&stacks=60',
  );
  await expect(page.getByTestId('turrets')).toHaveAttribute('data-count', '300');
  await expect(page.getByTestId('realm-mine')).toHaveAttribute(
    'data-rules',
    'burn flow freeze growth erosion temper',
  );
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const perf = await page.evaluate(
    () =>
      new Promise<{ frames: number; median: number; p95: number; over50: number; breaks: number }>(
        (done) => {
          const f: number[] = [];
          const depthOf = () =>
            Number(document.querySelector('[data-testid=lode]')!.getAttribute('data-depth'));
          const depth0 = depthOf();
          let last = performance.now();
          const t0 = last;
          const tick = (t: number) => {
            f.push(t - last);
            last = t;
            if (t - t0 < 5000) return requestAnimationFrame(tick);
            const s = f.slice(1).sort((a, b) => a - b);
            const pick = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
            done({
              frames: s.length,
              median: pick(0.5),
              p95: pick(0.95),
              over50: s.filter((x) => x > 50).length,
              breaks: depthOf() - depth0,
            });
          };
          requestAnimationFrame(tick);
        },
      ),
  );
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('mine 300 turrets + six realm rules, 4x CPU throttle:', perf);
  expect(perf.breaks).toBeGreaterThanOrEqual(1);
  expect(perf.median).toBeLessThanOrEqual(20);
  expect(perf.over50).toBeLessThanOrEqual(Math.ceil(perf.frames * 0.02));
});
