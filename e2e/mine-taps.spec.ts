import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

// Dallas: "the Mine sometimes stops responding to taps" (rest of the game fine,
// no feedback at all). Every Mine tap must count, over time and after the events
// that put layers on or near the stage, and nothing may sit over the stage.
const v3 = readFileSync(
  new URL('../src/persistence/fixtures/save-v3.json', import.meta.url),
  'utf8',
);

async function seed(page: Page) {
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('facet.save', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, v3);
  await page.goto('/');
  await page.getByRole('button', { name: 'Collect', exact: true }).tap();
  await expect(page.getByTestId('lode-layer')).toBeVisible();
}

const taps = (page: Page) => page.evaluate(() => window.__facet!.state.value.stats.totalTaps);

/** Tap a 3x3 grid over the stage; every tap must count and land on the Mine. */
async function expectMineTaps(page: Page, label: string) {
  const mine = page.getByTestId('mine-tap');
  await mine.scrollIntoViewIfNeeded();
  const b = (await mine.boundingBox())!;
  const points: [number, number][] = [];
  for (const fx of [0.25, 0.5, 0.75])
    for (const fy of [0.3, 0.5, 0.7]) points.push([b.x + b.width * fx, b.y + b.height * fy]);
  const blocked = await page.evaluate((pts) => {
    const mine = document.querySelector('[data-testid=mine-tap]')!;
    return (
      pts
        .map(([x, y]) => document.elementFromPoint(x, y))
        // The Volley button sits on the stage by design; a Glint flying across it
        // catches the tap, which is counted below.
        .filter((el) => el && !mine.contains(el) && !el.closest('.volley, .glint'))
        .map((el) => {
          // SVG className is an object: read the attribute, and name the owner.
          const owner = el!.closest('[data-testid]')?.getAttribute('data-testid') ?? '?';
          return `${el!.tagName}.${el!.getAttribute('class') ?? ''} in ${owner}`;
        })
    );
  }, points);
  expect(blocked, `${label}: layers over the Mine`).toEqual([]);
  const before = await taps(page);
  // A Glint flying through can catch a tap; that is not the Mine ignoring it.
  const glints = await page.evaluate(() => window.__facet!.state.value.stats.glintsCaught);
  for (const [x, y] of points) await page.touchscreen.tap(x, y);
  const caught =
    (await page.evaluate(() => window.__facet!.state.value.stats.glintsCaught)) - glints;
  expect((await taps(page)) - before + caught, `${label}: taps counted`).toBe(points.length);
}

const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).tap();

// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('every Mine tap counts over time and after bosses, Volley, packs and sheets', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await seed(page);
  await expectMineTaps(page, 'start');

  for (let round = 0; round < 3; round++) {
    // Time passes: lodes break, bosses arrive, the Volley fires by itself.
    await page.evaluate(() => {
      const a = window.__facet!.actions;
      a.debug.grant('dust', 1e15);
      for (let i = 0; i < 10; i++) a.buyMine();
      a.debug.warp(60);
      try {
        a.challengeBoss();
      } catch {
        /* no boss waiting */
      }
    });
    await page.waitForTimeout(400);
    await expectMineTaps(page, `round ${round}: after time and boss`);

    // A pack opening and back.
    await page.evaluate(() =>
      window.__facet!.actions.debug.grantPacks([{ tier: 'brilliant', source: 'debug' } as never]),
    );
    await nav(page, 'Packs');
    await page.getByTestId('open-packs').tap();
    await page.getByTestId('pack').tap();
    await page.getByTestId('skip').tap();
    await page.getByTestId('opening-close').tap();
    await nav(page, 'Mine');
    await expectMineTaps(page, `round ${round}: after a pack`);

    // Sheets opened and closed from the Mine screen.
    await page.evaluate(() => window.__facet!.actions.debug.grant('shards', 1e6));
    await page.getByTestId('armory-open').scrollIntoViewIfNeeded();
    await page.getByTestId('armory-open').tap();
    await page.getByTestId('armory-close').tap();
    await page.getByTestId('battery-entry').scrollIntoViewIfNeeded();
    await page.getByTestId('battery-entry').tap();
    await page.getByTestId('battery-sheet-close').tap();
    await expectMineTaps(page, `round ${round}: after sheets`);
  }

  const diag = await page.evaluate(() => localStorage.getItem('facet.diag') ?? '[]');
  expect(JSON.parse(diag)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a tap blocked by an invisible layer over the Mine still mines and is logged', async ({
  page,
}) => {
  await seed(page);
  const b = (await page.getByTestId('mine-tap').boundingBox())!;
  await page.evaluate((r) => {
    const ghost = document.createElement('div');
    ghost.className = 'ghost-layer';
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      zIndex: '2000',
    });
    document.body.appendChild(ghost);
  }, b);
  const before = await taps(page);
  for (let i = 0; i < 5; i++) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  expect((await taps(page)) - before).toBe(5);
  await page.evaluate(() => document.querySelector('.ghost-layer')!.remove());

  // A bare control over the Mine keeps its tap, but the log names it.
  await page.evaluate((r) => {
    const b = document.createElement('button');
    b.className = 'ghost-button';
    Object.assign(b.style, {
      position: 'fixed',
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      zIndex: '2000',
      opacity: '0',
    });
    document.body.appendChild(b);
  }, b);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.evaluate(() => document.querySelector('.ghost-button')!.remove());

  await page.getByTestId('open-settings').tap();
  const log = page.getByTestId('diag-log');
  await expect(log).toContainText('tap-rescued div.ghost-layer');
  await expect(log).toContainText('tap-blocked button.ghost-button');
});

test('touches the WebView sends without pointer events still mine, one tap per finger', async ({
  page,
}) => {
  // Dallas's Galaxy S21 (Android 14 WebView, Chrome 158) logged bursts of touches on
  // the Mine with no pointerdown at all. Touch must mine from touchstart alone.
  await seed(page);
  const b = (await page.getByTestId('mine-tap').boundingBox())!;
  const before = await taps(page);
  await page.evaluate(
    ({ x, y, w }) => {
      const mine = document.querySelector('[data-testid=mine-tap] .mine__stage')!;
      const touch = (id: number, dx: number) =>
        new Touch({ identifier: id, target: mine, clientX: x + dx, clientY: y });
      // One finger, then a two-finger burst in one event: three taps, no pointer events.
      const one = touch(1, 0);
      mine.dispatchEvent(
        new TouchEvent('touchstart', { bubbles: true, changedTouches: [one], touches: [one] }),
      );
      const two = [touch(2, -w / 5), touch(3, w / 5)];
      mine.dispatchEvent(
        new TouchEvent('touchstart', { bubbles: true, changedTouches: two, touches: two }),
      );
    },
    { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width },
  );
  expect((await taps(page)) - before).toBe(3);

  // A real tap (pointer and touch events both) still counts once.
  const mid = await taps(page);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  expect((await taps(page)) - mid).toBe(1);
  // A mouse click mines through pointerdown.
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  expect((await taps(page)) - mid).toBe(2);
});
