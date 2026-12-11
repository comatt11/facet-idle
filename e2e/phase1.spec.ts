import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// Packs bought or warped here can complete a set at random; its booster card
// reveal would cover the screen. This spec is about other systems.
test.beforeEach(({ page }) => skipBoosterReveals(page));

/**
 * X9: every Phase 1 system in one real-app session. The engine is driven by a
 * short scripted "player" (warp, buy turrets and packs) so lodes, bosses,
 * Glints, trophies, seals and the queue all fire while the real UI is mounted;
 * the key moments are then done by hand through the UI.
 */
test('Phase 1 systems work together in one session', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.getByTestId('lode')).toBeVisible();

  // ~25 minutes of play: turrets while they are cheap, Rough/Polished packs, beat bosses.
  await page.evaluate(() => {
    const f = window.__facet!;
    const a = f.actions;
    const tryDo = (fn: () => void) => {
      try {
        fn();
        return true;
      } catch {
        return false;
      }
    };
    for (let minute = 0; minute < 25; minute++) {
      for (let i = 0; i < 30; i++) a.tap();
      a.debug.warp(60);
      while (tryDo(() => a.buyMine())) {
        /* buy all */
      }
      for (const tier of ['polished', 'rough'] as const) tryDo(() => a.buyPack(tier, 3));
      const boss = f.derived.lode.value.boss;
      if (boss && !boss.fighting && boss.projectedWin) tryDo(() => a.challengeBoss());
      if (f.state.value.packQueue.length > 0) a.openPacks(f.state.value.packQueue.length);
      if (f.state.value.choices.length > 0) tryDo(() => a.chooseGem(0, 0));
    }
  });
  const s1 = await page.evaluate(() => window.__facet!.state.value);
  expect(s1.records.bestDepth).toBeGreaterThan(10);
  expect(s1.stats.lodesBroken).toBeGreaterThan(10);
  expect(s1.stats.bossesBeaten).toBeGreaterThan(0);
  expect(s1.achievements.length).toBeGreaterThan(3);
  // Trophies wait for a hand claim: no auto-pay.
  expect(s1.trophiesClaimed).toEqual([]);
  await expect(page.getByTestId('lode-depth')).toContainText(String(s1.run.lode.depth));

  // A Glint: wait for one to spawn, then catch it on the Mine screen. It drifts,
  // and a touch at its last known position can miss it and land on a hardpoint
  // under it, so the click goes to the Glint's own button (glint.spec.ts covers
  // real touches). Try again if that Glint had already flown off.
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.evaluate(() => {
      const f = window.__facet!;
      for (let i = 0; i < 400 && !f.state.value.glint.active; i++) f.actions.debug.warp(1);
    });
    // A Glint that flew off before the click leaves nothing to dispatch on: don't
    // wait out the whole test timeout for it, try the next one.
    await page
      .getByTestId('glint')
      .dispatchEvent('click', undefined, { timeout: 5_000 })
      .catch(() => {});
    if (await page.evaluate(() => window.__facet!.state.value.stats.glintsCaught > 0)) break;
  }
  const caught = await page.evaluate(() => window.__facet!.state.value.stats.glintsCaught);
  expect(caught).toBe(1);

  // Boss packs and bought packs through the real opening flow. The Glint's own
  // packs are opened first, so the sealed pack is the next one in the queue.
  await page.evaluate(() => {
    const f = window.__facet!;
    const queued = f.state.value.packQueue.length;
    if (queued > 0) f.actions.openPacks(queued);
    f.actions.debug.grantPacks([
      { tier: 'rough', seal: 'gilded', family: null, source: 'boss' },
      { tier: 'rough', seal: null, family: null, source: 'boss' },
    ]);
  });
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Packs', exact: true }).tap();
  await page.getByTestId('open-packs').tap();
  await page.getByTestId('pack').tap();
  await page.getByTestId('skip').tap();
  await expect(page.getByTestId('summary')).toBeVisible();
  await page.getByTestId('opening-close').tap();

  // Trophies: claim everything by hand, Renown rises, Shards are paid once.
  await nav.getByRole('button', { name: 'Goals', exact: true }).tap();
  await expect(page.getByTestId('commissions-day')).toBeVisible();
  const shardsBefore = await page.evaluate(() => window.__facet!.state.value.currencies.shards);
  await page.getByTestId('claim-all').tap();
  const s2 = await page.evaluate(() => window.__facet!.state.value);
  expect(s2.trophiesClaimed.length).toBe(s2.achievements.length);
  expect(s2.currencies.shards).toBeGreaterThan(shardsBefore);
  await expect(page.getByTestId('renown')).toContainText(`+${s2.trophiesClaimed.length}% Dust`);

  // Workshop renders against a real mid-game state.
  await nav.getByRole('button', { name: 'Collection', exact: true }).tap();
  await page.getByTestId('collection-seg-workshop').tap();
  await expect(page.getByTestId('screen-workshop')).toBeVisible();

  // Commissions count the Phase 1 stats: lodes, bosses, Glints, sealed packs.
  const st = s2.stats;
  expect(st.sealedPacksOpened).toBeGreaterThan(0);
  expect(st.glintsCaught).toBe(1);

  expect(errors).toEqual([]);
});
