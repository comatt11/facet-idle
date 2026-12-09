/**
 * Wires persistence into the running app:
 *   - loads the save (after the platform adapter is hydrated) and applies it to the store
 *   - computes the welcome-back result and exposes it as a signal for the modal
 *   - autosaves every 10 s, on every pack open / purchase / upgrade, on hide and on pagehide
 * Load failures keep the broken save under BACKUP_KEY (SaveManager.load) and
 * surface as `loadIssue` so Settings can tell the player instead of silently resetting.
 */
import { signal } from '@preact/signals-core';
import type { GameStore, OfflineResult } from '@facet/engine';
import type { LoadResult, SaveManager } from '@facet/persistence';
import { computeOffline, createSaveManager } from '@facet/persistence';
import type { AsyncBackedAdapter } from '../platform';
import { createPlatformAdapter } from '../platform';

export const AUTOSAVE_INTERVAL_MS = 10_000;
/** Gaps shorter than this are not worth a modal. */
export const MIN_WELCOME_BACK_S = 60;

export interface Persistence {
  manager: SaveManager;
  adapter: AsyncBackedAdapter;
  /** Set when a save exists but could not be loaded. */
  loadIssue: ReturnType<typeof signal<Extract<LoadResult, { ok: false }> | null>>;
  /** Pending offline earnings to show. null once collected or when nothing to show. */
  welcomeBack: ReturnType<typeof signal<OfflineResult | null>>;
  /** Apply the welcome-back result through the engine. */
  collect(): void;
  /** Write now (settings screen, before import, tests). */
  flush(): void;
  /** Stop timers and listeners. */
  dispose(): void;
}

export interface BootOptions {
  adapter?: AsyncBackedAdapter;
  now?: () => number;
  /** Install the 10 s timer and page listeners. Default true outside tests. */
  autosave?: boolean;
}

export async function bootPersistence(
  store: GameStore,
  opts: BootOptions = {},
): Promise<Persistence> {
  const now = opts.now ?? (() => Date.now());
  const adapter = opts.adapter ?? createPlatformAdapter();
  await adapter.ready;
  const manager = createSaveManager(adapter, { now });

  const loadIssue = signal<Extract<LoadResult, { ok: false }> | null>(null);
  const welcomeBack = signal<OfflineResult | null>(null);
  let collectAt = 0;

  const loaded = manager.load();
  if (loaded.ok) {
    store.actions.replaceState(loaded.state);
    collectAt = now();
    const offline = computeOffline(loaded.state, collectAt, store.content);
    if (offline.awayS >= MIN_WELCOME_BACK_S) welcomeBack.value = offline;
  } else if (loaded.reason !== 'missing') {
    loadIssue.value = loaded;
  }

  const income = () => store.derived.incomePerSecond.value;
  const save = () => manager.save(store.state.value, income());
  const flush = () => manager.flush(store.state.value, income());

  const disposers: (() => void)[] = [];
  if (opts.autosave ?? true) {
    const timer = setInterval(save, AUTOSAVE_INTERVAL_MS);
    disposers.push(() => clearInterval(timer));
    for (const ev of ['pack.opened', 'pack.bought', 'upgrade.buy', 'refine.done'] as const)
      disposers.push(store.events.on(ev, save));
    if (typeof document !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') flush();
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', flush);
      disposers.push(() => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', flush);
      });
    }
  }

  return {
    manager,
    adapter,
    loadIssue,
    welcomeBack,
    collect() {
      if (!welcomeBack.value) return;
      try {
        store.actions.collectOffline(collectAt);
      } catch (e) {
        // Engine not wired yet (WP2 pending): the modal still closes; nothing is lost
        // because lastSeen is only advanced by the next save.
        console.warn('collectOffline failed', e);
      }
      welcomeBack.value = null;
      flush();
    },
    flush,
    dispose() {
      disposers.forEach((d) => d());
    },
  };
}
