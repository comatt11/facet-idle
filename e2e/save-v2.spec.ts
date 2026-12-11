import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A real schema 2 save (see src/persistence/migrations.test.ts) must load in the app.
const v2 = readFileSync(
  new URL('../src/persistence/fixtures/save-v2.json', import.meta.url),
  'utf8',
);

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('a schema 2 save loads, migrates to Phase 2 and plays', async ({ page }) => {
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
  }, v2);
  await page.goto('/');
  const s = await page.evaluate(() => {
    const st = window.__facet!.state.value;
    return {
      v: st.schemaVersion,
      refines: st.refines,
      depth: st.records.bestDepth,
      loadout: st.emplacements.loadout,
      colossus: st.colossus.family,
      automation: st.settings.automation,
    };
  });
  const old = JSON.parse(v2) as { refines: number; records: { bestDepth: number } };
  expect(s.v).toBe(5);
  expect(s.refines).toBe(old.refines);
  expect(s.depth).toBe(old.records.bestDepth);
  expect(s.loadout).toEqual([null, null, null, null, null, null]);
  expect(s.colossus).toBeNull();
  expect(s.automation).toEqual({
    foreman: true,
    quartermaster: true,
    autoChallenge: true,
    volley: true,
    autoRefine: true,
    autoRefineAt: 5,
  });
  // Time away since the save: the welcome-back modal comes first.
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  const queued = await page.evaluate(() => window.__facet!.state.value.packQueue.length);
  await expect(page.getByTestId('queue-count')).toHaveText(String(queued));
  expect(errors).toEqual([]);
});
