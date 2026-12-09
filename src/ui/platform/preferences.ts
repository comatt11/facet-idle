/**
 * Native save storage: Capacitor Preferences behind the synchronous
 * StorageAdapter. Preferences is async, so the adapter keeps an in-memory
 * mirror: `ready` resolves once the stored keys are hydrated, reads are served
 * from the mirror, and writes go to the mirror first and to Preferences in
 * order behind a write queue. On the web it is never used; createPlatformAdapter
 * picks localStorage there.
 */
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { StorageAdapter } from '@facet/persistence';
import { createLocalStorageAdapter, BACKUP_KEY, SAVE_KEY } from '@facet/persistence';

export interface AsyncBackedAdapter extends StorageAdapter {
  /** Resolves once the keys are read from native storage. Load only after this. */
  ready: Promise<void>;
  /** Resolves once every queued write has reached native storage. */
  flushed(): Promise<void>;
}

export interface PreferencesLike {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
  remove(o: { key: string }): Promise<void>;
}

export function createPreferencesAdapter(
  prefs: PreferencesLike = Preferences,
  keys: readonly string[] = [SAVE_KEY, BACKUP_KEY],
): AsyncBackedAdapter {
  const mirror = new Map<string, string>();
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (op: () => Promise<void>) => {
    queue = queue.then(op).catch(() => undefined);
  };

  const ready = Promise.all(
    keys.map(async (key) => {
      const { value } = await prefs.get({ key });
      if (value !== null && !mirror.has(key)) mirror.set(key, value);
    }),
  ).then(() => undefined);

  return {
    ready,
    flushed: () => queue,
    get: (k) => mirror.get(k) ?? null,
    set: (k, v) => {
      mirror.set(k, v);
      enqueue(() => prefs.set({ key: k, value: v }));
    },
    remove: (k) => {
      mirror.delete(k);
      enqueue(() => prefs.remove({ key: k }));
    },
  };
}

/** Preferences on iOS/Android, localStorage on the web. `ready` is immediate on the web. */
export function createPlatformAdapter(): AsyncBackedAdapter {
  if (Capacitor.isNativePlatform()) return createPreferencesAdapter();
  const web = createLocalStorageAdapter();
  return { ...web, ready: Promise.resolve(), flushed: () => Promise.resolve() };
}
