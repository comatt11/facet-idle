import type { GameState } from '@facet/engine';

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
