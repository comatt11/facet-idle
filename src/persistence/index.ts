/**
 * persistence package (WP0 contract, implemented by WP6). Owns serialize /
 * deserialize, migrations, the storage adapters, export/import and offline
 * maths. Depends on engine and content.
 *
 * Native adapter (Capacitor Preferences) lives in src/ui/platform/preferences.ts
 * because @capacitor/* may only be imported there; it implements StorageAdapter.
 */
import type { StorageAdapter } from './types';
import { SCHEMA_VERSION } from '@facet/engine';

export { SAVE_KEY, BACKUP_KEY, SAVE_DEBOUNCE_MS, serialize, deserialize } from './save-manager';
export { createSaveManager } from './save-manager';
export type { SaveManagerOptions } from './save-manager';
export { validateState } from './validate';
export { MIGRATIONS, runMigrations } from './migrations';
export type { Migration, MigrateResult } from './migrations';
export { computeOffline, computeOfflineBudget, offlineParams } from './offline';
export {
  OFFLINE_BASE_CAP_S,
  OFFLINE_BASE_RATE,
  OFFLINE_MAX_RATE,
  TIDE_SET_CAP_BONUS_S,
  FULL_RATE_RELIC_IDS,
} from './offline';
export type { OfflineBudget, OfflineParams } from './offline';
export { encodeExport, decodeImport, summarizeSave } from './export';
export type { SaveSummary } from './export';

export type { StorageAdapter, LoadResult, SaveManager } from './types';

export function createMemoryAdapter(): StorageAdapter {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
  };
}

/** Web adapter. Falls back to memory when localStorage is unavailable (private mode, quota). */
export function createLocalStorageAdapter(): StorageAdapter {
  const fallback = createMemoryAdapter();
  const ls = (): Storage | null => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  };
  return {
    get: (k) => {
      try {
        return ls()?.getItem(k) ?? fallback.get(k);
      } catch {
        return fallback.get(k);
      }
    },
    set: (k, v) => {
      fallback.set(k, v);
      try {
        ls()?.setItem(k, v);
      } catch {
        // Quota or private mode: the memory copy keeps the session consistent.
      }
    },
    remove: (k) => {
      fallback.remove(k);
      try {
        ls()?.removeItem(k);
      } catch {
        // ignore
      }
    },
  };
}

export { SCHEMA_VERSION };
