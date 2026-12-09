import { describe, expect, it } from 'vitest';
import type { PreferencesLike } from './preferences';
import { createPlatformAdapter, createPreferencesAdapter } from './preferences';

const fakePrefs = (initial: Record<string, string> = {}) => {
  const store = new Map(Object.entries(initial));
  const calls: string[] = [];
  const prefs: PreferencesLike = {
    get: ({ key }) => Promise.resolve({ value: store.get(key) ?? null }),
    set: ({ key, value }) => {
      calls.push(`set ${key}`);
      store.set(key, value);
      return Promise.resolve();
    },
    remove: ({ key }) => {
      calls.push(`remove ${key}`);
      store.delete(key);
      return Promise.resolve();
    },
  };
  return { prefs, store, calls };
};

describe('createPreferencesAdapter', () => {
  it('hydrates the listed keys before ready resolves', async () => {
    const { prefs } = fakePrefs({ 'facet.save': '{"a":1}' });
    const a = createPreferencesAdapter(prefs, ['facet.save', 'facet.save.backup']);
    await a.ready;
    expect(a.get('facet.save')).toBe('{"a":1}');
    expect(a.get('facet.save.backup')).toBeNull();
  });

  it('reads back synchronously and writes through in order', async () => {
    const { prefs, store, calls } = fakePrefs();
    const a = createPreferencesAdapter(prefs, []);
    await a.ready;
    a.set('k', '1');
    a.set('k', '2');
    a.remove('k');
    a.set('k', '3');
    expect(a.get('k')).toBe('3');
    await a.flushed();
    expect(store.get('k')).toBe('3');
    expect(calls).toEqual(['set k', 'set k', 'remove k', 'set k']);
  });

  it('a write before hydration wins over the stored value', async () => {
    const { prefs } = fakePrefs({ k: 'old' });
    const a = createPreferencesAdapter(prefs, ['k']);
    a.set('k', 'new');
    await a.ready;
    expect(a.get('k')).toBe('new');
  });
});

describe('createPlatformAdapter', () => {
  it('uses localStorage on the web and is ready immediately', async () => {
    const a = createPlatformAdapter();
    await a.ready;
    a.set('facet.test', 'v');
    expect(localStorage.getItem('facet.test')).toBe('v');
    a.remove('facet.test');
    expect(localStorage.getItem('facet.test')).toBeNull();
  });
});
