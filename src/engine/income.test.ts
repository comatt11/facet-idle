import { describe, expect, it } from 'vitest';
import { CONTENT, GEM_INCOME_BONUS } from '@facet/content';
import {
  computeMods,
  createInitialState,
  gemPayoff,
  incomeBreakdown,
  phase2FixtureState,
} from './index';
import { incomePerSecond } from './economy';
import { GLINT_TUNING } from './systems/glint';
import type { GameState } from './types';

const product = (s: GameState): { product: number; total: number; ids: string[] } => {
  const b = incomeBreakdown(s, CONTENT, computeMods(s, CONTENT));
  return {
    product: b.factors.reduce((p, f) => p * f.value, 1),
    total: b.total,
    ids: b.factors.map((f) => f.id),
  };
};

/** A late save: every income source switched on. */
function loaded(): GameState {
  const s = phase2FixtureState(CONTENT, { perks: { 'prism-light': 3 } });
  s.run.mines = 37;
  s.run.upgrades = {
    ...s.run.upgrades,
    'deeper-shafts': 4,
    overclock: 2,
    'twin-barrels': 1,
    'crit-cores': 3,
    'hot-bolts': 1,
    'second-mine': 2,
    'rich-veins': 1,
  };
  s.trophiesClaimed = CONTENT.achievements.slice(0, 9).map((a) => a.id);
  return s;
}

describe('incomeBreakdown', () => {
  it('factors multiply to incomePerSecond on a fresh save', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    s.run.mines = 1;
    const r = product(s);
    expect(r.product).toBeCloseTo(r.total, 9);
    expect(r.ids).not.toContain('other');
  });

  it('factors multiply to incomePerSecond with every source active', () => {
    const s = loaded();
    s.run.volley = { nextInS: 0, activeForS: 5, charges: 0 };
    s.glint.frenzyLeftS = 4;
    const mods = computeMods(s, CONTENT);
    const b = incomeBreakdown(s, CONTENT, mods);
    const total = b.factors.reduce((p, f) => p * f.value, 1);
    expect(total / incomePerSecond(s, CONTENT, mods)).toBeCloseTo(1, 12);
    expect(b.factors.map((f) => f.id)).not.toContain('other');
    const by = Object.fromEntries(b.factors.map((f) => [f.id, f.value]));
    for (const id of ['seam', 'turretUpgrades', 'collection', 'renown', 'radiant', 'prismLight'])
      expect(by[id], id).toBeGreaterThan(1);
    expect(by.prismLight).toBeCloseTo(2.5);
    expect(by.burst).toBeCloseTo(mods.volley!.mult * GLINT_TUNING.frenzyMult);
    expect(b.turrets).toBe(39);
  });

  it('is 0 with no turrets and stays factor-consistent', () => {
    const s = loaded();
    s.run.mines = 0;
    s.run.upgrades = {};
    const r = product(s);
    expect(r.total).toBe(0);
    expect(r.product).toBe(0);
  });
});

describe('gemPayoff', () => {
  it('reports the income a gem adds and its set progress', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    const commons = CONTENT.gems.filter((g) => g.family === 'ember' && g.rarity === 'common');
    for (const g of commons.slice(0, 3))
      s.collection[g.id] = { stars: 0, overflow: 0, firstFound: 0, seen: false, radiant: false };
    const p = gemPayoff(s, CONTENT, commons[0]!.id);
    const b = GEM_INCOME_BONUS.common;
    expect(p.incomeGain).toBeCloseTo((1 + 3 * b) / (1 + 2 * b) - 1, 12);
    expect(p.set).toMatchObject({ owned: 3, total: commons.length });
    expect(p.set!.name).toMatch(/Commons$/);
  });

  it('gives no set for a relic and no gain for an unowned gem', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    const relic = CONTENT.gems.find((g) => g.family === null)!;
    expect(gemPayoff(s, CONTENT, relic.id)).toEqual({ incomeGain: 0, set: null });
  });
});
