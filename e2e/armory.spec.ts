import { expect, test } from '@playwright/test';

// T7 Armory sheet and Mark sprites on the lab mock (?debug&lab=emplacements).

test('Mark V ring runs clean; the Armory buys a Mark and the ring replays it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(
    '/?debug&lab=emplacements&ring=mixed&open=6&marks=railgun:1,gatling:5&shards=1500&gallery=1',
  );
  await expect(page.getByTestId('armory-gallery').locator('svg')).toHaveCount(30);
  const open = page.getByTestId('armory-open');
  const box = (await open.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await open.tap();
  await expect(page.getByTestId('armory-mark-gatling')).toHaveText('Mark V');
  await expect(page.getByTestId('armory-row-gatling')).toContainText('Top Mark reached');
  await page.getByTestId('armory-buy-railgun').tap();
  await expect(page.getByTestId('armory-mark-railgun')).toHaveText('Mark II');
  await expect(page.getByTestId('armory-shards')).toHaveText('500');
  await page.getByTestId('armory-close').tap();
  await expect(page.getByTestId('hp-slot-0').locator('svg')).toHaveAttribute('data-mark', '2');
  await page.waitForTimeout(1200);
  expect(errors).toEqual([]);
});
