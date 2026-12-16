import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { completedSets, createStore, fragmentStatus, SCHEMA_VERSION } from '@facet/engine';
import { deserialize, serialize, validateState } from './index';
import { migrateV8toV9 } from './migrations';
import saveV8 from './fixtures/save-v8.json';

/**
 * Schema 8 save written by main at a1df0c5: seed 11, every Ember gem and the Tide
 * Commons owned (Ember Commons, Rares, Complete and Tide Commons: 6 fragments),
 * one Colossus defeated, 120 store ticks of 1 s, serialized.
 */
const v8 = saveV8 as unknown as Record<string, unknown>;

describe('migration 8 -> 9 (boosters from fragments)', () => {
  it('adds an empty boosters state and validates; the collection is untouched', () => {
    const r = deserialize(JSON.stringify(v8));
    if (!r.ok) throw new Error('load failed');
    const s = r.state;
    expect(SCHEMA_VERSION).toBe(9);
    expect(s.schemaVersion).toBe(9);
    expect(r.migratedFrom).toBe(8);
    expect(validateState(s)).toEqual([]);
    expect(s.boosters).toEqual({
      dropFragments: 0,
      owned: [],
      offer: null,
      sinceLegendary: 0,
      colossiPaid: 0,
      bossDepthPaid: 0,
    });
    expect(s.collection).toEqual((v8 as { collection: unknown }).collection);
  });

  it('old sets and Colossus defeats pay their fragments on the first tick, and deal a booster', () => {
    const r = deserialize(JSON.stringify(v8));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => 0 });
    store.actions.tick(0.1);
    const s = store.state.value;
    const st = fragmentStatus(s, CONTENT, completedSets(s, CONTENT));
    expect(st.fromSets).toBe(6);
    expect(st.fromDrops).toBe(1);
    expect(s.boosters.offer).not.toBeNull();
    store.actions.chooseBooster(0);
    const again = deserialize(serialize(store.state.value));
    if (!again.ok) throw new Error('round trip failed');
    expect(again.state.boosters.owned).toHaveLength(1);
  });

  it('keeps a boosters object that is already there', () => {
    const b = {
      dropFragments: 3,
      owned: [],
      offer: null,
      sinceLegendary: 1,
      colossiPaid: 2,
      bossDepthPaid: 50,
    };
    expect(migrateV8toV9({ schemaVersion: 8, boosters: b }).boosters).toBe(b);
  });
});
