import type { GameState } from '@facet/engine';
import { decodeImport, encodeExport } from './export';
import { runMigrations } from './migrations';
import { validateState } from './validate';
import type { LoadResult, SaveManager, StorageAdapter } from './types';

export const SAVE_KEY = 'facet.save';
export const BACKUP_KEY = 'facet.save.backup';
export const SAVE_DEBOUNCE_MS = 1000;

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Parse, migrate in order to SCHEMA_VERSION, then validate. Never throws. */
export function deserialize(raw: string): LoadResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { ok: false, reason: 'corrupt', error: `invalid JSON: ${(e as Error).message}`, raw };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    return { ok: false, reason: 'corrupt', error: 'save is not an object', raw };

  const migrated = runMigrations(parsed as Record<string, unknown>);
  if (!migrated.ok) return { ok: false, reason: 'invalid', error: migrated.error, raw };

  const errors = validateState(migrated.raw);
  if (errors.length > 0)
    return { ok: false, reason: 'invalid', error: errors.slice(0, 5).join('; '), raw };

  return {
    ok: true,
    state: migrated.raw as unknown as GameState,
    migratedFrom: migrated.migratedFrom,
  };
}

export interface SaveManagerOptions {
  /** Clock, injectable for tests. Defaults to Date.now. */
  now?: () => number;
  /** Timer, injectable for tests. Defaults to setTimeout. */
  schedule?: (fn: () => void, ms: number) => void;
}

export function createSaveManager(
  adapter: StorageAdapter,
  opts: SaveManagerOptions = {},
): SaveManager {
  const now = opts.now ?? (() => Date.now());
  const schedule = opts.schedule ?? ((fn, ms) => void setTimeout(fn, ms));

  let pending: { state: GameState; income: number } | null = null;
  let cooldownUntil = 0;
  let timerArmed = false;

  const write = (state: GameState, income: number) => {
    const t = now();
    const stamped: GameState = { ...state, lastSeen: t, incomeAtSave: Math.max(0, income) };
    adapter.set(SAVE_KEY, serialize(stamped));
    cooldownUntil = t + SAVE_DEBOUNCE_MS;
    pending = null;
  };

  const drain = () => {
    timerArmed = false;
    if (pending) write(pending.state, pending.income);
  };

  return {
    load() {
      const raw = adapter.get(SAVE_KEY);
      if (raw === null) return { ok: false, reason: 'missing' };
      const result = deserialize(raw);
      // A save that fails after migration is kept so the player is never silently reset.
      if (!result.ok) adapter.set(BACKUP_KEY, raw);
      return result;
    },
    save(state, income) {
      const t = now();
      if (t >= cooldownUntil && !timerArmed) {
        write(state, income);
        return;
      }
      pending = { state, income };
      if (!timerArmed) {
        timerArmed = true;
        schedule(drain, Math.max(0, cooldownUntil - t));
      }
    },
    flush(state, income) {
      write(state, income);
    },
    exportSave(state) {
      return encodeExport(serialize({ ...state, lastSeen: now() }));
    },
    importSave(encoded) {
      const json = decodeImport(encoded);
      if (json === null)
        return { ok: false, reason: 'corrupt', error: 'not base64 or JSON', raw: encoded };
      return deserialize(json);
    },
    hardReset() {
      const current = adapter.get(SAVE_KEY);
      if (current !== null) adapter.set(BACKUP_KEY, current);
      adapter.remove(SAVE_KEY);
      pending = null;
    },
  };
}
