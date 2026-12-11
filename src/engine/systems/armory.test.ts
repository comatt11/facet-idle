import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId } from '@facet/content';
import { CONTENT, EMPLACEMENT_TYPES, MARK_COSTS } from '@facet/content';
import { ActionError } from '../errors';
import { computeMods } from '../mods';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import { MARK_TUNING, markCost, markedEffect, markedUlt, markOf, markScale } from './armory';
import { bestDustTier } from './lode';

const T0 = 1_700_000_000_000;
const MARKS = [1, 2, 3, 4, 5] as const;
type Ring = (EmplacementTypeId | null)[];

function ringState(
  loadout: Ring,
  marks: Partial<Record<EmplacementTypeId, number>> = {},
  patch: (s: GameState) => void = () => {},
): GameState {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  s.run.lode = { ...s.run.lode, depth: 301 };
  const l = [...loadout];
  while (l.length < 6) l.push(null);
  s.emplacements = { loadout: l, unlocked: [...EMPLACEMENT_TYPES] };
  s.armory = { marks: { ...s.armory.marks, ...marks } };
  patch(s);
  return s;
}

const dmg = (
  loadout: Ring,
  marks: Partial<Record<EmplacementTypeId, number>> = {},
  patch?: (s: GameState) => void,
) => computeMods(ringState(loadout, marks, patch), CONTENT).damage;

const def = (type: EmplacementTypeId) => CONTENT.emplacements.find((e) => e.id === type)!;
const scale = (type: EmplacementTypeId, mark: number) => 1 + def(type).marks.perMark * (mark - 1);

describe('Mark scale and costs', () => {
  it('Mark I is x1, Mark V is 1 + 4 steps; costs follow MARK_COSTS', () => {
    const def = CONTENT.emplacements[0]!;
    expect(markScale(def, 1)).toBe(1);
    expect(markScale(def, 5)).toBeCloseTo(1 + 4 * def.marks.perMark, 12);
    expect([1, 2, 3, 4, 5, 6].map(markCost)).toEqual([null, ...MARK_COSTS.slice(2), null]);
  });

  it('Mark III charges every ult 25% faster', () => {
    for (const def of CONTENT.emplacements) {
      expect(markedUlt(def, 2).chargeS).toBe(def.ult.chargeS);
      expect(markedUlt(def, 3).chargeS).toBeCloseTo(def.ult.chargeS * MARK_TUNING.chargeMult, 9);
    }
  });
});

describe('Mark I is the content', () => {
  it('passives and ults at Mark I equal the content numbers', () => {
    for (const def of CONTENT.emplacements) {
      expect(markedEffect(def, 1)).toEqual(def.effect);
      expect(markedUlt(def, 1)).toEqual(def.ult);
    }
  });
});

describe('per type per Mark', () => {
  it.each(MARKS)('Gatling Mark %i: x2 to x4 bonus parts scale', (mark) => {
    const k = scale('gatling', mark);
    const rest = dmg(['gatling'], { gatling: mark }, (x) => (x.run.battery.gatlingSpinS = 0));
    expect(rest.mult).toBeCloseTo(1 + 1 * k, 9);
    const full = dmg(['gatling'], { gatling: mark }, (x) => (x.run.battery.gatlingSpinS = 20));
    expect(full.mult).toBeCloseTo(1 + 3 * k, 9);
    const u = markedUlt(def('gatling'), mark).effect;
    expect(u).toMatchObject({ durationS: mark >= 5 ? 25 : 15, damageMult: 1 + 39 * k });
  });

  it.each(MARKS)('Orbital, Smelter, Tesla Coil Mark %i', (mark) => {
    const d = dmg(
      ['orbital', 'smelter', 'tesla'],
      { orbital: mark, smelter: mark, tesla: mark },
      (x) => {
        x.run.mines = 100;
      },
    );
    expect(d.bossMult).toBeCloseTo(1 + 2 * scale('orbital', mark), 9);
    expect(d.coreDustMult).toBeCloseTo(1 + 2 * scale('smelter', mark), 9);
    expect(d.shardMult).toBeCloseTo(1 + 1 * scale('smelter', mark), 9);
    expect(d.mult).toBeCloseTo(1 + 0.01 * 100 * scale('tesla', mark), 9);
  });

  it('Mark V ult upgrades', () => {
    const v = (t: EmplacementTypeId) => markedUlt(def(t), 5).effect;
    expect(v('railgun')).toMatchObject({ depths: 15 });
    expect(v('orbital')).toMatchObject({ colossusHpShare: 0.35 });
    expect(v('smelter')).toMatchObject({ durationS: 90 });
    expect(v('beacon')).toMatchObject({ fill: 1 });
    expect(v('tesla')).toMatchObject({ damageMult: 1 + 19 * scale('tesla', 5) });
  });
});

describe('buyMark', () => {
  function storeWith(patch: (s: GameState) => void) {
    const s = ringState([], {}, patch);
    const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
    const bought: unknown[] = [];
    const granted: unknown[] = [];
    store.events.on('mark.bought', (p) => bought.push(p));
    store.events.on('pack.granted', (p) => granted.push(p));
    return { store, bought, granted };
  }

  it('pays Shards, counts stats, emits mark.bought; III pays a sealed pack and V a Key, once', () => {
    const total = MARK_COSTS.reduce((a, b) => a + b, 0);
    const { store, bought, granted } = storeWith((s) => {
      s.currencies.shards = total + 7;
      s.currencies.keys = 0;
    });
    const queue0 = store.state.value.packQueue.length;
    for (let m = 2; m <= 5; m++) store.actions.buyMark('orbital');
    const s = store.state.value;
    expect(s.currencies.shards).toBe(7);
    expect(markOf(s, 'orbital')).toBe(5);
    expect(s.stats.marksBought).toBe(4);
    expect(s.currencies.keys).toBe(1);
    expect(s.packQueue.length).toBe(queue0 + 1);
    const pack = s.packQueue[s.packQueue.length - 1]!;
    expect(pack.source).toBe('armory');
    expect(pack.seal).not.toBeNull();
    expect(pack.tier).toBe(bestDustTier(s, CONTENT));
    expect(granted).toEqual([{ packs: [pack] }]);
    expect(bought.map((b) => (b as { mark: number }).mark)).toEqual([2, 3, 4, 5]);
    expect(bought[0]).toEqual({ type: 'orbital', mark: 2, reward: { packs: [], keys: 0 } });
    expect(bought[1]).toEqual({ type: 'orbital', mark: 3, reward: { packs: [pack], keys: 0 } });
    expect(bought[3]).toEqual({ type: 'orbital', mark: 5, reward: { packs: [], keys: 1 } });
    expect(store.derived.armory.value.totalMarks).toBe(4);
    // Past Mark V: nothing more.
    expect(() => store.actions.buyMark('orbital')).toThrow(ActionError);
    expect(store.state.value.currencies.keys).toBe(1);
  });

  it('refuses short Shards, locked and unknown types without changing state', () => {
    const { store, bought } = storeWith((s) => {
      s.currencies.shards = MARK_COSTS[2]! - 1;
      s.emplacements = { ...s.emplacements, unlocked: ['railgun'] };
    });
    const before = store.state.value;
    expect(() => store.actions.buyMark('railgun')).toThrow(new RegExp(String(MARK_COSTS[2])));
    expect(() => store.actions.buyMark('beacon')).toThrow(/not unlocked/);
    expect(() => store.actions.buyMark('nope' as EmplacementTypeId)).toThrow(/unknown/);
    expect(store.state.value).toBe(before);
    expect(bought).toEqual([]);
  });

  it('Marks survive Refine; the rewards do not pay again', () => {
    const { store } = storeWith((s) => {
      s.currencies.shards = MARK_COSTS[2]! + MARK_COSTS[3]!;
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: 0, seen: true, radiant: false };
    });
    store.actions.buyMark('railgun');
    store.actions.buyMark('railgun');
    const armoryPacks = () =>
      store.state.value.packQueue.filter((p) => p.source === 'armory').length;
    expect(armoryPacks()).toBe(1);
    const refines = store.state.value.refines;
    store.actions.refine();
    expect(store.state.value.refines).toBe(refines + 1);
    expect(markOf(store.state.value, 'railgun')).toBe(3);
    expect(store.state.value.stats.marksBought).toBe(2);
    expect(store.derived.armory.value.types.find((t) => t.id === 'railgun')?.nextCost).toBe(
      MARK_COSTS[4],
    );
  });
});
