import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A real schema 1 save (see src/persistence/migrations.test.ts) must load in the app.
const v1 = readFileSync(
  new URL('../src/persistence/fixtures/save-v1.json', import.meta.url),
  'utf8',
);

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('a schema 1 save loads, migrates and plays', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v1);
  await page.goto('/');
  const s = await page.evaluate(() => {
    const st = window.__facet!.state.value;
    return {
      v: st.schemaVersion,
      queue: st.packQueue,
      refines: st.refines,
      depth: st.run.lode.depth,
    };
  });
  const old = JSON.parse(v1) as { packQueue: string[]; refines: number };
  expect(s.v).toBe(5);
  expect(s.refines).toBe(old.refines);
  // A fresh run from depth 1; the turrets break the first lodes within frames, so allow a few.
  expect(s.depth).toBeLessThanOrEqual(5);
  expect(s.queue.map((q) => q.tier)).toEqual(old.packQueue);
  // Time away since the save: the welcome-back modal comes first.
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  // Years away: the Return Haul adds a full cart (4 packs without Long Shift).
  const hauled = await page.evaluate(
    () => window.__facet!.state.value.packQueue.filter((q) => q.source === 'haul').length,
  );
  expect(hauled).toBe(4);
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  // Offline damage also breaks lodes (Geodes drop packs), so the queue can grow past the haul.
  const after = await page.evaluate(() => window.__facet!.state.value.packQueue.length);
  expect(after).toBeGreaterThanOrEqual(old.packQueue.length + hauled);
  await expect(page.getByTestId('queue-count')).toHaveText(String(after));
  expect(errors).toEqual([]);
});
