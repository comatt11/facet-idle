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
    expect(h.take()).toBeCloseTo(credited);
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
