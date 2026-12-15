import { describe, expect, it } from 'vitest';
import { CONTENT, REALM_FAMILIES } from '@facet/content';
import { createStore, cycleScore, SCHEMA_VERSION } from '@facet/engine';
import { deserialize, serialize, validateState } from './index';
import { migrateV7toV8 } from './migrations';
import saveV7 from './fixtures/save-v7.json';

/**
 * Schema 7 save written by main at 75b5c1e: realmFixtureState(CONTENT, { state:
 * 'fire', sigils: ['water'], realmOwned: 0.6 }) with a cycle base of half the
 * Blaze score (83 at 5x weights, a re-entered realm), then 300 store ticks of 1 s,
 * serialized. Attuned to Fire, 12 of 20 Blaze owned, the Water Sigil earned.
 */
const v7 = saveV7 as unknown as Record<string, unknown>;
const T = (v7 as { lastSeen: number }).lastSeen;

describe('migration 7 -> 8 (120 gems per realm)', () => {
  it('loads with its Sigils, collection and realm intact; validates', () => {
    const r = deserialize(JSON.stringify(v7));
    if (!r.ok) throw new Error('load failed');
    const s = r.state;
    expect(SCHEMA_VERSION).toBe(8);
    expect(s.schemaVersion).toBe(8);
    expect(r.migratedFrom).toBe(7);
    expect(validateState(s)).toEqual([]);
    const old = v7 as { realm: Record<string, unknown>; collection: Record<string, unknown> };
    expect(s.realm.sigils).toEqual(['water']);
    expect(s.realm.sigilsPaid).toEqual(['water']);
    expect(s.realm.current).toBe('fire');
    expect(s.realm.essence).toBe(old.realm.essence);
    expect(s.realm.cyclePrisms).toBe(old.realm.cyclePrisms);
    expect(s.collection).toEqual(old.collection);
  });

  it('rescales the cycle score base from 5x to 1x weights, keeping cycle progress', () => {
    expect((v7 as { realm: { cycleScoreBase: number } }).realm.cycleScoreBase).toBe(83);
    const raw = migrateV7toV8(v7) as { realm: { cycleScoreBase: number } };
    expect(raw.realm.cycleScoreBase).toBeCloseTo(83 / 5);
    const r = deserialize(JSON.stringify(v7));
    if (!r.ok) throw new Error('load failed');
    // Blaze owned at 1x weights minus the rescaled base: positive, a fifth of the v7 value.
    expect(cycleScore(r.state, CONTENT)).toBeGreaterThan(0);
  });

  it('a save without realm data passes through', () => {
    expect(migrateV7toV8({ schemaVersion: 7 })).toEqual({ schemaVersion: 7 });
  });

  it('plays on: the Water Sigil stays though Water Treasury is not complete; round-trips', () => {
    const r = deserialize(JSON.stringify(v7));
    if (!r.ok) throw new Error('load failed');
    const store = createStore({ content: CONTENT, initial: r.state, now: () => T });
    let sigils = 0;
    store.events.on('sigil.earned', () => sigils++);
    for (let i = 0; i < 60; i++) store.actions.tick(1);
    const s = store.state.value;
    expect(sigils).toBe(0);
    expect(s.realm.sigils).toEqual(['water']);
    expect(store.derived.realm.value.rules.flow).toBeGreaterThan(0);
    // Water owns only Torrent (20 of 120): its Treasury is open.
    const water = store.derived.realm.value.gates.find((g) => g.id === 'water')!;
    expect(water).toMatchObject({ sigil: true, owned: 20, total: 120 });
    expect(water.families).toEqual(REALM_FAMILIES.water);
    const again = deserialize(serialize(s));
    expect(again.ok && again.state.realm).toEqual(s.realm);
  });
});
