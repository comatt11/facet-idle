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
    expect(s.schemaVersion).toBe(2);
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
