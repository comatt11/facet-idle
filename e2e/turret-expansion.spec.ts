import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { flushSave } from './save-helper';
import { skipBoosterReveals } from './boosters-helper';

// T10 cross-feature path on the real store: a schema 3 save migrates (sockets
// 1 and 2 open, Overcharge owned), buys a Mark in the Armory, sockets a gem,
// banks a Volley with Auto-Volley off and fires it by hand during a boss-free
// stretch, then all three survive a reload.
const v3 = readFileSync(
  new URL('../src/persistence/fixtures/save-v3.json', import.meta.url),
  'utf8',
);

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('Armory, Sockets and Volley work together on one save and persist', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v3);
  await page.goto('/');
  const collect = page.getByRole('button', { name: 'Collect', exact: true });
  await collect.tap();
  await expect(page.getByTestId('lode-layer')).toBeVisible();

  // Armory: buy Railgun Mark II on the Mine's ring.
  await page.evaluate(() => window.__facet!.actions.debug.grant('shards', 5_000));
  const armory = page.getByTestId('armory-open');
  await armory.scrollIntoViewIfNeeded();
  await armory.tap();
  await page.getByTestId('armory-buy-railgun').tap();
  await expect(page.getByTestId('armory-mark-railgun')).toHaveText('Mark II');
  await page.getByTestId('armory-close').tap();
  expect(await page.evaluate(() => window.__facet!.state.value.armory.marks.railgun)).toBe(2);

  // Sockets: the best owned Storm gem goes in socket 1 and raises lode damage.
  const before = await page.evaluate(() => window.__facet!.derived.battery.value.sockets[0]!);
  expect(before.open).toBe(true);
  const socketed = await page.evaluate(() => {
    const f = window.__facet!;
    const owned = f.content.gems.filter(
      (g) => g.family !== null && f.state.value.collection[g.id] !== undefined,
    );
    const gem = owned[owned.length - 1]!;
    f.actions.setSocket(0, gem.id);
    return gem.id;
  });
  await expect(page.getByTestId('socket-slot-0')).toHaveAttribute('data-gem', socketed);
  expect(
    await page.evaluate(() => window.__facet!.derived.battery.value.sockets[0]!.points),
  ).toBeGreaterThan(0);

  // Volley: Auto-Volley off, the meter banks a charge, a tap fires it.
  await page.evaluate(() => {
    const f = window.__facet!;
    f.actions.updateSettings({
      automation: { ...f.state.value.settings.automation, volley: false },
    });
    f.actions.debug.warp(75);
  });
  const button = page.getByTestId('volley-button');
  await expect(button).toHaveAttribute('data-charges', /[12]/);
  const fired = await page.evaluate(() => window.__facet!.state.value.stats.volleysFired);
  const box = (await button.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  // The ready ring pulses, so it never counts as stable.
  await button.tap({ force: true });
  await expect
    .poll(() => page.evaluate(() => window.__facet!.state.value.stats.volleysFired))
    .toBe(fired + 1);
  await expect(button).toHaveAttribute('data-state', 'firing');

  // All three persist.
  await flushSave(page);
  await page.reload();
  if (await collect.isVisible().catch(() => false)) await collect.tap();
  const after = await page.evaluate(() => {
    const s = window.__facet!.state.value;
    return {
      mark: s.armory.marks.railgun,
      gem: s.sockets.gems[0],
      auto: s.settings.automation.volley,
    };
  });
  expect(after).toEqual({ mark: 2, gem: socketed, auto: false });
  expect(errors).toEqual([]);
});
