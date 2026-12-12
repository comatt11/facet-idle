import { expect, test } from '@playwright/test';

/**
 * The Attune confirm sheet once rendered as a bare full-screen layer: its body
 * shared the `.attune` class with the Attune sequence (position: fixed,
 * inset 0, z 1300), which hid the panel, title and buttons. These checks hold
 * the sheet's geometry at phone widths and attach a screenshot of each.
 */
for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 360, height: 520 },
]) {
  test(`Attune confirm sheet lays out at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await page.goto('/?debug&lab=realms&state=ready');
    await page.getByRole('navigation').getByRole('button', { name: 'Goals', exact: true }).click();
    await page.getByTestId('goals-seg-realms').click();
    await page.locator('.realm-gate').first().click();

    const panel = page.locator('.sheet[role="dialog"]');
    const body = page.getByTestId('attune-sheet');
    const confirm = page.getByTestId('confirm-sheet-confirm');
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
    await expect(panel).toBeVisible();
    await expect(page.locator('#sheet-title')).toBeVisible();
    await expect(confirm).toBeVisible();
    await expect(cancel).toBeVisible();
    // Measure after the slide-in settles.
    await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

    // The body flows inside the panel; it is not a fixed overlay.
    expect(await body.evaluate((el) => getComputedStyle(el).position)).toBe('static');

    const p = (await panel.boundingBox())!;
    const b = (await body.boundingBox())!;
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y + p.height).toBeLessThanOrEqual(viewport.height + 0.5);
    expect(b.x).toBeGreaterThanOrEqual(p.x + 8);
    expect(b.x + b.width).toBeLessThanOrEqual(p.x + p.width - 8);
    // No stretched rows: the body is no taller than the panel.
    expect(b.height).toBeLessThanOrEqual(p.height);

    for (const btn of [confirm, cancel]) {
      const box = (await btn.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }

    await expect(body).not.toContainText('Prisms held now');

    await info.attach(`attune-sheet-${viewport.width}x${viewport.height}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });

    await cancel.click();
    await expect(panel).toBeHidden();
  });
}
