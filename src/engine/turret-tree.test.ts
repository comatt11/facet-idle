import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  BASE_CRIT_MULT,
  BASE_SHOTS_PER_S,
  MAX_CRIT_CHANCE,
  createInitialState,
  createStore,
} from './index';
import { computeMods } from './mods';
import { turretMult } from './economy';
import type { GameState } from './types';

const T0 = 1_700_000_000_000;
function storeWith(upgrades: Record<string, number>, patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 7 });
  s.run.upgrades = { ...upgrades };
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

describe('Turrets tree', () => {
  it('base fire is one shot per 1.4 s, one bolt, no crits', () => {
    const fire = storeWith({}).derived.turretFire.value;
    expect(fire.shotsPerS).toBeCloseTo(BASE_SHOTS_PER_S);
    expect(fire.boltsPerShot).toBe(1);
    expect(fire.critChance).toBe(0);
    expect(fire.critMult).toBe(BASE_CRIT_MULT);
    expect(fire.overcharged).toBe(false);
  });

  it('Rapid Fire is additive, Overclock compounds, both drive shots/s and Dust', () => {
    const base = storeWith({});
    const st = storeWith({ 'deeper-shafts': 4, overclock: 3 });
    const mult = (1 + 0.25 * 4) * 1.1 ** 3;
    expect(st.derived.turretFire.value.shotsPerS).toBeCloseTo(BASE_SHOTS_PER_S * mult);
    expect(st.derived.incomePerSecond.value).toBeCloseTo(base.derived.incomePerSecond.value * mult);
  });

  it('Twin Barrels doubles bolts and Dust', () => {
    const base = storeWith({});
    const st = storeWith({ 'twin-barrels': 1 });
    expect(st.derived.turretFire.value.boltsPerShot).toBe(2);
    expect(st.derived.incomePerSecond.value).toBeCloseTo(base.derived.incomePerSecond.value * 2);
  });

  it('crits add expected Dust and the chance is capped', () => {
    const s = createInitialState({ now: T0, seed: 7 });
    s.run.upgrades = { 'crit-cores': 5, 'hot-bolts': 2 };
    const m = computeMods(s, CONTENT);
    expect(m.critChance).toBeCloseTo(0.15);
    expect(m.critMult).toBe(BASE_CRIT_MULT + 2);
    expect(turretMult(m)).toBeCloseTo(1 + 0.15 * (BASE_CRIT_MULT + 1));
    s.run.upgrades = { 'crit-cores': 1000 };
    expect(computeMods(s, CONTENT).critChance).toBe(MAX_CRIT_CHANCE);
  });

  it('Overcharge shows on turretFire while active', () => {
    const st = storeWith({ 'rich-veins': 1 }, (s) => {
      s.run.volley = { nextInS: 60, activeForS: 3, charges: 0 };
    });
    expect(st.derived.turretFire.value.overcharged).toBe(true);
    expect(st.derived.turretFire.value.overchargeMult).toBe(10);
  });

  it('every Turrets node is reachable from Rapid Fire', () => {
    const nodes = CONTENT.upgrades.filter((u) => u.tree === 'mining');
    const ids = new Set(nodes.map((n) => n.id));
    for (const n of nodes) if (n.requires) expect(ids.has(n.requires)).toBe(true);
    expect(nodes.filter((n) => !n.requires).map((n) => n.id)).toEqual(['deeper-shafts']);
  });
});
