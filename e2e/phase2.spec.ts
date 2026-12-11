import { expect, test } from '@playwright/test';
import { skipBoosterReveals } from './boosters-helper';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/**
 * Y7: every Phase 2 system in one real-app session. A short scripted player
 * (warp, buy turrets and packs, fill hardpoints as they open) drives the engine
 * while the real UI is mounted; the late-game steps (Refine into the Colossus,
 * Prism perks, a kill) are reached by seeding state, then checked on screen.
 */
// This spec is about other systems: booster card reveals are pre-seen.
test.beforeEach(({ page }) => skipBoosterReveals(page));

test('Phase 2 systems work together in one session', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  await expect(page.getByTestId('lode')).toBeVisible();

  // ~15 minutes of play, then a jump to depth 151 (slots open every 50 depths of the
  // run) with the ring filled as slots open (Gatling, Railgun).
  const run = await page.evaluate(() => {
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
    const ring = ['gatling', 'railgun', 'gatling', 'railgun', 'railgun', 'gatling'] as const;
    for (let minute = 0; minute < 15; minute++) {
      for (let i = 0; i < 30; i++) a.tap();
      a.debug.warp(60);
      while (tryDo(() => a.buyMine())) {
        /* buy all */
      }
      const open = f.derived.emplacements.value.openCount;
      for (let slot = 0; slot < open; slot++) tryDo(() => a.setHardpoint(slot, ring[slot]!));
      for (const tier of ['polished', 'rough'] as const) tryDo(() => a.buyPack(tier, 3));
      const boss = f.derived.lode.value.boss;
      if (boss && !boss.fighting && boss.projectedWin) tryDo(() => a.challengeBoss());
      if (f.state.value.packQueue.length > 0) a.openPacks(f.state.value.packQueue.length);
      if (f.state.value.choices.length > 0) tryDo(() => a.chooseGem(0, 0));
    }
    // Hardpoints open by run depth (schema 7): jump the run to depth 151, then fill.
    const st = structuredClone(f.state.value);
    st.run.lode = { ...st.run.lode, depth: 151, boss: null, farming: false };
    // Test-only: the store exposes state read-only; the signal underneath is writable.
    (f.state as unknown as { value: typeof st }).value = st;
    const open = f.derived.emplacements.value.openCount;
    for (let slot = 0; slot < open; slot++) tryDo(() => a.setHardpoint(slot, ring[slot]!));
    // Let the Gatling spin up.
    a.debug.warp(1);
    const v = f.derived.emplacements.value;
    return {
      open: v.openCount,
      placed: v.hardpoints.filter((h) => h.type !== null).length,
      strengths: v.hardpoints.map((h) => h.strength),
      loadout: f.state.value.emplacements.loadout,
      depth: f.state.value.records.bestDepth,
    };
  });
  expect(run.open).toBeGreaterThanOrEqual(2);
  expect(run.placed).toBe(run.open);
  // Second copies of a type are weaker (1 / 0.7 / 0.5).
  expect(run.strengths[0]).toBe(1);
  if (run.open >= 3) expect(run.strengths[2]).toBeCloseTo(0.7, 6);
  expect(run.depth).toBeGreaterThan(10);

  // Refine into the first Colossus: seed the state just before firstAtRefine.
  const arrived = await page.evaluate(() => {
    const f = window.__facet!;
    const s = structuredClone(f.state.value);
    // Leave out the first gem of each family and rarity so no set completes: booster
    // cards (x2 turrets per set) would fell the Colossus before the checks below.
    const skip = new Set<string>();
    s.collection = {};
    for (const g of f.content.gems) {
      const k = `${g.family}/${g.rarity}`;
      if (g.family && !skip.has(k)) {
        skip.add(k);
        continue;
      }
      s.collection[g.id] = { stars: 5, overflow: 4, firstFound: 1, seen: true, radiant: false };
    }
    s.refines = 4;
    // Test-only: the store exposes state read-only; the signal underneath is writable.
    (f.state as unknown as { value: typeof s }).value = s;
    f.actions.refine();
    return { colossus: f.state.value.colossus, loadout: f.state.value.emplacements.loadout };
  });
  expect(arrived.colossus.count).toBe(1);
  expect(arrived.colossus.hp).toBe(arrived.colossus.maxHp);
  // The ring survives Refine.
  expect(arrived.loadout).toEqual(run.loadout);
  await expect(page.getByTestId('colossus')).toBeVisible();
  await expect(page.getByTestId('colossus-hp')).toBeVisible();

  // Automation perks with Prisms: Foreman buys turrets, Auto-Challenge is owned.
  const auto = await page.evaluate(() => {
    const f = window.__facet!;
    const a = f.actions;
    a.debug.grant('prisms', 20);
    a.buyPrismPerk('auto-challenge');
    a.buyPrismPerk('foreman');
    a.debug.grant('dust', 1e9);
    a.debug.warp(2);
    return f.state.value.stats.autoTurrets;
  });
  expect(auto).toBeGreaterThan(0);
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Goals', exact: true }).tap();
  await page.getByTestId('goals-seg-prisms').tap();
  await expect(page.getByTestId('setting-auto-foreman')).toBeChecked();
  await expect(page.getByTestId('setting-auto-auto-challenge')).toBeChecked();
  // Switching Foreman off stops it.
  await page.getByTestId('setting-auto-foreman').tap();
  const off = await page.evaluate(() => {
    const f = window.__facet!;
    const before = f.state.value.stats.autoTurrets;
    f.actions.debug.grant('dust', 1e12);
    f.actions.debug.warp(2);
    return {
      foreman: f.state.value.settings.automation.foreman,
      more: f.state.value.stats.autoTurrets - before,
    };
  });
  expect(off).toEqual({ foreman: false, more: 0 });

  // Fusion Press: an Open 10 of shattered duplicates fuses.
  const fusions = await page.evaluate(() => {
    const f = window.__facet!;
    const s = structuredClone(f.state.value);
    s.run.upgrades['fusion-press'] = 1;
    s.packQueue = Array.from({ length: 10 }, () => ({
      tier: 'brilliant' as const,
      seal: null,
      family: null,
      source: 'bought' as const,
    }));
    (f.state as unknown as { value: typeof s }).value = s;
    f.actions.openPacks(10);
    const fused = f.state.value.stats.fusions;
    // Put the collection back: new gems could complete a set, and a booster card
    // (x2 turrets) would fell the Colossus before the kill check below.
    const after = structuredClone(f.state.value);
    after.collection = s.collection;
    (f.state as unknown as { value: typeof after }).value = after;
    return fused;
  });
  expect(fusions).toBeGreaterThan(0);

  // The Colossus takes Mine damage; bring it near 0 and let turrets finish it.
  await nav.getByRole('button', { name: 'Mine', exact: true }).tap();
  // The kill moment listens from an effect on mount: wait for the bar and two frames.
  await expect(page.getByTestId('colossus')).toBeVisible();
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  const kill = await page.evaluate(() => {
    const f = window.__facet!;
    const hp0 = f.state.value.colossus.hp;
    f.actions.debug.warp(1);
    const hit = hp0 - f.state.value.colossus.hp;
    const s = structuredClone(f.state.value);
    s.colossus = { ...s.colossus, hp: Math.max(1, hit / 4) };
    (f.state as unknown as { value: typeof s }).value = s;
    f.actions.debug.warp(1);
    return {
      hit,
      defeated: f.state.value.stats.colossiDefeated,
      relics: f.state.value.packQueue.filter((p) => p.source === 'colossus').length,
    };
  });
  expect(kill.hit).toBeGreaterThan(0);
  expect(kill.defeated).toBe(1);
  expect(kill.relics).toBe(1);
  await expect(page.getByTestId('colossus-kill')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('colossus-kill-close').tap();
  await expect(page.getByTestId('colossus-next')).toBeVisible();

  expect(errors).toEqual([]);
});
