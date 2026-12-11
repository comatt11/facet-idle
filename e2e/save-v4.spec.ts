import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// A real schema 4 save at 20/20 sets (see src/persistence/migrations-v5.test.ts) must load in the app.
const v4 = readFileSync(
  new URL('../src/persistence/fixtures/save-v4.json', import.meta.url),
  'utf8',
);

test('a schema 4 save loads, migrates to Elemental Realms and plays', async ({ page }) => {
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
  }, v4);
  await page.goto('/');
  const s = await page.evaluate(() => {
    const st = window.__facet!.state.value;
    return {
      v: st.schemaVersion,
      refines: st.refines,
      gems: Object.keys(st.collection).length,
      realm: st.realm.current,
      essence: st.realm.essence,
      rules: st.run.rules,
    };
  });
  const old = JSON.parse(v4) as { refines: number; collection: object };
  expect(s.v).toBe(6);
  expect(s.refines).toBe(old.refines);
  expect(s.gems).toBe(Object.keys(old.collection).length);
  expect(s.realm).toBe(null);
  expect(s.essence).toBe(0);
  expect(s.rules).toEqual({ burnStacks: 0, burnDps: 0, carry: 0 });
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  await expect(page.getByTestId('turrets')).toBeVisible();
  expect(errors).toEqual([]);
});
