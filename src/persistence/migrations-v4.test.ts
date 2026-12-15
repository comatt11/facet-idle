import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  createInitialState,
  createStore,
  SCHEMA_VERSION,
  TURRET_FIXTURE_PRESETS,
  turretFixtureState,
  VOLLEY_FIXTURE_PHASES,
} from '@facet/engine';
import { deserialize, runMigrations, serialize, validateState } from './index';
import saveV3 from './fixtures/save-v3.json';

describe('migration 3 -> 4 (turret expansion)', () => {
  // A real schema 3 save: main@49612ce, balance player model, seed 5, 2.6 h then
  // on to the next Overcharge burst: 4 Refines, depth record 88, a full ring,
  // mid-Overcharge (run.vein.activeForS = 5).
  const v3 = saveV3 as unknown as Record<string, unknown>;

  it('loads a real v3 save: migrates, validates and keeps every v3 value', () => {
    const r = deserialize(JSON.stringify(v3));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(3);
    const s = r.state;
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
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
    ] as const)
      expect(s[k], k).toEqual(v3[k]);
    // Schema 7 (hardpoint redesign): each old type became the new type in its row.
    const v7: Record<string, string> = {
      lancer: 'railgun',
      gatling: 'gatling',
      mortar: 'orbital',
      prospector: 'smelter',
      resonator: 'beacon',
      'prism-lance': 'tesla',
    };
    const emp3 = v3.emplacements as { loadout: (string | null)[]; unlocked: string[] };
    expect(s.emplacements.loadout).toEqual(emp3.loadout.map((t) => (t ? v7[t] : null)));
    expect([...s.emplacements.unlocked].sort()).toEqual(emp3.unlocked.map((t) => v7[t]).sort());
    const { vein, battery: _battery, ...run3 } = v3.run as Record<string, unknown>;
    void _battery;
    const { battery, ...runNow } = s.run;
    expect(battery).toMatchObject({ gatlingSpinS: 0, railgunInS: 0, ultCharge: [], ultLeftS: {} });
    expect(runNow).toEqual({
      ...run3,
      volley: { ...(vein as object), charges: 0 },
      // Schema 5 (Elemental Realms) additions.
      packsOpened: { ...(run3.packsOpened as object), elemental: 0 },
      rules: { burnStacks: 0, burnDps: 0, carry: 0 },
    });
    expect(s.settings).toEqual({
      ...(v3.settings as object),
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
      ...(v3.stats as object),
      volleysFired: 0,
      marksBought: 0,
      realmLodesBroken: 0,
      elementalPacksOpened: 0,
      seedsCollected: 0,
    });
  });

  it('keeps a save mid-Overcharge mid-Volley', () => {
    const r = runMigrations(v3);
    if (!r.ok) throw new Error(r.error);
    expect((r.raw.run as Record<string, unknown>).volley).toEqual({
      nextInS: 60,
      activeForS: 5,
      charges: 0,
    });
    expect('vein' in (r.raw.run as object)).toBe(false);
  });

  it('opens the sockets whose unlock the save already meets, Marks at I', () => {
    const r = runMigrations(v3);
    if (!r.ok) throw new Error(r.error);
    // Depth record 88 (>= 20, < 100) and 4 Refines (>= 2).
    expect(r.raw.sockets).toEqual({
      gems: [null, null, null],
      open: [true, true, false],
      rewarded: [],
    });
    expect(r.raw.armory).toEqual(createInitialState({ now: 1 }).armory);
    const deep = runMigrations({
      ...v3,
      refines: 0,
      records: { ...(v3.records as object), bestDepth: 100 },
    });
    if (!deep.ok) throw new Error(deep.error);
    expect((deep.raw.sockets as { open: boolean[] }).open).toEqual([true, false, true]);
    const fresh = runMigrations({
      ...v3,
      refines: 1,
      records: { ...(v3.records as object), bestDepth: 19 },
    });
    if (!fresh.ok) throw new Error(fresh.error);
    expect(fresh.raw.sockets).toEqual(createInitialState({ now: 1 }).sockets);
  });

  it('a migrated v3 save: the sockets system agrees with the migration and accepts a gem', () => {
    const r = deserialize(JSON.stringify(v3));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => r.state.lastSeen });
    const opened: unknown[] = [];
    store.events.on('socket.open', (p) => opened.push(p));
    store.actions.tick(1);
    expect(opened).toEqual([]);
    expect(store.state.value.sockets.open).toEqual([true, true, false]);
    const owned = CONTENT.gems.find((g) => g.family !== null && g.id in r.state.collection)!;
    store.actions.setSocket(1, owned.id);
    expect(store.state.value.sockets.gems).toEqual([null, owned.id, null]);
    expect(store.state.value.sockets.rewarded).toEqual([owned.family]);
    expect(() => store.actions.setSocket(2, owned.id)).toThrow(/closed/);
  });

  it('a migrated v3 save plays: the Volley burst runs out, the meter refills', () => {
    const r = deserialize(JSON.stringify(v3));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => 1_765_200_000_000 });
    expect(store.derived.battery.value.volley).toMatchObject({ owned: true, active: true });
    const burst = store.derived.incomePerSecond.value;
    store.actions.tick(5);
    expect(store.state.value.run.volley.activeForS).toBe(0);
    expect(store.derived.incomePerSecond.value).toBeCloseTo(burst / 10, 6);
    store.actions.tick(60);
    expect(store.state.value.run.volley.activeForS).toBe(5);
    expect(store.state.value.stats.volleysFired).toBe(1);
    expect(validateState(store.state.value)).toEqual([]);
    // Round trip.
    const again = deserialize(serialize(store.state.value));
    expect(again.ok).toBe(true);
  });

  it('every turret fixture validates', () => {
    for (const preset of TURRET_FIXTURE_PRESETS)
      for (const volley of VOLLEY_FIXTURE_PHASES)
        expect(validateState(turretFixtureState(CONTENT, { preset, volley })), preset).toEqual([]);
  });

  it('rejects broken schema 4 fields', () => {
    const r = runMigrations(v3);
    if (!r.ok) throw new Error(r.error);
    const bad = structuredClone(r.raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    bad.sockets.gems = [null, 3, null];
    bad.sockets.open = [true];
    bad.sockets.rewarded = ['granite'];
    bad.armory.marks.railgun = 6;
    bad.armory.marks.gatling = 1.5;
    bad.run.volley.charges = -1;
    bad.settings.automation.volley = 'on';
    bad.stats.volleysFired = null;
    const errors = validateState(bad);
    for (const path of [
      'sockets.gems[1]',
      'sockets.open',
      'sockets.rewarded[0]',
      'armory.marks.railgun',
      'armory.marks.gatling',
      'run.volley.charges',
      'settings.automation.volley',
      'stats.volleysFired',
    ])
      expect(errors, path).toEqual(expect.arrayContaining([expect.stringContaining(path)]));
    delete bad.run.volley;
    expect(validateState(bad)).toEqual(
      expect.arrayContaining([expect.stringContaining('run.volley')]),
    );
  });
});
