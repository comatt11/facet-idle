import { expect, test } from '@playwright/test';

// T8: the live battery preview on Upgrades > Turrets, now/next values, the buy
// burst, the upgrade wave on return to the Mine and the Battery sheet.

const ORDER = [
  'deeper-shafts',
  'overclock',
  'second-mine',
  'twin-barrels',
  'crit-cores',
  'hot-bolts',
  'steady-hands',
  'rich-veins',
] as const;

test('each Turrets node changes the preview within 1 s; values match Derived.turretFire', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?debug');
  await expect(page.getByTestId('lode')).toBeVisible();
  await page.evaluate(() => window.__facet!.actions.debug.grant('shards', 1e9));

  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('button', { name: 'Upgrades', exact: true }).tap();
  await page.getByTestId('tree-mining').tap();
  const preview = page.getByTestId('battery-preview');
  await expect(preview).toBeVisible();
  const box = (await preview.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);

  const derived = () =>
    page.evaluate(() => {
      const f = window.__facet!;
      const fire = f.derived.turretFire.value;
      return {
        rate: fire.shotsPerS * (fire.overcharged ? fire.overchargeMult : 1),
        bolts: fire.boltsPerShot,
        crit: fire.critChance,
        critMult: fire.critMult,
        turrets: f.derived.battery.value.turrets,
      };
    });

  for (const id of ORDER) {
    const before = await preview.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
    const row = page.getByTestId(`upgrade-${id}`);
    await row.scrollIntoViewIfNeeded();
    // The row shows now -> next before the purchase.
    await expect(page.getByTestId(`upgrade-next-${id}`)).toBeVisible();
    const next = await page.getByTestId(`upgrade-next-${id}`).textContent();
    await row.getByRole('button').tap();
    // Within 1 s: some preview value changed and the buy burst fired.
    await expect
      .poll(
        async () => {
          const after = await preview.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
          return (
            after.kicks !== before.kicks &&
            Object.keys(after).some((k) => k !== 'kicks' && after[k] !== before[k])
          );
        },
        { timeout: 1000, intervals: [50] },
      )
      .toBe(true);
    // The row's new "now" is what it promised as "next".
    await expect(page.getByTestId(`upgrade-now-${id}`)).toHaveText(next!);
    const d = await derived();
    await expect(preview).toHaveAttribute('data-bolts', String(d.bolts));
    await expect(preview).toHaveAttribute('data-crit', String(d.crit));
    await expect(preview).toHaveAttribute('data-critmult', String(d.critMult));
    await expect(preview).toHaveAttribute('data-turrets', String(d.turrets));
    const shown = Number(await preview.getAttribute('data-rate'));
    expect(Math.abs(shown - d.rate) / d.rate).toBeLessThan(0.01);
  }
  await expect(page.getByTestId('bp-overcharge')).toContainText('Overcharge');

  // Back on the Mine: the upgrade wave names what was bought.
  await nav.getByRole('button', { name: 'Mine', exact: true }).tap();
  await expect(page.getByTestId('battery-wave')).toContainText('Rapid Fire');
  await expect(page.getByTestId('battery-wave')).toBeHidden({ timeout: 4000 });

  // The Battery sheet lists the damage chain.
  const entry = page.getByTestId('battery-entry');
  const eb = (await entry.boundingBox())!;
  expect(eb.height).toBeGreaterThanOrEqual(44);
  await entry.tap();
  await expect(page.getByTestId('battery-sheet')).toBeVisible();
  await expect(page.getByTestId('bs-chain').locator('[data-link]')).toHaveCount(
    await page.evaluate(() => window.__facet!.derived.battery.value.chain.length),
  );
  await expect(page.getByTestId('bs-bolts')).toHaveText('2');
  await page.getByTestId('battery-sheet-close').tap();
  await expect(page.getByTestId('battery-sheet')).toBeHidden();
  expect(errors).toEqual([]);
});
