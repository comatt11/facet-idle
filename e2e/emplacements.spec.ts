import { expect, test, type Locator } from '@playwright/test';

/**
 * Wait until a locator stops moving: the HUD above the Mine stage (Next-up
 * goal, lode HUD) mounts after the first engine ticks and pushes it down.
 */
async function settled(l: Locator) {
  let last = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await l.boundingBox());
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [400] },
    )
    .toBe(true);
}

// Y2 hardpoint ring on the lab mock (?debug&lab=emplacements), plus the real
// store path through the picker.

test('lab ring: the stage has no hardpoint tap spots; the strip places a turret', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?debug&lab=emplacements&ring=lancer,-,-,-&open=3&unlocked=start');
  const ring = page.getByTestId('hp-ring');
  await expect(ring).toHaveAttribute('data-open', '3');
  // The lode HUD (and its family-layer line) appears after the first engine
  // tick and pushes the stage down; tap only once the layout has settled.
  await expect(page.getByTestId('lode-layer')).toBeVisible();
  await expect(page.getByTestId('nextup-goal')).toBeVisible();
  await settled(ring);
  // Taps over the ring's plates mine: no picker opens (Dallas: accidental taps).
  await expect(page.locator('[data-testid^="hp-ring-slot-"]')).toHaveCount(0);
  const box = (await ring.boundingBox())!;
  for (const [fx, fy] of [
    [0.5, 0.12],
    [0.8, 0.3],
    [0.8, 0.7],
  ] as const) {
    await page.touchscreen.tap(box.x + box.width * fx, box.y + box.height * fy);
  }
  await expect(page.getByTestId('hp-picker')).toBeHidden();
  // Placing happens from the Hardpoints strip.
  await page.getByTestId('hp-slot-1').tap();
  await expect(page.getByTestId('hp-picker')).toBeVisible();
  await expect(page.getByTestId('hp-row-mortar')).toContainText('Reach depth 50');
  await page.getByTestId('hp-place-gatling').tap();
  await expect(page.getByTestId('hp-picker')).toBeHidden();
  await expect(ring).toHaveAttribute('data-loadout', 'lancer,gatling,-,-,-,-');
  await page.getByTestId('hp-lab-open').tap();
  await expect(ring).toHaveAttribute('data-open', '4');
  await page.waitForTimeout(1200);
  expect(errors).toEqual([]);
});

test('strip slots are 44 px targets; locked Prism Lance buys with Prisms', async ({ page }) => {
  await page.goto('/?debug&lab=emplacements&ring=mixed&open=6&depth=120&prisms=8');
  for (let i = 0; i < 6; i++) {
    const b = (await page.getByTestId(`hp-slot-${i}`).boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByTestId('hp-slot-5').tap();
  const buy = page.getByTestId('hp-unlock-prism-lance');
  await expect(buy).toBeEnabled();
  await buy.tap();
  await expect(page.getByTestId('hp-place-prism-lance')).toBeVisible();
  await expect(page.getByTestId('hp-row-prism-lance')).toContainText('Placed here');
});
