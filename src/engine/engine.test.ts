import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  createEmitter,
  createInitialState,
  createRng,
  createStore,
  formatNumber,
  ActionError,
  SCHEMA_VERSION,
  seedState,
} from './index';

describe('engine scaffold', () => {
  it('creates a valid initial state', () => {
    const s = createInitialState({ now: 1000, seed: 42 });
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.currencies).toEqual({ dust: 0, shards: 0, prisms: 0, keys: 0 });
    expect(s.run.unlockedTiers).toEqual(['rough']);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('store exposes state, derived, actions, events', () => {
    const store = createStore({ content: CONTENT, now: () => 5 });
    expect(store.state.value.createdAt).toBe(5);
    expect(store.derived.uniqueGems.value).toBe(0);
    expect(() => store.actions.openPack()).toThrow(ActionError);
    store.actions.updateSettings({ haptics: false });
    expect(store.state.value.settings.haptics).toBe(false);
  });

  it('rng is deterministic and resumable from saved state', () => {
    const a = createRng(seedState(7));
    const b = createRng(seedState(7));
    const first = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(first);
    const c = createRng(a.state());
    expect(c.next()).toBe(b.next());
    expect(a.state().counter).toBe(3);
    for (let i = 0; i < 1000; i++) {
      const v = a.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('weighted pick respects weights', () => {
    const r = createRng(seedState(1));
    const counts = [0, 0];
    for (let i = 0; i < 2000; i++) counts[r.weighted([0.9, 0.1])]!++;
    expect(counts[0]).toBeGreaterThan(1600);
  });

  it('emitter delivers and unsubscribes', () => {
    const e = createEmitter();
    const got: number[] = [];
    const off = e.on('hud.dust.tick', (p) => got.push(p.dust));
    e.emit('hud.dust.tick', { dust: 1 });
    off();
    e.emit('hud.dust.tick', { dust: 2 });
    expect(got).toEqual([1]);
  });

  it('formats numbers', () => {
    expect(formatNumber(999_999)).toBe('999,999');
    expect(formatNumber(1_000_000)).toBe('1.00M');
    expect(formatNumber(2.5e9)).toBe('2.50B');
    expect(formatNumber(1.2e15)).toBe('1.20Qa');
    expect(formatNumber(4.27e33)).toBe('4.27Dc');
    expect(formatNumber(4.33e55)).toBe('4.33e55');
  });
});

describe('formatNumber three significant figures', () => {
  it('keeps three significant figures past 100 of a suffix', () => {
    expect(formatNumber(198.68e27)).toBe('199Oc');
    expect(formatNumber(12.345e6)).toBe('12.3M');
    expect(formatNumber(123.4e6)).toBe('123M');
    expect(formatNumber(999.7e6)).toBe('1.00B');
  });
});
