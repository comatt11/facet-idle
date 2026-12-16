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

/**
 * 2 -> 3 (Phase 2). Every new field gets its default: an empty hardpoint ring
 * with the start types (Lancer, Gatling) unlocked, a fresh battery, no
 * Colossus, automation switches on, zeroed Phase 2 counters. The best run is
 * unknown for an old save: bestRunDust starts at 0 and the run in progress
 * counts from the lifetime total only on a save that has never refined (for
 * one that has, the run starts counting now, so the first Colossus is never
 * sized from several runs' Dust). Malformed input passes through for
 * validateState to report.
 */
export const migrateV2toV3 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  const stats = isObj(raw.stats) ? raw.stats : null;
  const lifetimeDust =
    stats && typeof stats.totalDustEarned === 'number' ? stats.totalDustEarned : 0;
  const refined = typeof raw.refines === 'number' && raw.refines > 0;

  if (isObj(raw.records)) out.records = { bestRunDust: 0, ...raw.records };
  out.emplacements ??= {
    loadout: [null, null, null, null, null, null],
    unlocked: ['lancer', 'gatling'],
  };
  out.colossus ??= {
    count: 0,
    family: null,
    hp: 0,
    maxHp: 0,
    nextAt: null,
    runDustStart: refined ? lifetimeDust : 0,
  };
  if (isObj(raw.run) && !('battery' in raw.run))
    out.run = {
      ...raw.run,
      battery: { gatlingRampS: 0, gatlingLode: 0, lanceStacks: 0, lanceLeftS: 0 },
    };
  if (isObj(raw.settings) && !('automation' in raw.settings))
    out.settings = {
      ...raw.settings,
      automation: { foreman: true, quartermaster: true, autoChallenge: true },
    };
  if (stats) out.stats = { fusions: 0, colossiDefeated: 0, autoTurrets: 0, autoPacks: 0, ...stats };
  return out;
};

/**
 * 3 -> 4 (turret expansion). run.vein becomes run.volley with the same timer
 * (nextInS, activeForS: a save mid-Overcharge stays mid-Volley) and no banked
 * charges. Sockets start empty, opened where the save already meets the unlock
 * (depth record 20, 2 Refines, depth record 100: the schema 4 values, as
 * literals). Every Armory type at Mark I, Auto-Volley on, zeroed counters.
 * Malformed input passes through for validateState to report.
 */
export const migrateV3toV4 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  const records = isObj(raw.records) ? raw.records : null;
  const bestDepth = records && typeof records.bestDepth === 'number' ? records.bestDepth : 0;
  const refines = typeof raw.refines === 'number' ? raw.refines : 0;

  if (isObj(raw.run) && !('volley' in raw.run)) {
    const { vein, ...run } = raw.run;
    const v = isObj(vein) ? vein : {};
    out.run = {
      ...run,
      volley: {
        nextInS: typeof v.nextInS === 'number' ? v.nextInS : 60,
        activeForS: typeof v.activeForS === 'number' ? v.activeForS : 0,
        charges: 0,
      },
    };
  }
  out.sockets ??= {
    gems: [null, null, null],
    open: [bestDepth >= 20, refines >= 2, bestDepth >= 100],
    rewarded: [],
  };
  out.armory ??= {
    marks: {
      lancer: 1,
      gatling: 1,
      mortar: 1,
      prospector: 1,
      resonator: 1,
      'prism-lance': 1,
    },
  };
  if (
    isObj(raw.settings) &&
    isObj(raw.settings.automation) &&
    !('volley' in raw.settings.automation)
  )
    out.settings = {
      ...raw.settings,
      automation: { ...raw.settings.automation, volley: true },
    };
  if (isObj(raw.stats)) out.stats = { volleysFired: 0, marksBought: 0, ...raw.stats };
  return out;
};

/**
 * 4 -> 5 (Elemental Realms). Defaults only: on the surface, nothing unlocked
 * (the realm system sets realm.unlocked from the sets on its next check), no
 * Essence, fresh rule state, the 'elemental' pack tier at zero, Auto-Refine on
 * at 5 Prisms, zeroed counters. Malformed input passes through for validateState.
 */
export const migrateV4toV5 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  out.realm ??= {
    current: null,
    attunes: 0,
    essence: 0,
    essenceEarned: 0,
    perks: [],
    sigils: [],
    sigilsPaid: [],
    visited: [],
    cycleScoreBase: 0,
    cyclePrisms: 0,
    cycleRefines: 0,
    unlocked: false,
    seeds: [],
  };
  if (isObj(raw.pity)) out.pity = { elemental: 0, ...raw.pity };
  if (isObj(raw.run)) {
    const run: Raw = { ...raw.run };
    if (isObj(run.packsOpened)) run.packsOpened = { elemental: 0, ...run.packsOpened };
    run.rules ??= { burnStacks: 0, burnDps: 0, carry: 0 };
    out.run = run;
  }
  if (isObj(raw.settings) && isObj(raw.settings.automation))
    out.settings = {
      ...raw.settings,
      automation: { autoRefine: true, autoRefineAt: 5, ...raw.settings.automation },
    };
  if (isObj(raw.stats))
    out.stats = { realmLodesBroken: 0, elementalPacksOpened: 0, seedsCollected: 0, ...raw.stats };
  return out;
};

/**
 * 5 -> 6 (E9). realm.bossWins: realms whose first realm boss was beaten (the
 * Elemental tier then unlocks every run). A save already past the attuned
 * realm's first boss this run counts as a win there.
 */
export const migrateV5toV6 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  if (isObj(raw.realm) && !Array.isArray(raw.realm.bossWins)) {
    const cur = raw.realm.current;
    const depth = isObj(raw.run) && isObj(raw.run.lode) ? raw.run.lode.depth : 0;
    const past = typeof cur === 'string' && typeof depth === 'number' && depth > 10;
    // Cycle score now counts only the attuned realm's family (E9): rebase to 0, so
    // the realm's own gems count and surface score no longer does.
    out.realm = {
      ...raw.realm,
      bossWins: past ? [cur] : [],
      ...(typeof cur === 'string' ? { cycleScoreBase: 0 } : {}),
    };
  }
  return out;
};

/** Schema 6 hardpoint type ids and the schema 7 type each became (content LEGACY_EMPLACEMENT_IDS). */
const V6_TYPE_IDS: Readonly<Record<string, string>> = {
  lancer: 'railgun',
  gatling: 'gatling',
  mortar: 'orbital',
  prospector: 'smelter',
  resonator: 'beacon',
  'prism-lance': 'tesla',
};
const V7_TYPES = ['gatling', 'railgun', 'orbital', 'smelter', 'beacon', 'tesla'] as const;
/** Run depths at which schema 7 hardpoints open (6 slots, then the Seventh Hardpoint perk's). */
const V7_OPEN_DEPTH = [50, 100, 150, 200, 250, 300, 350];

/** A schema 6 hardpoint type id as its schema 7 id; null for anything else. */
const newTypeId = (x: unknown): string | null =>
  typeof x === 'string' && Object.hasOwn(V6_TYPE_IDS, x) ? V6_TYPE_IDS[x]! : null;

/**
 * 6 -> 7 (hardpoint redesign). Every old type becomes the new type in its row
 * (LEGACY_EMPLACEMENT_IDS): loadout slots keep their position, unlocks and
 * Armory Marks move with the type. Slots now open by run depth, so the battery
 * is rebuilt: Gatling spin, Railgun timer and ult charges start at zero,
 * veterancy counts carry by slot, openSeen matches the run's depth so no
 * hardpoint.open fires for slots already open.
 */
export const migrateV6toV7 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  const emp = isObj(raw.emplacements) ? raw.emplacements : null;
  const loadout: (string | null)[] = Array.isArray(emp?.loadout) ? emp.loadout.map(newTypeId) : [];
  if (emp) {
    const unlocked: string[] = ['gatling', 'railgun'];
    if (Array.isArray(emp.unlocked))
      for (const x of emp.unlocked) {
        const id = newTypeId(x);
        if (id && !unlocked.includes(id)) unlocked.push(id);
      }
    out.emplacements = { ...emp, loadout, unlocked };
  }
  if (isObj(raw.armory) && isObj(raw.armory.marks)) {
    const old = raw.armory.marks;
    const marks: Record<string, number> = Object.fromEntries(V7_TYPES.map((t) => [t, 1]));
    for (const [k, v] of Object.entries(old)) {
      const id = newTypeId(k);
      if (id && typeof v === 'number' && Number.isInteger(v)) marks[id] = Math.max(marks[id]!, v);
    }
    out.armory = { ...raw.armory, marks };
  }
  if (isObj(raw.run)) {
    const run: Raw = { ...raw.run };
    const bat = isObj(run.battery) ? run.battery : {};
    const depth = isObj(run.lode) && typeof run.lode.depth === 'number' ? run.lode.depth : 0;
    const opensAt = V7_OPEN_DEPTH.slice(0, Math.max(6, loadout.length));
    const battery: Raw = {
      gatlingSpinS: 0,
      railgunInS: 0,
      ultCharge: [],
      ultTypes: [],
      ultLeftS: {},
      openSeen: opensAt.filter((d) => depth >= d).length,
    };
    if (Array.isArray(bat.vetLodes)) battery.vetLodes = bat.vetLodes;
    if (Array.isArray(bat.vetTypes)) battery.vetTypes = bat.vetTypes.map(newTypeId);
    if (typeof bat.vetBroken === 'number') battery.vetBroken = bat.vetBroken;
    run.battery = battery;
    out.run = run;
  }
  return out;
};

/** ELEMENTAL_WEIGHT_MULT before schema 8. */
const V7_ELEMENTAL_WEIGHT_MULT = 5;

/**
 * 7 -> 8 (R0, 120 gems per realm). Each realm now has six families; set ids,
 * gem ids and the first-build families keep their ids, so the collection and
 * every earned Sigil (realm.sigils, realm.sigilsPaid) carry over untouched.
 * Elemental weights drop from 5x to 1x, so the attuned realm's cycle score base
 * is rescaled into the new units (cycle score progress is kept).
 */
export const migrateV7toV8 = (raw: Raw): Raw => {
  const out: Raw = { ...raw };
  if (isObj(raw.realm) && typeof raw.realm.cycleScoreBase === 'number')
    out.realm = {
      ...raw.realm,
      cycleScoreBase: raw.realm.cycleScoreBase / V7_ELEMENTAL_WEIGHT_MULT,
    };
  return out;
};

/**
 * 8 -> 9 (boosters from fragments). Adds state.boosters. Set fragments are
 * derived from the collection, so a save with complete sets has them at once and
 * deals its boosters one by one; Colossus defeats so far also pay (colossiPaid 0),
 * and so do the depth-50 bosses already beaten (bossDepthPaid 0, paid on the next tick).
 * The old x2-per-set cards were derived too, so nothing else changes.
 */
export const migrateV8toV9 = (raw: Raw): Raw => ({
  ...raw,
  boosters: isObj(raw.boosters)
    ? raw.boosters
    : {
        dropFragments: 0,
        owned: [],
        offer: null,
        sinceLegendary: 0,
        colossiPaid: 0,
        bossDepthPaid: 0,
      },
});

/** Ordered list; each entry bumps schemaVersion by one. */
export const MIGRATIONS: readonly Migration[] = [
  { from: 1, to: 2, migrate: migrateV1toV2 },
  { from: 2, to: 3, migrate: migrateV2toV3 },
  { from: 3, to: 4, migrate: migrateV3toV4 },
  { from: 4, to: 5, migrate: migrateV4toV5 },
  { from: 5, to: 6, migrate: migrateV5toV6 },
  { from: 6, to: 7, migrate: migrateV6toV7 },
  { from: 7, to: 8, migrate: migrateV7toV8 },
  { from: 8, to: 9, migrate: migrateV8toV9 },
];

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
