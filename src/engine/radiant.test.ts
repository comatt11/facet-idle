import { describe, expect, it, vi } from 'vitest';
import { GEM_INCOME_BONUS } from '@facet/content';
import {
  ActionError,
  computeMods,
  createFixtureContent,
  createInitialState,
  createStore,
  RADIANT_DUPES,
  radiantReadyIds,
  radiantView,
  phase1FixtureState,
} from './index';
import { collectionMultiplier } from './economy';
import type { GameState } from './types';

const content = createFixtureContent();
const T0 = 1_700_000_000_000;
const family = content.gems.filter((g) => g.family !== null);
const common = family.find((g) => g.rarity === 'common')!;
const mythic = family.find((g) => g.rarity === 'mythic')!;
const relic = content.gems.find((g) => g.family === null);

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 5 });
  s.run.mines = 1;
  patch(s);
  return createStore({ content, initial: s, now: () => T0 });
}

const entry = (stars: number, overflow: number, radiant = false) => ({
  stars,
  overflow,
  firstFound: T0,
  seen: true,
  radiant,
});

describe('Radiant rule', () => {
  it('costs 10/10/6/4/2/1 duplicates by rarity', () => {
    expect(RADIANT_DUPES).toEqual({
      common: 10,
      uncommon: 10,
      rare: 6,
      epic: 4,
      legendary: 2,
      mythic: 1,
    });
  });

  it('views: locked below 5 stars, charging, ready, radiant', () => {
    expect(radiantView(common, undefined).status).toBe('locked');
    expect(radiantView(common, entry(4, 30)).status).toBe('locked');
    expect(radiantView(common, entry(5, 3))).toEqual({ status: 'charging', have: 3, cost: 10 });
    expect(radiantView(common, entry(5, 14))).toEqual({ status: 'ready', have: 10, cost: 10 });
    expect(radiantView(common, entry(5, 0, true)).status).toBe('radiant');
    if (relic) expect(radiantView(relic, entry(5, 99)).status).toBe('locked');
  });

  it('makeRadiant spends overflow, sets radiant and emits gem.radiant', () => {
    const store = makeStore((s) => (s.collection[common.id] = entry(5, 13)));
    const heard = vi.fn();
    store.events.on('gem.radiant', heard);
    store.actions.makeRadiant(common.id);
    expect(store.state.value.collection[common.id]).toMatchObject({ overflow: 3, radiant: true });
    expect(heard).toHaveBeenCalledWith({ gemId: common.id });
  });

  it('throws and leaves state untouched when short, below 5 stars, already Radiant or a relic', () => {
    const store = makeStore((s) => {
      s.collection[common.id] = entry(5, 9);
      s.collection[mythic.id] = entry(4, 5);
    });
    const before = store.state.value;
    expect(() => store.actions.makeRadiant(common.id)).toThrow(ActionError);
    expect(() => store.actions.makeRadiant(mythic.id)).toThrow(ActionError);
    expect(() => store.actions.makeRadiant('nope')).toThrow(ActionError);
    if (relic) expect(() => store.actions.makeRadiant(relic.id)).toThrow(ActionError);
    expect(store.state.value).toBe(before);
    const done = makeStore((s) => (s.collection[mythic.id] = entry(5, 2, true)));
    expect(() => done.actions.makeRadiant(mythic.id)).toThrow(ActionError);
  });

  it('adds +50% of the base gem bonus to the collection sum (income) and scores as a 6th star', () => {
    const plain = makeStore((s) => (s.collection[mythic.id] = entry(5, 1)));
    const income0 = plain.derived.incomePerSecond.value;
    const score0 = plain.derived.collectionScore.value;
    plain.actions.makeRadiant(mythic.id);
    const s = plain.state.value;
    const base = collectionMultiplier(s, content); // 1 + 0.75 * 2
    const withRadiant = base + GEM_INCOME_BONUS.mythic * 0.5;
    expect(plain.derived.incomePerSecond.value / income0).toBeCloseTo(withRadiant / base, 9);
    // 5 stars score weight x2; Radiant is the 6th star: x2.2.
    expect(plain.derived.collectionScore.value).toBeCloseTo((score0 * 2.2) / 2, 9);
    expect(computeMods(s, content).incomeMult).toBeCloseTo(withRadiant / base, 9);
  });

  it('survives Refine', () => {
    const store = makeStore((s) => {
      for (const g of content.gems) s.collection[g.id] = entry(5, 0);
      s.collection[common.id] = entry(5, 10);
      s.run.elapsedS = 100;
    });
    store.actions.makeRadiant(common.id);
    store.actions.refine();
    expect(store.state.value.collection[common.id]?.radiant).toBe(true);
  });

  it('a v1-style collection with overflow has Radiant-ready gems', () => {
    const s = phase1FixtureState(content, { collectionUpTo: 'epic' });
    expect(radiantReadyIds(s, content).length).toBeGreaterThan(0);
  });
});

describe('craftGem', () => {
  it('emits gem.crafted', () => {
    const store = makeStore((s) => {
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 1e9;
    });
    const missing = family.find((g) => !store.state.value.collection[g.id])!;
    const heard = vi.fn();
    store.events.on('gem.crafted', heard);
    store.actions.setWishlist(missing.id);
    store.actions.craftGem(missing.id);
    expect(store.state.value.wishlist).toBeNull();
    expect(heard).toHaveBeenCalledWith({ gemId: missing.id });
    expect(store.state.value.collection[missing.id]).toBeDefined();
  });
});
