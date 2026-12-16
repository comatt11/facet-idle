import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  createInitialState,
  createStore,
  fixtureRealmContent,
  REALM_FIXTURE_STATES,
  realmFixtureState,
  SCHEMA_VERSION,
} from '@facet/engine';
import { deserialize, runMigrations, serialize, validateState } from './index';
import saveV4 from './fixtures/save-v4.json';

describe('migration 4 -> 5 (Elemental Realms)', () => {
  // A real schema 4 save: main@4ca39bc, balance player model, seed 5, 8 h:
  // 20/20 surface sets, 15 Refines, depth record 530.
  const v4 = saveV4 as unknown as Record<string, unknown>;

  it('loads a real v4 save: migrates, validates and keeps every v4 value', () => {
    const r = deserialize(JSON.stringify(v4));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(4);
    const s = r.state;
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(9);
    expect(validateState(s)).toEqual([]);
    for (const k of [
      'packQueue',
      'collection',
      'currencies',
      'rng',
      'refines',
      'records',
      'prismPerks',
      'achievements',
      'glint',
      'commissions',
      'choices',
      'colossus',
      'sockets',
    ] as const)
      expect(s[k], k).toEqual(v4[k]);
    // emplacements, armory and run.battery move to schema 7 types: migrations-v7.test.ts.
    expect(s.realm).toEqual(createInitialState({ now: 1 }).realm);
    expect(s.pity).toEqual({ ...(v4.pity as object), elemental: 0 });
    const { battery: _b, ...run4 } = v4.run as Record<string, unknown>;
    void _b;
    const { battery: _now, ...runNow } = s.run;
    void _now;
    expect(runNow).toEqual({
      ...run4,
      packsOpened: { ...(run4.packsOpened as object), elemental: 0 },
      rules: { burnStacks: 0, burnDps: 0, carry: 0 },
    });
    const settings4 = v4.settings as { automation: object };
    expect(s.settings).toEqual({
      ...settings4,
      automation: { ...settings4.automation, autoRefine: true, autoRefineAt: 5 },
    });
    expect(s.stats).toEqual({
      ...(v4.stats as object),
      realmLodesBroken: 0,
      elementalPacksOpened: 0,
      seedsCollected: 0,
    });
  });

  it('a migrated v4 save plays and round-trips; the realm segment is open at 20/20', () => {
    const r = deserialize(JSON.stringify(v4));
    if (!r.ok) throw new Error('load failed');
    // The save's 4.9e50 Dust swallows 30 s of income in float precision once the old
    // x2-per-set boosters are gone (schema 9): start from zero so the gain shows.
    const initial = { ...r.state, currencies: { ...r.state.currencies, dust: 0 } };
    const store = createStore({ content: CONTENT, initial, now: () => r.state.lastSeen });
    const dust = store.state.value.currencies.dust;
    store.actions.tick(30);
    expect(store.state.value.currencies.dust).toBeGreaterThan(dust);
    expect(store.derived.realm.value.surfaceSets).toBe(20);
    expect(store.derived.realm.value.current).toBe(null);
    expect(validateState(store.state.value)).toEqual([]);
    const again = deserialize(serialize(store.state.value));
    expect(again.ok).toBe(true);
  });

  it('every realm fixture validates', () => {
    const content = fixtureRealmContent(CONTENT);
    for (const state of REALM_FIXTURE_STATES)
      expect(validateState(realmFixtureState(content, { state })), state).toEqual([]);
  });

  it('rejects broken schema 5 fields', () => {
    const r = runMigrations(v4);
    if (!r.ok) throw new Error(r.error);
    const bad = structuredClone(r.raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    bad.realm.current = 'lava';
    bad.realm.essence = -1;
    bad.realm.sigils = ['fire', 'mud'];
    bad.realm.seeds = [{}];
    bad.run.rules.burnStacks = 'x';
    bad.settings.automation.autoRefine = 'yes';
    bad.stats.seedsCollected = null;
    const errors = validateState(bad);
    for (const path of [
      'realm.current',
      'realm.essence',
      'realm.sigils[1]',
      'realm.seeds[0]',
      'run.rules.burnStacks',
      'settings.automation.autoRefine',
      'stats.seedsCollected',
    ])
      expect(errors, path).toEqual(expect.arrayContaining([expect.stringContaining(path)]));
  });
});
