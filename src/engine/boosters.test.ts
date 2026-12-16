import { describe, expect, it } from 'vitest';
import type { BoosterEffectId, BoosterRarity } from '@facet/content';
import {
  BOOSTER_EFFECTS,
  BOOSTER_FRAGMENT_COST,
  BOOSTER_LEGENDARY_PITY,
  BOOSTER_OFFER_SIZE,
  CONTENT,
  LODE_TUNING,
  SET_FRAGMENTS,
} from '@facet/content';
import { computeMods } from './mods';
import { baseIncome, completedSets, packCost } from './economy';
import { fragmentStatus } from './boosters';
import { incomeBreakdown } from './income';
import { createRng, seedState } from './rng';
import { effectsAt, rollBoosterOffer } from './systems/boosters';
import { colossusDps } from './systems/colossus';
import { lodeDps } from './systems/lode';
import { createInitialState, createStore, ECONOMY } from './index';
import type { OwnedBooster } from './types';

type State = ReturnType<typeof createInitialState>;

const own = (s: State, id: string) =>
  (s.collection[id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false });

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
    if (inSet) own(s, g.id);
  }
};

const fresh = (patch: (s: State) => void = () => {}) => {
  const s = createInitialState({ now: 0, seed: 3 });
  s.run.mines = 10;
  patch(s);
  return s;
};

const withBoosters = (owned: OwnedBooster[]) =>
  fresh((x) => {
    x.boosters = { ...x.boosters, owned };
  });

const b = (effect: BoosterEffectId, rarity: BoosterRarity = 'rare'): OwnedBooster => ({
  effect,
  rarity,
});

describe('booster fragments', () => {
  it('completed sets pay fragments by size; drops add', () => {
    // Ember Complete also completes Ember Commons and Ember Rares: 1 + 1 + 3.
    const s = fresh((x) => ownSet(x, 'ember-complete'));
    const sets = completedSets(s, CONTENT);
    const st = fragmentStatus(s, CONTENT, sets);
    expect(st.fromSets).toBe(SET_FRAGMENTS.familyRarity * 2 + SET_FRAGMENTS.family);
    expect(st.fromSets).toBe(5);
    expect(st.queued).toBe(1);
    s.boosters.dropFragments = 7;
    const st2 = fragmentStatus(s, CONTENT, sets);
    expect(st2.total).toBe(12);
    expect(st2.queued).toBe(2);
    expect(st2.progress).toBe(2);
  });

  it('a store deals one offer at a time; keeping one deals the next', () => {
    const initial = fresh((x) => {
      ownSet(x, 'ember-complete');
      x.boosters.dropFragments = BOOSTER_FRAGMENT_COST;
    });
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    store.actions.tick(0.1);
    const o = store.state.value.boosters.offer;
    expect(o).not.toBeNull();
    expect(o!.effects).toHaveLength(BOOSTER_OFFER_SIZE);
    expect(new Set(o!.effects).size).toBe(BOOSTER_OFFER_SIZE);
    store.actions.chooseBooster(1);
    const s1 = store.state.value.boosters;
    expect(s1.owned).toEqual([{ effect: o!.effects[1], rarity: o!.rarity }]);
    expect(s1.offer).not.toBeNull();
    store.actions.chooseBooster(0);
    expect(store.state.value.boosters.owned).toHaveLength(2);
    expect(store.state.value.boosters.offer).toBeNull();
    expect(() => store.actions.chooseBooster(0)).toThrow();
  });

  it('boosters survive Refine', () => {
    const initial = fresh((x) => {
      x.boosters.owned = [b('overdrive'), b('haggler', 'epic')];
      for (const g of CONTENT.gems.slice(0, 90))
        x.collection[g.id] = { stars: 5, overflow: 0, firstFound: 0, seen: true, radiant: false };
    });
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    store.actions.refine();
    expect(store.state.value.refines).toBe(1);
    expect(computeMods(store.state.value, CONTENT).boosters).toBeGreaterThanOrEqual(2);
  });

  it('a Colossus defeat pays one fragment', () => {
    const initial = fresh();
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    const s = structuredClone(store.state.value);
    s.stats.colossiDefeated = 2;
    store.actions.replaceState(s);
    store.actions.tick(0.1);
    expect(store.state.value.boosters.dropFragments).toBe(2);
    expect(store.state.value.boosters.colossiPaid).toBe(2);
  });

  it('the first win over each depth-50 boss pays one fragment, once', () => {
    const initial = fresh((x) => {
      x.records.bossDepths = [10, 20, 50, 60, 100, 110];
    });
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    store.actions.tick(0.1);
    expect(store.state.value.boosters.dropFragments).toBe(2);
    expect(store.state.value.boosters.bossDepthPaid).toBe(100);
    store.actions.tick(0.1);
    expect(store.state.value.boosters.dropFragments).toBe(2);
  });

  it("stack limits: Deep Pockets +3, Lucky Star +30, Collector's Eye below x2", () => {
    const many = (e: BoosterEffectId) => Array.from({ length: 6 }, () => b(e, 'mythic'));
    const m = computeMods(
      withBoosters([...many('deep-pockets'), ...many('lucky-star'), ...many('collectors-eye')]),
      CONTENT,
    );
    const m0 = computeMods(withBoosters([]), CONTENT);
    expect(m.extraSlots - m0.extraSlots).toBe(3);
    expect(m.boosterLuck).toBe(30);
    expect(m.newGemBoost).toBeLessThan(1);
    expect(m.newGemBoost).toBeGreaterThan(0.99);
  });
});

describe('booster offers', () => {
  it('rolls distinct effects; Deep Pockets only at Legendary and up', () => {
    expect(effectsAt('rare')).not.toContain('deep-pockets');
    expect(effectsAt('legendary')).toContain('deep-pockets');
    const rng = createRng(seedState(7));
    for (let i = 0; i < 200; i++) {
      const o = rollBoosterOffer(rng, 0);
      expect(new Set(o.effects).size).toBe(BOOSTER_OFFER_SIZE);
      for (const e of o.effects) expect(effectsAt(o.rarity)).toContain(e);
    }
  });

  it('pity: after the streak, the next is Legendary or Mythic', () => {
    const rng = createRng(seedState(1));
    for (let i = 0; i < 100; i++) {
      const o = rollBoosterOffer(rng, BOOSTER_LEGENDARY_PITY);
      expect(['legendary', 'mythic']).toContain(o.rarity);
    }
  });

  it('every effect has four rarity values and a unique name', () => {
    const names = new Set(BOOSTER_EFFECTS.map((e) => e.name));
    expect(names.size).toBe(BOOSTER_EFFECTS.length);
    for (const e of BOOSTER_EFFECTS) expect(e.values).toHaveLength(4);
  });
});

describe('booster effects', () => {
  it('Overdrive multiplies Dust and lode damage; copies stack', () => {
    const one = withBoosters([b('overdrive')]);
    const two = withBoosters([b('overdrive'), b('overdrive', 'mythic')]);
    const none = withBoosters([]);
    const m0 = computeMods(none, CONTENT);
    const m2 = computeMods(two, CONTENT);
    expect(computeMods(one, CONTENT).turretBoost).toBe(3);
    expect(m2.turretBoost).toBe(75);
    expect(baseIncome(two, CONTENT, m2) / baseIncome(none, CONTENT, m0)).toBeCloseTo(75);
    expect(lodeDps(two, CONTENT, m2) / lodeDps(none, CONTENT, m0)).toBeCloseTo(75);
    expect(incomeBreakdown(two, CONTENT, m2).factors.find((f) => f.id === 'boosters')?.value).toBe(
      75,
    );
  });

  it('Windfall multiplies Dust but not lode damage', () => {
    const w = withBoosters([b('windfall', 'epic')]);
    const none = withBoosters([]);
    const mw = computeMods(w, CONTENT);
    const m0 = computeMods(none, CONTENT);
    expect(baseIncome(w, CONTENT, mw) / baseIncome(none, CONTENT, m0)).toBeCloseTo(8);
    expect(lodeDps(w, CONTENT, mw) / lodeDps(none, CONTENT, m0)).toBeCloseTo(1);
  });

  it('Titan Breaker: boss and Colossus damage, boss timer', () => {
    const t = withBoosters([b('titan-breaker', 'legendary')]);
    const m = computeMods(t, CONTENT);
    const m0 = computeMods(withBoosters([]), CONTENT);
    expect(m.damage.bossMult / m0.damage.bossMult).toBeCloseTo(25);
    expect(m.damage.colossusMult).toBe(25);
    expect(m.damage.bossTimeS - m0.damage.bossTimeS).toBeCloseTo(LODE_TUNING.bossDurationS * 0.75);
    expect(typeof colossusDps).toBe('function');
  });

  it('pack, luck, slot, Shard, Prism, Key, time-away and start effects', () => {
    const all = withBoosters([
      b('haggler', 'epic'),
      b('lucky-star', 'mythic'),
      b('deep-pockets', 'mythic'),
      b('collectors-eye', 'legendary'),
      b('shatterstorm', 'rare'),
      b('bright-lens', 'mythic'),
      b('keymaster', 'legendary'),
      b('night-owl', 'legendary'),
      b('running-start', 'epic'),
      b('critical-mass', 'mythic'),
    ]);
    const m = computeMods(all, CONTENT);
    const m0 = computeMods(withBoosters([]), CONTENT);
    expect(m.priceMult / m0.priceMult).toBeCloseTo(0.5);
    expect(m.boosterLuck).toBe(15);
    expect(m.extraSlots - m0.extraSlots).toBe(2);
    expect(m.newGemBoost).toBeCloseTo(0.4);
    expect(m.shardMult / m0.shardMult).toBeCloseTo(2);
    expect(m.prismGainMult / m0.prismGainMult).toBeCloseTo(2);
    expect(m.extraSlots - m0.extraSlots).toBeLessThanOrEqual(3);
    expect(m.keyDropMult / m0.keyDropMult).toBeCloseTo(4);
    expect(m.refineKeys - m0.refineKeys).toBe(1);
    expect(m.offlineCapS - m0.offlineCapS).toBe(8 * 3600);
    expect(m.offlineRate).toBeCloseTo(Math.min(1, m0.offlineRate + 0.4));
    expect(m.startTurrets).toBe(10);
    expect(m.critChance).toBeCloseTo(m0.critChance + 0.2);
    expect(m.critMult - m0.critMult).toBe(5);
    const rough = CONTENT.packs.find((p) => p.id === 'rough')!;
    expect(packCost(rough, m, 0, 1) / packCost(rough, m0, 0, 1)).toBeCloseTo(0.5, 1);
  });

  it('Running Start: the next run starts with the extra turrets', () => {
    const initial = withBoosters([b('running-start', 'mythic')]);
    for (const g of CONTENT.gems.slice(0, 90))
      initial.collection[g.id] = {
        stars: 5,
        overflow: 0,
        firstFound: 0,
        seen: true,
        radiant: false,
      };
    const store = createStore({ content: CONTENT, initial, now: () => 0 });
    store.actions.refine();
    expect(store.state.value.run.mines).toBe(41);
  });

  it('boostersOn 0 turns every effect off', () => {
    const s = withBoosters([b('overdrive', 'mythic'), b('haggler', 'mythic')]);
    const was = ECONOMY.boostersOn;
    ECONOMY.boostersOn = 0;
    try {
      const m = computeMods(s, CONTENT);
      expect(m.turretBoost).toBe(1);
      expect(m.priceMult).toBe(computeMods(withBoosters([]), CONTENT).priceMult);
    } finally {
      ECONOMY.boostersOn = was;
    }
  });
});
