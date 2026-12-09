import { expect, test, type Page } from '@playwright/test';

// Runs on the Pixel 7 project from playwright.config.ts (412x839, touch, DPR 2.625).

const lab = (q = '') => `/?debug&lab=opening${q}`;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

/** Record rAF frame intervals in the page until stopFrames() is called. */
async function startFrames(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function stopFrames(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__stop = true;
    const f = w.__frames.slice(1).sort((a, b) => a - b);
    const pick = (q: number) => f[Math.min(f.length - 1, Math.floor(f.length * q))] ?? 0;
    return {
      frames: f.length,
      median: pick(0.5),
      p95: pick(0.95),
      over50: f.filter((x) => x > 50).length,
    };
  });
}

test('royal pack with a forced Mythic: full reveal, summary, budget', async ({ page }) => {
  const errors = collectErrors(page);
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
  console.log(`royal+mythic reveal: ${elapsed} ms`, perf);

  // Design: up to ~8 s for a Royal pack with a Mythic.
  expect(elapsed).toBeLessThan(10_000);
  await expect(page.getByTestId('card')).toHaveCount(6);
  for (const c of await page.getByTestId('card').all())
    await expect(c).toHaveAttribute('data-revealed', '');
  await expect(page.getByTestId('summary')).toBeVisible();
  // Performance budget: 60 fps target. Headless CI is not a phone, so the gate is
  // median ≤ 20 ms (≥ 50 fps) and no more than 3 frames over 50 ms.
  expect(perf.median).toBeLessThanOrEqual(20);
  expect(perf.over50).toBeLessThanOrEqual(3);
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
  await page
    .getByTestId('cards')
    .dispatchEvent('pointerdown', { clientX: x, clientY: y, pointerId: 1, isPrimary: true });
  await page
    .getByTestId('cards')
    .dispatchEvent('pointermove', { clientX: x, clientY: y - 40, pointerId: 1, isPrimary: true });
  await page
    .getByTestId('cards')
    .dispatchEvent('pointermove', { clientX: x, clientY: y - 90, pointerId: 1, isPrimary: true });
  await page
    .getByTestId('cards')
    .dispatchEvent('pointerup', { clientX: x, clientY: y - 90, pointerId: 1, isPrimary: true });
  await expect(opening).not.toHaveAttribute('data-phase', 'summary');
  expect(errors).toEqual([]);
});

test('swipe up on the pack opens 10 into a sorted bulk grid', async ({ page }) => {
  await page.goto(lab('&tier=royal&seed=11'));
  const pack = page.getByTestId('pack');
  const b = (await pack.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await pack.dispatchEvent('pointerdown', {
    clientX: x,
    clientY: y,
    pointerId: 1,
    isPrimary: true,
  });
  await pack.dispatchEvent('pointermove', {
    clientX: x,
    clientY: y - 80,
    pointerId: 1,
    isPrimary: true,
  });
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
  await page.waitForTimeout(650);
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
