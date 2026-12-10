/**
 * Versioned migrations. Each entry bumps schemaVersion by exactly one and runs
 * on the raw parsed object before validation. Defaults are written out as
 * literals so a migration keeps producing the same result when the engine's
 * initial state changes later.
 */
import { SCHEMA_VERSION } from '@facet/engine';

export interface Migration {
  from: number;
  to: number;
  migrate(raw: Record<string, unknown>): Record<string, unknown>;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Milestone step size in schema 1 (every 10th unique gem paid Shards on reach). */
const V1_MILESTONE_STEP = 10;

/**
 * 1 -> 2 (Phase 1). packQueue tier strings become QueuedPack objects; every new
 * field gets its default. Schema 1 paid achievement and milestone rewards on
 * unlock, so those are recorded as already claimed. Malformed input is passed
 * through for validateState to report.
 */
export const migrateV1toV2 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };

  if (Array.isArray(raw.packQueue))
    out.packQueue = raw.packQueue.map((t: unknown) =>
      typeof t === 'string' ? { tier: t, seal: null, family: null, source: 'bought' } : t,
    );

  if (isObj(raw.collection))
    out.collection = Object.fromEntries(
      Object.entries(raw.collection).map(([id, e]) => [
        id,
        isObj(e) && !('radiant' in e) ? { ...e, radiant: false } : e,
      ]),
    );

  if (isObj(raw.run) && !('lode' in raw.run))
    out.run = {
      ...raw.run,
      lode: {
        depth: 1,
        hp: 40,
        maxHp: 40,
        trait: 'plain',
        upcoming: ['plain', 'plain', 'plain'],
        skin: null,
        boss: null,
        farming: false,
        bossesCleared: 0,
      },
    };

  if (isObj(raw.stats))
    out.stats = {
      lodesBroken: 0,
      bossesBeaten: 0,
      glintsCaught: 0,
      sealedPacksOpened: 0,
      ...raw.stats,
    };

  const achievements = Array.isArray(raw.achievements) ? raw.achievements : [];
  const unique = isObj(raw.collection) ? Object.keys(raw.collection).length : 0;
  const steps = Math.floor(unique / V1_MILESTONE_STEP);
  out.trophiesClaimed ??= achievements.filter((a) => typeof a === 'string');
  out.milestonesClaimed ??= Array.from({ length: steps }, (_, i) => i + 1);
  out.records ??= { bestDepth: 0, bossDepths: [] };
  out.glint ??= { nextInS: 150, active: null, streak: 0, frenzyLeftS: 0 };
  out.commissions ??= { dayKey: null, slots: [], crateClaimed: false, daysPlayed: 0 };
  out.choices ??= [];
  out.wishlist ??= null;
  return out;
};

/** Ordered list; each entry bumps schemaVersion by one. */
export const MIGRATIONS: readonly Migration[] = [{ from: 1, to: 2, migrate: migrateV1toV2 }];

export type MigrateResult =
  | { ok: true; raw: Record<string, unknown>; migratedFrom: number | null }
  | { ok: false; error: string };

/**
 * Pure runner. Reads raw.schemaVersion (a missing or non-numeric version is
 * treated as the version that pre-dates the first migration), applies every
 * migration from that version up to `target` and sets schemaVersion on the result.
 */
export function runMigrations(
  input: Record<string, unknown>,
  migrations: readonly Migration[] = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): MigrateResult {
  const first = migrations[0]?.from ?? target;
  const declared = input.schemaVersion;
  const version = typeof declared === 'number' && Number.isFinite(declared) ? declared : first;

  if (version === target) return { ok: true, raw: input, migratedFrom: null };
  if (version > target)
    return { ok: false, error: `save is from a newer version (${version} > ${target})` };

  let raw = input;
  let v = version;
  while (v < target) {
    const step = migrations.find((m) => m.from === v);
    if (!step) return { ok: false, error: `no migration from schema version ${v}` };
    if (step.to !== v + 1)
      return { ok: false, error: `migration ${step.from}->${step.to} must bump by one` };
    try {
      raw = { ...step.migrate(raw), schemaVersion: step.to };
    } catch (e) {
      return { ok: false, error: `migration ${v}->${step.to} threw: ${(e as Error).message}` };
    }
    v = step.to;
  }
  return { ok: true, raw, migratedFrom: version };
}
