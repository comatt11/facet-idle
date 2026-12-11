import { expect, test } from '@playwright/test';
import {
  PERF,
  THROTTLE,
  expectFrameBudget,
  measureBaseline,
  measureFrames,
  throttle,
} from './frame-budget';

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

test(`300 turrets firing a Volley hold the frame budget at 4x throttle ${PERF}`, async ({
  page,
}) => {
  const baseline = await measureBaseline(page, 4000);
  await page.goto('/?debug&lab=turrets&turrets=300&rate=10&volley=fire');
  await expect(page.getByTestId('turrets')).toHaveAttribute('data-count', '300');
  await throttle(page, THROTTLE);
  const perf = await measureFrames(page, 4000);
  await throttle(page, 1);
  expectFrameBudget('300 turrets + Volley salvo, 4x CPU throttle', perf, baseline);
});
