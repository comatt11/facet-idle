import { expect, test } from '@playwright/test';

const LAB =
  '/?debug&lab=turrets&turrets=60&rank=6&rate=10&twin=1&crit=0.3&sockets=ember,storm,lumen';

test('lab shows the Volley charging and firing', async ({ page }) => {
  await page.goto(`${LAB}&volley=charge&fill=0.6`);
  await expect(page.getByTestId('volley-button')).toHaveAttribute('data-state', 'auto');
  await expect(page.getByTestId('volley-core')).toHaveClass(/volley-core--charging/);
  await page.goto(`${LAB}&volley=fire`);
  await expect(page.getByTestId('volley-button')).toHaveAttribute('data-state', 'firing');
  await expect(page.getByTestId('volley-button')).toContainText('10x');
  await expect(page.getByTestId('volley-core')).toHaveClass(/volley-core--firing/);
});

test('300 turrets firing a Volley hold the frame budget at 4x throttle', async ({ page }) => {
  await page.goto('/?debug&lab=turrets&turrets=300&rate=10&volley=fire');
  await expect(page.getByTestId('turrets')).toHaveAttribute('data-count', '300');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const perf = await page.evaluate(
    () =>
      new Promise<{ frames: number; median: number; over50: number }>((done) => {
        const f: number[] = [];
        let last = performance.now();
        const t0 = last;
        const tick = (t: number) => {
          f.push(t - last);
          last = t;
          if (t - t0 < 4000) return requestAnimationFrame(tick);
          const s = f.slice(1).sort((a, b) => a - b);
          done({
            frames: s.length,
            median: s[Math.floor(s.length / 2)] ?? 0,
            over50: s.filter((x) => x > 50).length,
          });
        };
        requestAnimationFrame(tick);
      }),
  );
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('300 turrets + Volley salvo, 4x CPU throttle:', perf);
  expect(perf.median).toBeLessThanOrEqual(20);
  expect(perf.over50).toBeLessThanOrEqual(Math.ceil(perf.frames * 0.02));
});
