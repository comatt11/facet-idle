/**
 * Volley (T3): Auto-Volley keeps the schema 3 Overcharge cycle; with it off,
 * charges bank up to Mods.volley.bank, fireVolley spends one, and a full meter
 * on a full bank fires by itself. No charge is ever lost.
 */
import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { ActionError } from '../errors';
import type { Mods } from '../economy';
import { createEmitter } from '../events';
import { createInitialState, createStore, turretFixtureState } from '../index';
import { createRng, seedState } from '../rng';
import type { GameState } from '../types';
import type { SystemContext } from './types';
import { advanceVolley, fireVolley } from './volley';

const T0 = 1_700_000_000_000;
const V = { intervalS: 60, mult: 10, durationS: 5, bank: 2 };

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 5 });
  s.run.upgrades['rich-veins'] = 1;
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const manual = (s: GameState) => {
  s.settings = { ...s.settings, automation: { ...s.settings.automation, volley: false } };
};

/** A bare context for driving advanceVolley/fireVolley directly. */
function bareCtx(volley: Mods['volley'] = V) {
  const events = createEmitter();
  const ctx = { events, mods: { volley } as Mods } as unknown as SystemContext;
  return { ctx, events };
}

describe('Auto-Volley on (default)', () => {
  it('is the schema 3 Overcharge timer, step for step', () => {
    // The timer as it was in store.ts before the turret expansion.
    const legacy = (st: { nextInS: number; activeForS: number }, dt: number): number => {
      if (st.activeForS > 0) {
        st.activeForS = Math.max(0, st.activeForS - dt);
        return 0;
      }
      st.nextInS -= dt;
      if (st.nextInS <= 0) {
        st.activeForS = V.durationS;
        st.nextInS = V.intervalS;
        return 1;
      }
      return 0;
    };
    const s = createInitialState({ now: T0, seed: 1 });
    const { ctx } = bareCtx();
    const ref = { nextInS: s.run.volley.nextInS, activeForS: 0 };
    const rng = createRng(seedState(9));
    let fires = 0;
    for (let i = 0; i < 20_000; i++) {
      const dt = 0.016 + rng.next() * 2.5;
      fires += legacy(ref, dt);
      advanceVolley(s, dt, ctx);
      expect(s.run.volley.nextInS).toBe(ref.nextInS);
      expect(s.run.volley.activeForS).toBe(ref.activeForS);
      expect(s.run.volley.charges).toBe(0);
    }
    expect(s.stats.volleysFired).toBe(fires);
  });

  it('fireVolley is refused while nothing is banked', () => {
    const store = makeStore();
    expect(() => store.actions.fireVolley()).toThrow(ActionError);
  });
});

describe('Auto-Volley off', () => {
  it('banks charges, fires one by hand, then a full meter on a full bank fires', () => {
    const store = makeStore((s) => {
      manual(s);
      s.run.volley = { nextInS: 1, activeForS: 0, charges: 0 };
      // A lode that cannot break here, so no core Dust lands in the measured second.
      s.run.lode.hp = s.run.lode.maxHp = 1e30;
    });
    const ready: number[] = [];
    const fired: { auto: boolean }[] = [];
    store.events.on('volley.ready', (p) => ready.push(p.charges));
    store.events.on('volley.fire', (p) => fired.push(p));

    store.actions.tick(1);
    expect(store.state.value.run.volley).toEqual({ nextInS: 60, activeForS: 0, charges: 1 });
    expect(ready).toEqual([1]);
    expect(store.derived.battery.value.volley).toMatchObject({ charges: 1, active: false });

    store.actions.tick(60);
    expect(store.state.value.run.volley.charges).toBe(2);
    expect(ready).toEqual([1, 2]);

    // Full bank, full meter: fires by itself and keeps both charges.
    store.actions.tick(60);
    expect(store.state.value.run.volley).toEqual({ nextInS: 60, activeForS: 5, charges: 2 });
    expect(fired).toEqual([{ auto: true, durationS: 5, mult: 10 }]);
    expect(() => store.actions.fireVolley()).toThrow(/already firing/);

    store.actions.tick(5);
    const dust0 = store.state.value.currencies.dust;
    const base = store.derived.incomePerSecond.value;
    store.actions.fireVolley();
    expect(fired[1]).toEqual({ auto: false, durationS: 5, mult: 10 });
    expect(store.state.value.run.volley).toMatchObject({ activeForS: 5, charges: 1 });
    expect(store.state.value.stats.volleysFired).toBe(2);
    expect(store.derived.battery.value.volley.active).toBe(true);
    store.actions.tick(1);
    expect(store.state.value.currencies.dust - dust0).toBeCloseTo(base * 10, 6);
  });

  it('the meter keeps its place across a hand-fired Volley', () => {
    const store = makeStore((s) => {
      manual(s);
      s.run.volley = { nextInS: 20, activeForS: 0, charges: 1 };
    });
    store.actions.fireVolley();
    store.actions.tick(5);
    expect(store.state.value.run.volley).toEqual({ nextInS: 20, activeForS: 0, charges: 0 });
  });

  it('switching Auto-Volley back on spends the bank, one burst at a time', () => {
    const store = makeStore((s) => {
      manual(s);
      s.run.volley = { nextInS: 30, activeForS: 0, charges: 2 };
    });
    store.actions.updateSettings({
      automation: { ...store.state.value.settings.automation, volley: true },
    });
    store.actions.tick(1);
    expect(store.state.value.run.volley).toEqual({ nextInS: 30, activeForS: 5, charges: 1 });
    store.actions.tick(5);
    store.actions.tick(1);
    expect(store.state.value.run.volley).toEqual({ nextInS: 30, activeForS: 5, charges: 0 });
    store.actions.tick(5);
    store.actions.tick(1);
    expect(store.state.value.run.volley).toEqual({ nextInS: 29, activeForS: 0, charges: 0 });
  });

  it('is refused without Overcharge', () => {
    const store = makeStore((s) => {
      s.run.upgrades['rich-veins'] = 0;
      s.run.volley.charges = 1;
    });
    expect(() => store.actions.fireVolley()).toThrow(/Overcharge/);
  });

  it('the maxed fixture fires straight from its bank', () => {
    const store = createStore({
      content: CONTENT,
      initial: turretFixtureState(CONTENT, { preset: 'maxed' }),
      now: () => T0,
    });
    expect(store.derived.battery.value.volley).toMatchObject({ charges: 2, auto: false });
    store.actions.fireVolley();
    expect(store.derived.battery.value.volley).toMatchObject({ charges: 1, active: true });
  });
});

describe('10 h fuzz: no charge is lost', () => {
  it('every filled meter becomes a Volley or a banked charge', () => {
    const s = createInitialState({ now: T0, seed: 3 });
    const { ctx, events } = bareCtx();
    const rng = createRng(seedState(77));
    let fills = 0;
    let handFired = 0;
    let readies = 0;
    let idleS = 0;
    events.on('volley.ready', () => readies++);
    let t = 0;
    while (t < 10 * 3600) {
      const dt = rng.next() < 0.02 ? 0.5 + rng.next() * 40 : 0.016 + rng.next() * 1.2;
      const r = rng.next();
      if (r < 0.004) {
        s.settings = {
          ...s.settings,
          automation: { ...s.settings.automation, volley: !s.settings.automation.volley },
        };
      } else if (r < 0.03) {
        const before = s.run.volley.charges;
        try {
          fireVolley(s, ctx);
          handFired++;
          expect(s.run.volley.charges).toBe(before - 1);
        } catch (e) {
          expect(e).toBeInstanceOf(ActionError);
          expect(s.run.volley.charges).toBe(before);
        }
      }
      const st = s.run.volley;
      const was = st.nextInS;
      if (st.activeForS === 0 && !(s.settings.automation.volley && st.charges > 0)) idleS += dt;
      advanceVolley(s, dt, ctx);
      if (st.nextInS > was) fills++;
      expect(st.charges).toBeGreaterThanOrEqual(0);
      expect(st.charges).toBeLessThanOrEqual(V.bank);
      t += dt;
    }
    // Conservation: each filled meter is a Volley fired or a charge still banked.
    expect(fills).toBeGreaterThan(100);
    expect(s.stats.volleysFired + s.run.volley.charges).toBe(fills);
    expect(readies).toBeGreaterThan(0);
    expect(handFired).toBeGreaterThan(0);
    // The meter only fills while nothing fires.
    expect(fills).toBeLessThanOrEqual(Math.floor(idleS / V.intervalS) + 1);
    expect(fills).toBeGreaterThan(idleS / (V.intervalS + 40) - 1);
  });
});
