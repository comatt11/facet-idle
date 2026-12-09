import { createStore, createFixtureContent } from '@facet/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { pending } from '../fx';
import { MAX_HOLD_MS, createHeldIncome } from './held-income';

describe('held income', () => {
  afterEach(() => {
    pending.value = {};
  });

  it('holds idle Dust back on the HUD until a hit releases it, without changing the total', () => {
    const store = createStore({ content: createFixtureContent() });
    let t = 0;
    const h = createHeldIncome(store, () => t);
    const before = store.state.value.currencies.dust;
    store.actions.tick(1);
    store.actions.tick(1);
    const credited = store.state.value.currencies.dust - before;
    expect(credited).toBeGreaterThan(0);
    // Engine total is untouched; the counter hides it as pending.
    expect(pending.value.dust).toBeCloseTo(credited);
    t = 500;
    expect(h.take()).toBe(Math.floor(credited));
    h.flush();
    expect(pending.value.dust).toBe(0);
    expect(h.take()).toBe(0);
    h.dispose();
  });

  it('releases on its own when no hit lands for a while, and on dispose', () => {
    const store = createStore({ content: createFixtureContent() });
    let t = 0;
    const h = createHeldIncome(store, () => t);
    store.actions.tick(1);
    expect(pending.value.dust).toBeGreaterThan(0);
    t = MAX_HOLD_MS + 1;
    store.actions.tick(1);
    expect(pending.value.dust).toBe(0);
    store.actions.tick(1);
    expect(pending.value.dust).toBeGreaterThan(0);
    h.dispose();
    expect(pending.value.dust).toBe(0);
    store.actions.tick(1);
    expect(pending.value.dust).toBe(0);
  });
});

describe('held income at low rates', () => {
  afterEach(() => {
    pending.value = {};
  });

  it('never pays out a hit below 1 Dust and keeps the fraction exact', () => {
    const store = createStore({ content: createFixtureContent() });
    const t = 0;
    const h = createHeldIncome(store, () => t);
    const before = store.state.value.currencies.dust;
    const perS = store.derived.incomePerSecond.value;
    // Enough ticks for well under 1 Dust.
    store.actions.tick(Math.min(1, 0.4 / perS));
    expect(h.held()).toBeGreaterThan(0);
    expect(h.held()).toBeLessThan(1);
    expect(h.take()).toBe(0);
    // Accumulate past 1: the hit releases whole Dust only.
    store.actions.tick(Math.min(1, 2.5 / perS));
    const credited = store.state.value.currencies.dust - before;
    const n = h.take();
    expect(n).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(n)).toBe(true);
    expect(n + h.held()).toBeCloseTo(credited);
    expect(pending.value.dust).toBeCloseTo(credited - n);
    h.dispose();
    expect(pending.value.dust).toBe(0);
  });
});
