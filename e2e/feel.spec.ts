import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the first pack earns a trophy banner after the reveal, and it is claimed on Trophies', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 100));
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByRole('button', { name: 'Buy Rough Pack', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  await page.getByTestId('pack').tap();
  // The engine has already credited the pack; the banner waits for the summary.
  expect(await page.evaluate(() => window.__facet!.state.value.achievements)).toContain(
    'first-pack',
  );
  await expect(page.getByTestId('banner')).toHaveCount(0);
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('summary')).toBeVisible();
  await expect(page.getByTestId('banner')).toContainText('First Tear');
  await page.getByTestId('opening-close').tap();
  await nav.getByRole('button', { name: 'More', exact: true }).tap();
  await expect(page.getByTestId('badge-more')).toBeVisible();
  await page.getByTestId('more-stats').tap();
  const medal = page.getByTestId('medal-first-pack');
  await expect(medal).toHaveAttribute('data-status', 'ready');
  await medal.tap();
  await expect(medal).toHaveAttribute('data-status', 'claimed');
  await expect(page.getByTestId('renown')).toContainText('+1% Dust');
});

test('Mine: buy buttons show affordability and a Seam push strikes the Seam', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('buy-mine')).toHaveAttribute('data-affordable', 'false');
  await page.evaluate(() => window.__facet!.actions.debug.grant('dust', 2000));
  await expect(page.getByTestId('buy-seam')).toHaveAttribute('data-affordable', 'true');
  await page.getByTestId('buy-seam').tap();
  await expect(page.getByTestId('mine-count')).toHaveText('5');
});
