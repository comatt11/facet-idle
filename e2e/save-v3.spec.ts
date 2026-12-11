import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A real schema 3 save, mid-Overcharge (see src/persistence/migrations-v4.test.ts), must load in the app.
const v3 = readFileSync(
  new URL('../src/persistence/fixtures/save-v3.json', import.meta.url),
  'utf8',
);

test('a schema 3 save loads, migrates to the turret expansion and plays', async ({ page }) => {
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
  }, v3);
  await page.goto('/');
  const s = await page.evaluate(() => {
    const st = window.__facet!.state.value;
    return {
      v: st.schemaVersion,
      refines: st.refines,
      loadout: st.emplacements.loadout,
      sockets: st.sockets.open,
      marks: Object.values(st.armory.marks),
      volley: st.run.volley.charges,
      auto: st.settings.automation.volley,
    };
  });
  const old = JSON.parse(v3) as { refines: number; emplacements: { loadout: unknown[] } };
  expect(s.v).toBe(7);
  expect(s.refines).toBe(old.refines);
  // Schema 7: each old hardpoint type became the new type in its row.
  const v7: Record<string, string> = {
    lancer: 'railgun',
    gatling: 'gatling',
    mortar: 'orbital',
    prospector: 'smelter',
    resonator: 'beacon',
    'prism-lance': 'tesla',
  };
  expect(s.loadout).toEqual(
    old.emplacements.loadout.map((t) => (typeof t === 'string' ? v7[t] : null)),
  );
  expect(s.sockets).toEqual([true, true, false]);
  expect(s.marks).toEqual([1, 1, 1, 1, 1, 1]);
  expect(s.volley).toBe(0);
  expect(s.auto).toBe(true);
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  await expect(page.getByTestId('turrets')).toBeVisible();
  expect(errors).toEqual([]);
});
