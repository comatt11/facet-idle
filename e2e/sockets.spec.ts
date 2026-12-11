import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { flushSave } from './save-helper';
import { FOCUS_SOCKET_UNLOCKS } from '../src/content/types';
import { skipBoosterReveals } from './boosters-helper';

const unlock3 = FOCUS_SOCKET_UNLOCKS[2]!;
const socket3Depth = unlock3.kind === 'depthRecord' ? unlock3.depth : Infinity;

// T6 Gem Socket strip on the lab mock (?debug&lab=sockets): set a gem, swap
// it, the first-family Family pack, a socket opening, 44 px targets.

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('lab sockets: set a gem, swap it, open the next socket', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?debug&lab=sockets&preset=mid&sockets=ember&open=2');
  const strip = page.locator('.socket-strip');
  await strip.scrollIntoViewIfNeeded();
  for (let i = 0; i < 3; i++) {
    const b = (await page.getByTestId(`socket-slot-${i}`).boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByTestId('socket-slot-1')).toHaveAttribute('data-state', 'empty');
  await expect(page.getByTestId('socket-slot-2')).toHaveAttribute('data-state', 'locked');

  // Set: the picker lists no Ember gem (Ember is in socket 1).
  await page.getByTestId('socket-slot-1').tap();
  await expect(page.getByTestId('socket-picker')).toBeVisible();
  await expect(page.getByTestId('socket-fam-ember')).toHaveCount(0);
  const tide = page.getByTestId('socket-fam-tide').locator('.socket-row');
  const first = (await tide.nth(0).getAttribute('data-testid'))!.replace('socket-gem-', '');
  const second = (await tide.nth(1).getAttribute('data-testid'))!.replace('socket-gem-', '');
  const row = (await tide.nth(0).boundingBox())!;
  expect(row.height).toBeGreaterThanOrEqual(44);
  await tide.nth(0).tap();
  await expect(page.getByTestId('socket-picker')).toBeHidden();
  await expect(page.getByTestId('socket-slot-1')).toHaveAttribute('data-gem', first);
  await expect(page.getByTestId('socket-slot-1')).toHaveAttribute('data-state', 'filled');
  await expect(page.getByTestId('socket-slot-1')).toContainText('Undertow');
  await expect(page.getByTestId('socket-note')).toContainText('Family pack');

  // Swap: the socketed gem is marked, another Tide gem replaces it.
  await page.waitForTimeout(700);
  await page.getByTestId('socket-slot-1').tap();
  await expect(page.getByTestId(`socket-gem-${first}`)).toBeDisabled();
  await page.getByTestId(`socket-gem-${second}`).tap();
  await expect(page.getByTestId('socket-slot-1')).toHaveAttribute('data-gem', second);

  // Opening the third socket makes it choosable.
  await page.getByTestId('socket-lab-open').tap();
  await expect(page.getByTestId('socket-slot-2')).toHaveAttribute('data-state', 'empty');
  await page.getByTestId('socket-slot-2').tap();
  await expect(page.getByTestId('socket-fam-tide')).toHaveCount(0);
  await page.getByTestId('socket-close').tap();
  await expect(page.getByTestId('socket-picker')).toBeHidden();

  await page.waitForTimeout(1200);
  expect(errors).toEqual([]);
});

test('lab sockets: empty a socket', async ({ page }) => {
  await page.goto('/?debug&lab=sockets&preset=maxed');
  await page.getByTestId('socket-slot-0').tap();
  await page.getByTestId('socket-clear').tap();
  await expect(page.getByTestId('socket-slot-0')).toHaveAttribute('data-state', 'empty');
  await expect(page.locator('.socket-strip')).toHaveAttribute('data-gems', /^-,/);
});

// The real store path (T1 setSocket): a schema 3 save migrates with sockets 1
// and 2 open (best depth 88, 4 Refines). Set, swap, the first-family Family
// pack lands in the queue, and the gem survives a reload.
const v3 = readFileSync(
  new URL('../src/persistence/fixtures/save-v3.json', import.meta.url),
  'utf8',
);

test('store sockets: set and swap through setSocket, saved across a reload', async ({ page }) => {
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
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  const slot = page.getByTestId('socket-slot-0');
  await slot.scrollIntoViewIfNeeded();
  await expect(slot).toHaveAttribute('data-state', 'empty');
  // Socket 3 opens at a depth record. The save's complete sets are booster cards
  // (x2 turrets each), so time away can push the record past it.
  const record = await page.evaluate(() => window.__facet!.state.value.records.bestDepth);
  await expect(page.getByTestId('socket-slot-2')).toHaveAttribute(
    'data-state',
    record >= socket3Depth ? 'empty' : 'locked',
  );
  // Socket packs only: lodes keep breaking (and dropping packs) while the test runs.
  const queued = () =>
    page.evaluate(
      () => window.__facet!.state.value.packQueue.filter((q) => q.source === 'socket').length,
    );
  const before = await queued();

  await slot.tap();
  const rows = page
    .getByTestId('socket-list')
    .locator('.socket-fam')
    .first()
    .locator('.socket-row');
  const first = (await rows.nth(0).getAttribute('data-testid'))!.replace('socket-gem-', '');
  const second = (await rows.nth(1).getAttribute('data-testid'))!.replace('socket-gem-', '');
  await rows.nth(0).tap();
  await expect(slot).toHaveAttribute('data-gem', first);
  await expect(page.getByTestId('socket-note')).toContainText('Family pack');
  expect(await queued()).toBe(before + 1);
  expect(
    await page.evaluate(() => window.__facet!.derived.battery.value.sockets[0]!.points),
  ).toBeGreaterThan(0);

  // Swap within the family: no second pack.
  await page.waitForTimeout(700);
  await slot.tap();
  await expect(page.getByTestId(`socket-gem-${first}`)).toBeDisabled();
  await page.getByTestId(`socket-gem-${second}`).tap();
  await expect(slot).toHaveAttribute('data-gem', second);
  expect(await queued()).toBe(before + 1);

  // The gem is saved.
  await flushSave(page);
  await page.reload();
  const collect = page.getByRole('button', { name: 'Collect', exact: true });
  if (await collect.isVisible().catch(() => false)) await collect.tap();
  await expect(page.getByTestId('socket-slot-0')).toHaveAttribute('data-gem', second);
  expect(errors).toEqual([]);
});
