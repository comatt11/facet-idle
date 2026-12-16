import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('every engine event plays a sound from the debug panel', async ({ page }) => {
  // 69 sequential taps, each awaited: about 10 s locally, more on a busy runner.
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'debug', exact: true }).tap();
  const audio = page.getByTestId('audio-debug');
  await audio.locator('summary').tap();
  const buttons = audio.locator('button[data-event]');
  const count = await buttons.count();
  expect(count).toBe(72); // EVENT_NAMES.length (24 launch + 20 Phase 1 + 9 Phase 2 + 7 turret + 6 realms + 3 ults + 3 boosters)
  for (let i = 0; i < count; i++) {
    const name = await buttons.nth(i).getAttribute('data-event');
    await buttons.nth(i).tap();
    await expect(page.getByTestId('audio-last')).toHaveText(`${name}: played`);
  }
  expect(errors).toEqual([]);
});
