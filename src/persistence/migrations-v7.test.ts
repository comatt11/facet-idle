import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createStore, SCHEMA_VERSION } from '@facet/engine';
import { deserialize, serialize, validateState } from './index';
import { migrateV6toV7 } from './migrations';
import saveV4 from './fixtures/save-v4.json';

describe('migration 6 -> 7 (hardpoint redesign)', () => {
  // The real schema 4 save (seed 5, 8 h, full Mark V ring at depth 522) through 5 and 6.
  const v4 = saveV4 as unknown as Record<string, unknown>;

  it('maps every old type to the new type in its row: loadout, unlocks, Marks, veterancy', () => {
    const r = deserialize(JSON.stringify(v4));
    if (!r.ok) throw new Error('load failed');
    const s = r.state;
    expect(SCHEMA_VERSION).toBe(7);
    expect(s.schemaVersion).toBe(7);
    expect(validateState(s)).toEqual([]);
    // mortar, resonator, gatling, lancer, prism-lance, gatling
    expect(s.emplacements.loadout).toEqual([
      'orbital',
      'beacon',
      'gatling',
      'railgun',
      'tesla',
      'gatling',
    ]);
    expect([...s.emplacements.unlocked].sort()).toEqual(
      ['beacon', 'gatling', 'orbital', 'railgun', 'smelter', 'tesla'].sort(),
    );
    // lancer 5, gatling 5, mortar 5, prospector 3, resonator 5, prism-lance 5
    expect(s.armory.marks).toEqual({
      gatling: 5,
      railgun: 5,
      orbital: 5,
      smelter: 3,
      beacon: 5,
      tesla: 5,
    });
    expect(s.run.battery).toEqual({
      gatlingSpinS: 0,
      railgunInS: 0,
      ultCharge: [],
      ultTypes: [],
      ultLeftS: {},
      // Depth 522: all six slots already open, so no hardpoint.open on load.
      openSeen: 6,
      vetLodes: [128, 128, 128, 128, 128, 128],
      vetTypes: ['orbital', 'beacon', 'gatling', 'railgun', 'tesla', 'gatling'],
      vetBroken: 3796,
    });
  });

  it('plays, charges ults and round-trips', () => {
    const r = deserialize(JSON.stringify(v4));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => r.state.lastSeen });
    let opened = 0;
    store.events.on('hardpoint.open', () => opened++);
    store.actions.tick(60);
    expect(opened).toBe(0);
    const v = store.derived.emplacements.value;
    expect(v.openCount).toBe(6);
    // Mark III+ charges 25% faster: 60 s of 675 s; Beacon neighbours (slots 0 and 2) x1.5 more at Mark V.
    expect(v.hardpoints[3]!.ultCharge).toBeCloseTo(60 / 675, 6);
    expect(v.hardpoints[0]!.ultCharge).toBeGreaterThan(v.hardpoints[3]!.ultCharge);
    const again = deserialize(serialize(store.state.value));
    expect(again.ok && again.migratedFrom).toBe(null);
  });

  it('unknown old types become empty slots; a missing battery is rebuilt', () => {
    const out = migrateV6toV7({
      emplacements: {
        loadout: ['cannon', 'lancer', null, 'mortar', null, null, 'resonator'],
        unlocked: ['x'],
      },
      armory: { marks: { lancer: 2, mortar: 9.5 } },
      run: { lode: { depth: 120 } },
    });
    expect(out.emplacements).toEqual({
      loadout: [null, 'railgun', null, 'orbital', null, null, 'beacon'],
      unlocked: ['gatling', 'railgun'],
    });
    expect((out.armory as { marks: Record<string, number> }).marks).toMatchObject({
      railgun: 2,
      orbital: 1,
    });
    expect((out.run as { battery: { openSeen: number } }).battery.openSeen).toBe(2);
  });
});
