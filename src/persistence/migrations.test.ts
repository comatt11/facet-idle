import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  createInitialState,
  createStore,
  freshLode,
  queuedPack,
  SCHEMA_VERSION,
} from '@facet/engine';
import type { Migration } from './index';
import { deserialize, MIGRATIONS, runMigrations, validateState } from './index';
import saveV1 from './fixtures/save-v1.json';
import saveV2 from './fixtures/save-v2.json';

/** A fake three-step chain used to exercise the runner independently of the real list. */
const chain: Migration[] = [
  { from: 1, to: 2, migrate: (raw) => ({ ...raw, a: 1 }) },
  { from: 2, to: 3, migrate: (raw) => ({ ...raw, b: (raw.a as number) + 1 }) },
  { from: 3, to: 4, migrate: (raw) => ({ ...raw, c: [raw.a, raw.b] }) },
];

describe('runMigrations', () => {
  it('is a no-op at the target version', () => {
    const r = runMigrations({ schemaVersion: 4, x: 1 }, chain, 4);
    expect(r).toEqual({ ok: true, raw: { schemaVersion: 4, x: 1 }, migratedFrom: null });
  });

  it('runs every step in order and stamps schemaVersion', () => {
    const r = runMigrations({ schemaVersion: 1 }, chain, 4);
    expect(r).toEqual({
      ok: true,
      raw: { schemaVersion: 4, a: 1, b: 2, c: [1, 2] },
      migratedFrom: 1,
    });
  });

  it('starts mid-chain', () => {
    const r = runMigrations({ schemaVersion: 3, a: 5, b: 6 }, chain, 4);
    expect(r.ok && r.raw).toEqual({ schemaVersion: 4, a: 5, b: 6, c: [5, 6] });
    expect(r.ok && r.migratedFrom).toBe(3);
  });

  it('treats a missing schemaVersion as the oldest known version', () => {
    const r = runMigrations({ legacy: true }, chain, 4);
    expect(r.ok && r.migratedFrom).toBe(1);
    expect(r.ok && r.raw.a).toBe(1);
  });

  it('does not mutate the input', () => {
    const input = { schemaVersion: 1 };
    runMigrations(input, chain, 4);
    expect(input).toEqual({ schemaVersion: 1 });
  });

  it('fails on a gap in the chain', () => {
    const gap = [chain[0]!, chain[2]!];
    const r = runMigrations({ schemaVersion: 1 }, gap, 4);
    expect(r).toEqual({ ok: false, error: 'no migration from schema version 2' });
  });

  it('fails when a step bumps by more than one', () => {
    const bad: Migration[] = [{ from: 1, to: 3, migrate: (r) => r }];
    expect(runMigrations({ schemaVersion: 1 }, bad, 3).ok).toBe(false);
  });

  it('fails on a newer save instead of downgrading', () => {
    const r = runMigrations({ schemaVersion: 9 }, chain, 4);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('newer');
  });

  it('captures a throwing migration as an error result', () => {
    const boom: Migration[] = [
      {
        from: 1,
        to: 2,
        migrate: () => {
          throw new Error('nope');
        },
      },
    ];
    const r = runMigrations({ schemaVersion: 1 }, boom, 2);
    expect(r).toEqual({ ok: false, error: 'migration 1->2 threw: nope' });
  });
});

describe('MIGRATIONS (real list)', () => {
  it('is a contiguous chain ending at SCHEMA_VERSION', () => {
    MIGRATIONS.forEach((m, i) => {
      expect(m.to).toBe(m.from + 1);
      if (i > 0) expect(m.from).toBe(MIGRATIONS[i - 1]!.to);
    });
    const last = MIGRATIONS[MIGRATIONS.length - 1];
    if (last) expect(last.to).toBe(SCHEMA_VERSION);
  });

  it('brings the oldest supported save to a state that validates', () => {
    const oldest = MIGRATIONS[0]?.from ?? SCHEMA_VERSION;
    const raw = { ...createInitialState({ now: 1 }), schemaVersion: oldest } as Record<
      string,
      unknown
    >;
    const r = runMigrations(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.raw.schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('migration 1 -> 2 (Phase 1)', () => {
  // A real schema 1 save: main@4e86970, balance player model, seed 3, 80 minutes,
  // one Refine, then two packs of each unlocked tier queued.
  const v1 = saveV1 as Record<string, unknown>;

  it('loads a real v1 save: migrates, validates and keeps every v1 value', () => {
    const r = deserialize(JSON.stringify(v1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(1);
    const s = r.state;
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(validateState(s)).toEqual([]);
    expect(s.packQueue).toEqual(
      (v1.packQueue as string[]).map((tier) => ({
        tier,
        seal: null,
        family: null,
        source: 'bought',
      })),
    );
    const c1 = v1.collection as Record<string, Record<string, unknown>>;
    for (const [id, e] of Object.entries(c1))
      expect(s.collection[id]).toEqual({ ...e, radiant: false });
    expect(s.currencies).toEqual(v1.currencies);
    expect(s.rng).toEqual(v1.rng);
    expect(s.refines).toBe(v1.refines);
    expect(s.run.mines).toBe((v1.run as Record<string, unknown>).mines);
    expect(s.run.lode).toEqual(freshLode());
    expect(s.stats).toMatchObject({
      ...(v1.stats as object),
      lodesBroken: 0,
      bossesBeaten: 0,
      glintsCaught: 0,
      sealedPacksOpened: 0,
    });
  });

  it('records v1 achievements and reached milestones as already claimed', () => {
    const r = runMigrations(v1);
    if (!r.ok) throw new Error(r.error);
    expect(r.raw.trophiesClaimed).toEqual(v1.achievements);
    const steps = Math.floor(Object.keys(v1.collection as object).length / 10);
    expect(r.raw.milestonesClaimed).toEqual(Array.from({ length: steps }, (_, i) => i + 1));
  });

  it('fills every new field with the initial-state default', () => {
    const r = runMigrations(v1);
    if (!r.ok) throw new Error(r.error);
    const fresh = createInitialState({ now: 1 });
    for (const k of ['records', 'glint', 'commissions', 'choices', 'wishlist'] as const)
      expect(r.raw[k], k).toEqual(fresh[k]);
  });

  it('a migrated v1 save plays: tick, open by index, buy, refine', () => {
    const r = deserialize(JSON.stringify(v1));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => 1_700_004_900_000 });
    const before = store.state.value.currencies.dust;
    store.actions.tick(1);
    expect(store.state.value.currencies.dust).toBeGreaterThan(before);
    const queue = store.state.value.packQueue;
    const res = store.actions.openPack(2);
    expect(res.tier).toBe(queue[2]!.tier);
    expect(res.source).toBe('bought');
    expect(store.state.value.packQueue).toHaveLength(queue.length - 1);
    store.actions.openPacks(store.state.value.packQueue.length);
    store.actions.buyPack('rough');
    expect(store.state.value.packQueue).toEqual([queuedPack('rough')]);
    expect(validateState(store.state.value)).toEqual([]);
  });

  it('rejects broken Phase 1 fields', () => {
    const r = runMigrations(v1);
    if (!r.ok) throw new Error(r.error);
    const bad = structuredClone(r.raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    bad.packQueue[0].seal = 'wax';
    bad.run.lode.trait = 'cursed';
    bad.glint.active = { leftS: 1, prize: 'gold' };
    bad.commissions.slots = [{ id: 1 }];
    bad.wishlist = 5;
    const errors = validateState(bad);
    for (const path of [
      'packQueue[0].seal',
      'run.lode.trait',
      'glint.active.prize',
      'commissions.slots[0].id',
      'wishlist',
    ])
      expect(errors, path).toEqual(expect.arrayContaining([expect.stringContaining(path)]));
  });
});

describe('migration 2 -> 3 (Phase 2)', () => {
  // A real schema 2 save: main@8322a9a, balance player model, seed 7, 80 minutes,
  // one Refine, depth 60; queue edited to hold a sealed boss pack and a Key pack.
  const v2 = saveV2 as unknown as Record<string, unknown>;

  it('loads a real v2 save: migrates, validates and keeps every v2 value', () => {
    const r = deserialize(JSON.stringify(v2));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(2);
    const s = r.state;
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(validateState(s)).toEqual([]);
    for (const k of [
      'packQueue',
      'collection',
      'currencies',
      'rng',
      'refines',
      'prismPerks',
      'achievements',
      'trophiesClaimed',
      'milestonesClaimed',
      'glint',
      'commissions',
      'choices',
      'wishlist',
    ] as const)
      expect(s[k], k).toEqual(v2[k]);
    const { vein, ...run2 } = v2.run as Record<string, unknown>;
    expect(s.run).toEqual({
      ...run2,
      // Schema 7: the hardpoint redesign's battery (openSeen from the run's depth).
      battery: {
        gatlingSpinS: 0,
        railgunInS: 0,
        ultCharge: [],
        ultTypes: [],
        ultLeftS: {},
        openSeen: (s.run.battery as { openSeen: number }).openSeen,
      },
      // Schema 4 renamed run.vein to run.volley (same timer, no charges).
      volley: { ...(vein as object), charges: 0 },
      // Schema 5: the Elemental tier counter and fresh realm rule state.
      packsOpened: { ...(run2.packsOpened as object), elemental: 0 },
      rules: { burnStacks: 0, burnDps: 0, carry: 0 },
    });
    expect(s.records).toEqual({ ...(v2.records as object), bestRunDust: 0 });
    expect(s.settings).toEqual({
      ...(v2.settings as object),
      automation: {
        foreman: true,
        quartermaster: true,
        autoChallenge: true,
        volley: true,
        autoRefine: true,
        autoRefineAt: 5,
      },
    });
    expect(s.stats).toEqual({
      ...(v2.stats as object),
      fusions: 0,
      colossiDefeated: 0,
      autoTurrets: 0,
      autoPacks: 0,
      volleysFired: 0,
      marksBought: 0,
      realmLodesBroken: 0,
      elementalPacksOpened: 0,
      seedsCollected: 0,
    });
  });

  it('fills the ring, battery and automation with the initial-state defaults', () => {
    const r = runMigrations(v2);
    if (!r.ok) throw new Error(r.error);
    const fresh = createInitialState({ now: 1 });
    expect(r.raw.emplacements).toEqual(fresh.emplacements);
    expect((r.raw.run as Record<string, unknown>).battery).toEqual({
      ...fresh.run.battery,
      // Slots open by run depth (schema 7): the save's run is already past depth 50.
      openSeen: 1,
    });
    expect((r.raw.settings as Record<string, unknown>).automation).toEqual(
      fresh.settings.automation,
    );
  });

  it('starts best-run tracking now on a save that has refined, from 0 on one that has not', () => {
    const lifetime = (v2.stats as { totalDustEarned: number }).totalDustEarned;
    const r = runMigrations(v2);
    if (!r.ok) throw new Error(r.error);
    expect(r.raw.colossus).toEqual({
      ...createInitialState({ now: 1 }).colossus,
      runDustStart: lifetime,
    });
    const fresh = runMigrations({ ...v2, refines: 0 });
    if (!fresh.ok) throw new Error(fresh.error);
    expect((fresh.raw.colossus as { runDustStart: number }).runDustStart).toBe(0);
  });

  it('a migrated v2 save plays: tick, bulk open, buy, refine records the best run', () => {
    const r = deserialize(JSON.stringify(v2));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => 1_700_005_000_000 });
    const before = store.state.value.currencies.dust;
    store.actions.tick(1);
    expect(store.state.value.currencies.dust).toBeGreaterThan(before);
    const bulk = store.actions.openBulk(store.state.value.packQueue.length);
    expect(bulk.results).toHaveLength(3);
    expect(bulk.fusions).toEqual([]);
    store.actions.buyPack('rough');
    const dustBefore = store.state.value.stats.totalDustEarned;
    store.actions.tick(10);
    const runDust =
      store.state.value.stats.totalDustEarned - store.state.value.colossus.runDustStart;
    expect(runDust).toBeGreaterThan(store.state.value.stats.totalDustEarned - dustBefore - 1);
    store.actions.refine();
    const s = store.state.value;
    expect(s.records.bestRunDust).toBeCloseTo(runDust, 6);
    expect(s.colossus.runDustStart).toBe(s.stats.totalDustEarned - (s.currencies.dust ?? 0));
    expect(validateState(s)).toEqual([]);
  });

  it('rejects broken Phase 2 fields', () => {
    const r = runMigrations(v2);
    if (!r.ok) throw new Error(r.error);
    const bad = structuredClone(r.raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    bad.emplacements.loadout[2] = 'cannon';
    bad.emplacements.unlocked = ['railgun', 'lancer'];
    bad.colossus.family = 'granite';
    bad.colossus.nextAt = 'soon';
    bad.run.battery.gatlingSpinS = -1;
    bad.settings.automation.foreman = 'yes';
    bad.records.bestRunDust = null;
    const errors = validateState(bad);
    for (const path of [
      'emplacements.loadout[2]',
      'emplacements.unlocked[1]',
      'colossus.family',
      'colossus.nextAt',
      'run.battery.gatlingSpinS',
      'settings.automation.foreman',
      'records.bestRunDust',
    ])
      expect(errors, path).toEqual(expect.arrayContaining([expect.stringContaining(path)]));
    bad.emplacements.loadout = [null];
    expect(validateState(bad)).toEqual(
      expect.arrayContaining([expect.stringContaining('emplacements.loadout')]),
    );
  });
});
