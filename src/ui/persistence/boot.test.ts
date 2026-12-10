import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createInitialState, createStore } from '@facet/engine';
import { createMemoryAdapter, createSaveManager, SAVE_KEY, serialize } from '@facet/persistence';
import type { AsyncBackedAdapter } from '../platform';
import { bootPersistence } from './boot';

const asyncAdapter = (): AsyncBackedAdapter => ({
  ...createMemoryAdapter(),
  ready: Promise.resolve(),
  flushed: () => Promise.resolve(),
});

describe('bootPersistence', () => {
  it('starts fresh with no save and no modal', async () => {
    const store = createStore({ content: CONTENT, now: () => 1 });
    const p = await bootPersistence(store, { adapter: asyncAdapter(), autosave: false });
    expect(p.welcomeBack.value).toBeNull();
    expect(p.loadIssue.value).toBeNull();
  });

  it('applies the saved state and shows offline earnings', async () => {
    const adapter = asyncAdapter();
    const T0 = 1_000_000_000;
    const saved = createInitialState({ now: T0 });
    saved.currencies.dust = 77;
    createSaveManager(adapter, { now: () => T0 }).flush(saved, 10);

    const now = T0 + 3600 * 1000;
    const store = createStore({ content: CONTENT, now: () => now });
    const p = await bootPersistence(store, { adapter, autosave: false, now: () => now });
    expect(store.state.value.currencies.dust).toBe(77);
    expect(p.welcomeBack.value).toEqual({
      elapsedS: 3600,
      awayS: 3600,
      dust: 3600 * 10 * 0.5,
      opened: [],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });

    p.collect(); // engine collectOffline is a WP2 stub; collect must still close and save
    expect(p.welcomeBack.value).toBeNull();
    expect(JSON.parse(adapter.get(SAVE_KEY)!)).toMatchObject({ lastSeen: now });
  });

  it('skips the modal for short gaps', async () => {
    const adapter = asyncAdapter();
    const T0 = 1_000_000_000;
    createSaveManager(adapter, { now: () => T0 }).flush(createInitialState({ now: T0 }), 10);
    const store = createStore({ content: CONTENT, now: () => T0 + 5000 });
    const p = await bootPersistence(store, { adapter, autosave: false, now: () => T0 + 5000 });
    expect(p.welcomeBack.value).toBeNull();
  });

  it('reports a broken save instead of resetting silently', async () => {
    const adapter = asyncAdapter();
    adapter.set(
      SAVE_KEY,
      serialize(createInitialState({ now: 1 })).replace('"dust":0', '"dust":"x"'),
    );
    const store = createStore({ content: CONTENT, now: () => 1 });
    const p = await bootPersistence(store, { adapter, autosave: false });
    expect(p.loadIssue.value?.reason).toBe('invalid');
  });

  it('flush writes the current store state', async () => {
    const adapter = asyncAdapter();
    const store = createStore({ content: CONTENT, now: () => 1 });
    const p = await bootPersistence(store, { adapter, autosave: false, now: () => 99 });
    store.actions.updateSettings({ haptics: false });
    p.flush();
    expect(JSON.parse(adapter.get(SAVE_KEY)!)).toMatchObject({
      lastSeen: 99,
      settings: { haptics: false },
    });
  });
});
