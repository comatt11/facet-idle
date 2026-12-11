import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { computeMods } from './mods';
import { baseIncome } from './economy';
import { incomeBreakdown } from './income';
import { lodeDps } from './systems/lode';
import { createInitialState, createStore, ECONOMY } from './index';

type State = ReturnType<typeof createInitialState>;

const ownSet = (s: State, setId: string) => {
  const set = CONTENT.sets.find((x) => x.id === setId)!;
  const c = set.condition;
  for (const g of CONTENT.gems) {
    const inSet =
      c.kind === 'familyRarity'
        ? g.family === c.family && g.rarity === c.rarity
        : c.kind === 'family'
          ? g.family === c.family
          : false;
    if (inSet)
      s.collection[g.id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
  }
};

const fresh = (patch: (s: State) => void = () => {}) => {
  const s = createInitialState({ now: 0, seed: 3 });
  s.run.mines = 10;
  patch(s);
  return s;
};

describe('booster cards', () => {
  it('one card per completed set, x10 turret output each', () => {
    const none = computeMods(fresh(), CONTENT);
    expect(none.boosters).toBe(0);
    expect(none.turretBoost).toBe(1);

    // Ember Complete also completes Ember Commons and Ember Rares: 3 sets, 3 cards.
    const s = fresh((x) => ownSet(x, 'ember-complete'));
    const m = computeMods(s, CONTENT);
    expect(m.boosters).toBe(3);
    expect(m.turretBoost).toBe(ECONOMY.turretBoostPerSet ** 3);
    expect(ECONOMY.turretBoostPerSet).toBe(10);
  });

  it('multiplies Dust and lode damage, and shows as its own Power factor', () => {
    const plain = fresh((x) => {
      // Same collection size outside any set, so only the cards differ.
      for (const g of CONTENT.gems.filter((g) => g.family === 'tide').slice(0, 1))
        x.collection[g.id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
    });
    const one = fresh((x) => ownSet(x, 'ember-commons'));
    const mp = computeMods(plain, CONTENT);
    const m1 = computeMods(one, CONTENT);
    const ratio =
      baseIncome(one, CONTENT, m1) / baseIncome(one, CONTENT, { ...m1, turretBoost: 1 });
    expect(ratio).toBeCloseTo(10);
    expect(
      lodeDps(one, CONTENT, m1) / lodeDps(one, CONTENT, { ...m1, turretBoost: 1 }),
    ).toBeCloseTo(10);
    const b = incomeBreakdown(one, CONTENT, m1);
    expect(b.factors.find((f) => f.id === 'boosters')?.value).toBe(10);
    expect(b.factors.some((f) => f.id === 'other')).toBe(false);
    expect(
      incomeBreakdown(plain, CONTENT, mp).factors.find((f) => f.id === 'boosters')?.value,
    ).toBe(1);
  });

  it('a loaded save with complete sets has its cards at once (no migration needed)', () => {
    const initial = fresh((x) => {
      ownSet(x, 'ember-complete');
      ownSet(x, 'tide-commons');
    });
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    expect(computeMods(store.state.value, CONTENT).boosters).toBe(4);
  });

  it('cards survive Refine', () => {
    const initial = fresh((x) => {
      ownSet(x, 'ember-complete');
      x.prismsEarnedFromScore = 0;
    });
    // Enough score to Refine: own most of the catalog.
    for (const g of CONTENT.gems.slice(0, 90))
      initial.collection[g.id] = {
        stars: 5,
        overflow: 0,
        firstFound: 0,
        seen: true,
        radiant: false,
      };
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    const before = computeMods(store.state.value, CONTENT).boosters;
    expect(before).toBeGreaterThanOrEqual(3);
    store.actions.refine();
    expect(store.state.value.refines).toBe(1);
    expect(computeMods(store.state.value, CONTENT).boosters).toBe(before);
  });
});
