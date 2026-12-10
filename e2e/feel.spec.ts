import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the first pack earns an achievement banner after the reveal, and it is listed', async ({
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
  await page.getByTestId('more-stats').tap();
  await expect(page.getByTestId('ach-first-pack')).toHaveAttribute('data-done', 'true');
});
