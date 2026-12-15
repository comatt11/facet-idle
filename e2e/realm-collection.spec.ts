import { expect, test } from '@playwright/test';

/**
 * R8: a realm in the Collection is six families of 20 (120 cards) and the
 * Realms gates show six family segments. Both must fit a 360 px phone with no
 * sideways scroll; families mount one per frame, so wait for all six.
 */
test('realm Collection and Realms gates fit 360 px with six families', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/?debug&lab=realms&state=fire&owned=0.5&sigils=water');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Collection', exact: true })
    .click();
  await page.getByTestId('realm-filter-fire').click();
  await expect(page.locator('section.family')).toHaveCount(6);
  await expect(page.locator('section.family .gem-card')).toHaveCount(120);
  await expect(page.getByTestId('realm-treasury')).toContainText('/120');
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.locator('section.family').last().scrollIntoViewIfNeeded();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await info.attach('collection-fire-360', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });

  await page.getByRole('navigation').getByRole('button', { name: 'Goals', exact: true }).click();
  await page.getByTestId('goals-seg-realms').click();
  await expect(page.locator('[data-testid="realm-gate-fire"] .realm-gate__seg')).toHaveCount(6);
  await expect(page.getByTestId('realm-gate-count-fire')).toContainText('/120 gems');
  expect(await overflow()).toBeLessThanOrEqual(0);
});
