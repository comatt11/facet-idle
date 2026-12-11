import { expect, test, type Locator, type Page } from '@playwright/test';
import { PERF, expectFrameBudget, measureBaseline, startFrames, stopFrames } from './frame-budget';

// Runs on the Pixel 7 project from playwright.config.ts (412x839, touch, DPR 2.625).

const lab = (q = '') => `/?debug&lab=opening${q}`;

/**
 * Dispatch a whole pointer gesture in one task. Sent one by one, each event is a
 * separate round trip, and on a busy runner the gap between pointerdown and the
 * first pointermove can pass the 500 ms hold and turn a swipe into a hold.
 */
async function gesture(
  target: Locator,
  steps: { type: 'pointerdown' | 'pointermove' | 'pointerup'; x: number; y: number }[],
) {
  await target.evaluate((el, list) => {
    for (const st of list)
      el.dispatchEvent(
        new PointerEvent(st.type, {
          clientX: st.x,
          clientY: st.y,
          pointerId: 1,
          isPrimary: true,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
  }, steps);
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test(`royal pack with a forced Mythic: full reveal, summary, budget ${PERF}`, async ({ page }) => {
  const errors = collectErrors(page);
  // Unthrottled, like the measurement below: the reveal's length is the window.
  const baseline = await measureBaseline(page, 8000, 1);
  await page.goto(lab('&tier=royal&force=mythic&seed=7'));
  const opening = page.getByTestId('opening');
  await expect(opening).toHaveAttribute('data-phase', 'idle');

  await startFrames(page);
  const t0 = Date.now();
  await page.getByTestId('pack').tap();
  await expect(opening).toHaveAttribute('data-phase', 'tell');
  await expect(opening).toHaveAttribute('data-active-rarity', 'mythic', { timeout: 10_000 });
  await expect(opening).toHaveAttribute('data-blackout', /[1-9]/);
  await expect(opening).toHaveAttribute('data-phase', 'summary', { timeout: 12_000 });
  const elapsed = Date.now() - t0;
  const perf = await stopFrames(page);
  console.log(`royal+mythic reveal: ${elapsed} ms`);

  // Design: up to ~8 s for a Royal pack with a Mythic.
  expect(elapsed).toBeLessThan(10_000);
  await expect(page.getByTestId('card')).toHaveCount(6);
  for (const c of await page.getByTestId('card').all())
    await expect(c).toHaveAttribute('data-revealed', '');
  await expect(page.getByTestId('summary')).toBeVisible();
  // Performance budget: 60 fps target. Headless CI is not a phone, so the gate is
  // median ≤ 20 ms (≥ 50 fps) and no more than 3 frames over 50 ms beyond the
  // runner's own long frames.
  expectFrameBudget('royal+mythic reveal', perf, baseline, { maxOver50: 3 });
  expect(errors).toEqual([]);
});

test('skip, then swipe up on the summary opens the next pack', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(lab('&tier=brilliant&seed=3'));
  const opening = page.getByTestId('opening');
  await page.getByTestId('pack').tap();
  await page.getByTestId('skip').tap();
  await expect(opening).toHaveAttribute('data-phase', 'summary');

  const box = (await page.getByTestId('cards').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.7;
  await gesture(page.getByTestId('cards'), [
    { type: 'pointerdown', x, y },
    { type: 'pointermove', x, y: y - 40 },
    { type: 'pointermove', x, y: y - 90 },
    { type: 'pointerup', x, y: y - 90 },
  ]);
  await expect(opening).not.toHaveAttribute('data-phase', 'summary');
  expect(errors).toEqual([]);
});

test('swipe up on the pack opens 10 into a sorted bulk grid', async ({ page }) => {
  await page.goto(lab('&tier=royal&seed=11'));
  const pack = page.getByTestId('pack');
  const b = (await pack.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await gesture(pack, [
    { type: 'pointerdown', x, y },
    { type: 'pointermove', x, y: y - 80 },
  ]);
  await expect(page.getByTestId('bulk-grid')).toBeVisible();
  await expect(page.getByTestId('bulk-grid').getByTestId('card')).toHaveCount(60);
  const order = await page
    .getByTestId('bulk-grid')
    .getByTestId('card')
    .evaluateAll((els) =>
      els.map((e) =>
        ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'].indexOf(
          e.getAttribute('data-rarity')!,
        ),
      ),
    );
  expect([...order].sort((a, b) => b - a)).toEqual(order);
  await expect(page.getByTestId('opening')).toHaveAttribute('data-phase', 'summary', {
    timeout: 5000,
  });
});

test('hold opens with the long tell', async ({ page }) => {
  await page.goto(lab('&tier=polished'));
  const pack = page.getByTestId('pack');
  const b = (await pack.boundingBox())!;
  const at = {
    clientX: b.x + b.width / 2,
    clientY: b.y + b.height / 2,
    pointerId: 1,
    isPrimary: true,
  };
  await pack.dispatchEvent('pointerdown', at);
  // The hold fires after 500 ms on the page's own timer: wait for it, not a sleep.
  await expect(pack).toHaveAttribute('data-hold', '');
  await pack.dispatchEvent('pointerup', at);
});

test('reduced motion: no particles drawn, glow kept, reveal completes fast', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lab('&tier=royal&force=legendary'));
  const opening = page.getByTestId('opening');
  await expect(opening).toHaveAttribute('data-reduced-motion', '');
  await page.getByTestId('pack').tap();
  await expect(opening).toHaveAttribute('data-phase', 'summary', { timeout: 6000 });
  await expect(opening).toHaveAttribute('data-flash', '0');
  await expect(opening).toHaveAttribute('data-shake', '0');
  // The app-wide particle canvas is never even created.
  await expect(page.getByTestId('fx-layer')).toHaveCount(0);
  const glow = await page
    .locator('.card[data-rarity="legendary"] .card__front')
    .first()
    .evaluate((e) => getComputedStyle(e).boxShadow);
  expect(glow).not.toBe('none');
});

test('tap targets are at least 44 px and no card needs a reach into the top 20%', async ({
  page,
}) => {
  await page.goto(lab('&tier=rough'));
  await page.getByTestId('pack').tap();
  await page.getByTestId('skip').tap();
  const vh = page.viewportSize()!.height;
  for (const sel of ['open-next', 'open-ten', 'pack']) {
    const b = (await page.getByTestId(sel).boundingBox())!;
    expect(b.width, sel).toBeGreaterThanOrEqual(44);
    expect(b.height, sel).toBeGreaterThanOrEqual(44);
  }
  for (const sel of ['open-next', 'open-ten']) {
    const b = (await page.getByTestId(sel).boundingBox())!;
    expect(b.y, sel).toBeGreaterThan(vh * 0.6);
  }
  for (const c of await page.getByTestId('card').all()) {
    const b = (await c.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    // "No action requires reaching the top 20%": the tap point (centre) must sit below it.
    expect(b.y + b.height / 2).toBeGreaterThan(vh * 0.2);
  }
});
