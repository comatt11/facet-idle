import { describe, expect, it } from 'vitest';
import { createInitialState } from '@facet/engine';
import { deserialize, runMigrations, serialize, validateState } from './index';

/** A schema 5 save: today's state without realm.bossWins. */
function v5Save(patch: { current?: string | null; depth?: number } = {}): Record<string, unknown> {
  const s = JSON.parse(serialize(createInitialState())) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  s.schemaVersion = 5;
  delete s.realm.bossWins;
  if (patch.current !== undefined) s.realm.current = patch.current;
  if (patch.depth !== undefined) s.run.lode.depth = patch.depth;
  return s;
}

describe('migration 5 -> 6 (realm boss wins)', () => {
  it('adds an empty realm.bossWins on the surface', () => {
    const r = deserialize(JSON.stringify(v5Save()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(5);
    expect(r.state.realm.bossWins).toEqual([]);
    expect(validateState(r.state)).toEqual([]);
  });

  it('counts a run already past the attuned realm boss as a win', () => {
    const past = runMigrations(v5Save({ current: 'fire', depth: 24 }));
    const before = runMigrations(v5Save({ current: 'fire', depth: 4 }));
    expect(past.ok && (past.raw.realm as { bossWins: string[] }).bossWins).toEqual(['fire']);
    expect(before.ok && (before.raw.realm as { bossWins: string[] }).bossWins).toEqual([]);
  });

  it('rejects an unknown realm in bossWins', () => {
    const s = createInitialState();
    const bad = JSON.parse(serialize(s)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    bad.realm.bossWins = ['lava'];
    expect(validateState(bad)).toEqual(
      expect.arrayContaining([expect.stringContaining('realm.bossWins[0]')]),
    );
  });
});
