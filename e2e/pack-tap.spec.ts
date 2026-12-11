import { expect, test, type Page } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

// Real app, a phone narrower than the queue strip, with a long queue: the case from
// device screenshots where the overlay ran off the right edge and the summary ate taps.
test.use({ viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true });

async function openOverlay(page: Page) {
  await page.goto('/?debug');
  await page.evaluate(() =>
    window.__facet!.actions.debug.grantPacks(
      Array.from({ length: 30 }, () => ({
        tier: 'brilliant' as const,
        seal: null,
        family: null,
        source: 'debug' as const,
      })),
    ),
  );
  await page.getByRole('navigation').getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'idle');
}

// Packs bought or warped here can complete a set at random; its booster card
// reveal would cover the screen. This spec is about other systems.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('the opening overlay fits the screen with a long queue', async ({ page }) => {
  await openOverlay(page);
  await expect(page.getByTestId('conveyor-compact')).toBeVisible();
  const vw = page.viewportSize()!.width;
  const pack = (await page.getByTestId('pack').boundingBox())!;
  expect(Math.abs(pack.x + pack.width / 2 - vw / 2)).toBeLessThan(2);
  const done = (await page.getByTestId('opening-close').boundingBox())!;
  expect(done.x + done.width).toBeLessThanOrEqual(vw);
  const bar = (await page.locator('.opening__bar').boundingBox())!;
  expect(bar.x + bar.width).toBeLessThanOrEqual(vw);
});

test('one tap opens a pack, and one tap on the summary opens the next', async ({ page }) => {
  await openOverlay(page);
  const opening = page.getByTestId('opening');
  const queued = () => page.evaluate(() => window.__facet!.state.value.packQueue.length);

  await page.getByTestId('pack').tap();
  await expect(opening).not.toHaveAttribute('data-phase', 'idle');
  expect(await queued()).toBe(29);

  await page.getByTestId('skip').tap();
  await expect(opening).toHaveAttribute('data-phase', 'summary');

  // The pack is hidden on the summary and the cards cover the stage: a tap where the
  // pack stood must open the next pack.
  await page.waitForTimeout(500); // past the guard that stops a reveal tap opening the next
  // Cards are rerollable (data-pickable): a tap on one selects it instead. Tap the
  // stage point nearest the centre that is not on a card (the pack spot moves with
  // the card count, which made a centre tap flaky).
  const box = (await page.getByTestId('cards').boundingBox())!;
  const spot = await page.evaluate((b) => {
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    for (let r = 0; r < Math.max(b.width, b.height); r += 6)
      for (const [dx, dy] of [
        [0, 0],
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ] as const) {
        const el = document.elementFromPoint(cx + dx, cy + dy);
        if (el && !el.closest('[data-pickable]')) return { x: cx + dx, y: cy + dy };
      }
    return { x: cx, y: cy };
  }, box);
  await page.touchscreen.tap(spot.x, spot.y);
  await expect(opening).not.toHaveAttribute('data-phase', 'summary');
  expect(await queued()).toBe(28);
});
