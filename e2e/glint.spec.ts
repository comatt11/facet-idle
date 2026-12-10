import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const TABS = ['Mine', 'Packs', 'Collection', 'Upgrades', 'Goals'] as const;

test('a Glint is catchable on all five tabs and pays its prize', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation');
  for (const [i, tab] of TABS.entries()) {
    await nav.getByRole('button', { name: tab, exact: true }).tap();
    // 150-300 s of foreground time spawns the next Glint.
    await page.evaluate(() => window.__facet!.actions.tick(300));
    const glint = page.getByTestId('glint');
    await expect(glint).toBeVisible();
    // It keeps moving, so tap without waiting for it to settle.
    await glint.tap({ force: true });
    await expect
      .poll(() => page.evaluate(() => window.__facet!.state.value.stats.glintsCaught), {
        message: tab,
      })
      .toBe(i + 1);
    await expect(glint).toHaveCount(0);
    expect(await page.evaluate(() => window.__facet!.state.value.stats.glintsCaught)).toBe(i + 1);
  }
});

test('an uncaught Glint fades after 8 s', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__facet!.actions.tick(300));
  await expect(page.getByTestId('glint')).toBeVisible();
  await page.evaluate(() => window.__facet!.actions.tick(9));
  await expect(page.getByTestId('glint')).toHaveCount(0);
  expect(await page.evaluate(() => window.__facet!.state.value.glint.streak)).toBe(0);
});

test('Frenzy shows its timer and turns the Dust counter gold', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const s = window.__facet!;
    // Re-roll until the Glint carries Frenzy (seeded RNG, so a few spawns at most).
    for (let i = 0; i < 50; i++) {
      s.actions.tick(300);
      if (s.state.value.glint.active?.prize === 'frenzy') break;
      s.actions.tick(9);
    }
  });
  await page.getByTestId('glint').tap({ force: true });
  await expect(page.getByTestId('frenzy-pill')).toContainText('Frenzy x3');
  await expect(page.locator('html')).toHaveAttribute('data-frenzy', '1');
});

test('Next-up strip names a goal and jumps to its screen', async ({ page }) => {
  await page.goto('/');
  // Commissions (X7) outrank tier and Seam goals; mark today's as claimed so this
  // test exercises the tier -> Seam handoff. Ranking itself is covered in goals tests.
  await page.evaluate(() => {
    const s = window.__facet!;
    const st = s.state.value;
    s.actions.replaceState({
      ...st,
      commissions: {
        ...st.commissions,
        slots: st.commissions.slots.map((slot) => ({ ...slot, claimed: true })),
      },
    });
  });
  const goal = page.getByTestId('nextup-goal');
  await expect(goal).toHaveAttribute('data-kind', 'tierUnlock');
  await expect(goal).toContainText('unlock Polished');
  await goal.tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Packs');
  // Enough Dust for the Seam push: the Seam goal becomes reachable and leads.
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 1e6));
  await expect(goal).toHaveAttribute('data-kind', 'seam');
  await expect(goal).toHaveClass(/nextup__goal--pulse/);
  await goal.tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mine');
});
