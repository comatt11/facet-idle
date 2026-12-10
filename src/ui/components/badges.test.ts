import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createInitialState, createStore } from '@facet/engine';
import { formatMult, timeToAfford } from '../screens/MineScreen';
import { tabBadges } from './badges';

const make = (dust = 0, shards = 0) => {
  const initial = createInitialState({ now: 0, seed: 3 });
  initial.currencies.dust = dust;
  initial.currencies.shards = shards;
  return createStore({ content: CONTENT, initial, now: () => 0 });
};

describe('tabBadges', () => {
  it('shows nothing on a fresh game', () => {
    expect(tabBadges(make())).toEqual({ packs: false, collection: 0, upgrades: false, goals: 0 });
  });

  it('dots Packs when the best unlocked tier is affordable, counts the queue once bought', () => {
    const store = make(1000);
    expect(tabBadges(store).packs).toBe(true);
    store.actions.buyPack('rough', 3);
    expect(tabBadges(store).packs).toBe(3);
  });

  it('counts affordable unlocked upgrades and unseen gems', () => {
    const store = make(1000, 5);
    // 5 Shards buys Rapid Fire only; nodes behind it are locked.
    expect(tabBadges(store).upgrades).toBe(1);
    store.actions.buyPack('rough', 1);
    const { newGems } = store.actions.openPack();
    expect(tabBadges(store).collection).toBe(newGems);
  });
});

describe('Mine helpers', () => {
  it('timeToAfford', () => {
    expect(timeToAfford(100, 95, 1)).toBe('');
    expect(timeToAfford(60, 95, 1)).toBe('35s');
    expect(timeToAfford(0, 95, 0)).toBe('');
  });
  it('formatMult keeps a decimal while small', () => {
    expect(formatMult(1)).toBe('1');
    expect(formatMult(2.1)).toBe('2.1');
    expect(formatMult(4.41)).toBe('4.4');
  });
});
