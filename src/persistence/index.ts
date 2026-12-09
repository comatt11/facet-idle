/**
 * persistence package (WP0 contract). Owns serialize/deserialize, migrations,
 * the storage adapter, export/import and offline maths. Depends on engine and
 * content. WP6 implements the stubs.
 */
import type { Content } from '@facet/content';
import type { GameState, OfflineResult } from '@facet/engine';
import { NotImplementedError, SCHEMA_VERSION } from '@facet/engine';

export const SAVE_KEY = 'facet.save';
export const BACKUP_KEY = 'facet.save.backup';

/** Minimal storage surface so tests can inject a Map-backed adapter. */
export interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export type LoadResult =
  | { ok: true; state: GameState; migratedFrom: number | null }
  | { ok: false; reason: 'missing' }
  | { ok: false; reason: 'corrupt' | 'invalid'; error: string; raw: string };

export interface Migration {
  from: number;
  to: number;
  migrate(raw: Record<string, unknown>): Record<string, unknown>;
}

/** Ordered list; each entry bumps schemaVersion by one. */
export const MIGRATIONS: readonly Migration[] = [];

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Parse, migrate in order to SCHEMA_VERSION, then validate. Never throws. */
export function deserialize(_raw: string): LoadResult {
  throw new NotImplementedError('deserialize');
}

/** Structural validation of a (migrated) raw object. [] when valid. */
export function validateState(_raw: unknown): string[] {
  throw new NotImplementedError('validateState');
}

export function createMemoryAdapter(): StorageAdapter {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
  };
}

export function createLocalStorageAdapter(): StorageAdapter {
  return {
    get: (k) => localStorage.getItem(k),
    set: (k, v) => localStorage.setItem(k, v),
    remove: (k) => localStorage.removeItem(k),
  };
}

export interface SaveManager {
  load(): LoadResult;
  /** Debounced to one write per second. Stamps lastSeen and incomeAtSave. */
  save(state: GameState, incomePerSecond: number): void;
  /** Immediate write, used on visibilitychange and before unload. */
  flush(state: GameState, incomePerSecond: number): void;
  /** Base64 of the JSON. */
  exportSave(state: GameState): string;
  /** Validates; returns the parsed state without applying it, so the UI can show a diff. */
  importSave(encoded: string): LoadResult;
  hardReset(): void;
}

export function createSaveManager(_adapter: StorageAdapter): SaveManager {
  throw new NotImplementedError('createSaveManager');
}

/**
 * Offline earnings. elapsed = clamp(now - lastSeen, 0, cap); dust = elapsed * incomeAtSave * rate.
 * Pure so it can be unit tested; the engine's collectOffline applies the result.
 */
export function computeOffline(
  _state: GameState,
  _nowMs: number,
  _content: Content,
): OfflineResult {
  throw new NotImplementedError('computeOffline');
}

export { SCHEMA_VERSION };
