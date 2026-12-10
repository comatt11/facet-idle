import { expect, test, type Page } from '@playwright/test';

// X4: sealed queue, pick-your-order, seal crack, reroll and Jeweler's Choice in the real app.

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

async function seed(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    const st = window.__facet!;
    const s = structuredClone(st.state.value);
    const fam = (r: string) => st.content.gems.filter((g) => g.family !== null && g.rarity === r);
    const q = (tier: 'rough' | 'polished' | 'brilliant', o: object = {}) => ({
      tier,
      seal: null,
      family: null,
      source: 'bought' as const,
      ...o,
    });
    s.packQueue = [
      q('rough', { seal: 'heavy' }),
      q('polished', { seal: 'family', family: 'tide' }),
      q('rough', { seal: 'twin', source: 'glint' }),
      q('brilliant', { seal: 'prismatic' }),
      q('rough'),
    ];
    s.currencies.keys = 2;
    s.choices = [
      { gems: [fam('rare')[0]!.id, fam('epic')[0]!.id, fam('legendary')[0]!.id], source: 'boss' },
    ];
    st.actions.replaceState(s);
  });
  await page.getByRole('button', { name: /Packs/ }).first().tap();
}

test('pick a sealed pack from the conveyor, crack it, reroll a card', async ({ page }) => {
  const errors = collectErrors(page);
  await seed(page);
  await expect(page.getByTestId('conveyor-pack')).toHaveCount(5);
  await page.getByTestId('conveyor-pack').nth(3).tap();
  await expect(page.getByTestId('pack')).toHaveAttribute('data-seal', 'prismatic');
  await page.getByTestId('pack').tap();
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'seal');
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('summary')).toBeVisible();
  const best = await page.evaluate(() => window.__facet!.state.value.stats.bestRarityFound);
  expect(best).toBeGreaterThanOrEqual(4); // Prismatic Brilliant: Legendary or better
  await page.getByTestId('card').first().tap();
  await page.getByTestId('reroll').tap();
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'summary', {
    timeout: 6000,
  });
  expect(await page.evaluate(() => window.__facet!.state.value.currencies.keys)).toBe(1);
  // Twin: opening it leaves its second half at the head.
  await page.getByTestId('conveyor-compact').getByTestId('conveyor-pack').nth(2).tap();
  await page.getByTestId('open-next').tap();
  await page.getByTestId('skip').tap();
  const head = await page.evaluate(() => window.__facet!.state.value.packQueue[0]);
  expect(head).toMatchObject({ tier: 'rough', seal: null, source: 'glint' });
  expect(errors).toEqual([]);
});

test("Jeweler's Choice: keep one, the offer clears", async ({ page }) => {
  const errors = collectErrors(page);
  await seed(page);
  await page.getByTestId('choice-ready').tap();
  await expect(page.getByTestId('choice-card')).toHaveCount(3);
  await page.getByTestId('choice-card').nth(1).tap();
  await page.getByTestId('choice-keep').tap();
  await expect(page.getByTestId('choice')).toHaveCount(0, { timeout: 3000 });
  await expect(page.getByTestId('choice-ready')).toHaveCount(0);
  expect(await page.evaluate(() => window.__facet!.state.value.choices.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('lab: ?seal=twin cracks the seal before the tell', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?debug&lab=opening&seal=twin&tier=royal&force=mythic');
  await page.getByTestId('pack').tap();
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'seal');
  await expect(page.getByTestId('pack-twin')).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'summary', {
    timeout: 9000,
  });
  expect(errors).toEqual([]);
});
