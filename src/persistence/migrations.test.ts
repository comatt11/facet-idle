import { describe, expect, it } from 'vitest';
import { createInitialState, SCHEMA_VERSION } from '@facet/engine';
import type { Migration } from './index';
import { MIGRATIONS, runMigrations } from './index';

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
