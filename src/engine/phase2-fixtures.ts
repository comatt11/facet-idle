/**
 * Phase 2 fixtures (Y0). UI threads (Y2 emplacements ring, Y3 Fusion grid,
 * Y4 automation switches, Y5 Colossus bar) render against these through
 * store.actions.replaceState(...) until the real systems land. Pure data
 * builders, deterministic, no clock.
 */
import type { Content, EmplacementTypeId, Family, GemDef, Rarity } from '@facet/content';
import { HARDPOINT_COUNT, HARDPOINT_OPEN_DEPTH, RARITIES, SHATTER_SHARDS } from '@facet/content';
import type { Phase1FixtureOptions } from './phase1-fixtures';
import { phase1FixtureState } from './phase1-fixtures';
import { EXTRA_HARDPOINT_OPEN_DEPTH } from './systems/emplacements';
import type {
  BatteryState,
  BulkOpen,
  ColossusState,
  EmplacementsState,
  FusionLink,
  GameState,
  OpenResult,
  RevealedCard,
} from './types';

/** Fixture clock: matches phase1FixtureState's createdAt. */
export const FIXTURE_NOW = 1_765_000_000_000;

/** Loadout of the three plan archetypes plus a mixed ring. */
type Loadout = (EmplacementTypeId | null)[];
export const FIXTURE_LOADOUTS: Readonly<{
  boss: Loadout;
  rush: Loadout;
  farm: Loadout;
  mixed: Loadout;
}> = {
  boss: ['orbital', 'beacon', 'railgun', null, null, null],
  rush: ['gatling', 'tesla', 'gatling', 'railgun', null, null],
  farm: ['smelter', 'beacon', 'smelter', null, null, null],
  mixed: ['railgun', 'gatling', 'beacon', 'orbital', 'smelter', 'tesla'],
};

export function fixtureEmplacements(
  loadout: Loadout = FIXTURE_LOADOUTS.mixed,
  unlocked: EmplacementTypeId[] = ['gatling', 'railgun', 'orbital', 'smelter', 'beacon'],
): EmplacementsState {
  // 6 slots, 7 when the fixture passes a seventh (Seventh Hardpoint perk).
  const n = Math.min(
    HARDPOINT_COUNT + EXTRA_HARDPOINT_OPEN_DEPTH.length,
    Math.max(HARDPOINT_COUNT, loadout.length),
  );
  const l = loadout.slice(0, n);
  while (l.length < n) l.push(null);
  return { loadout: l, unlocked: [...unlocked] };
}

export function fixtureBattery(o: Partial<BatteryState> = {}): BatteryState {
  return {
    gatlingSpinS: 6,
    railgunInS: 2,
    ultCharge: [],
    ultTypes: [],
    ultLeftS: {},
    openSeen: 0,
    ...o,
  };
}

export interface ColossusFixtureOptions {
  family?: Family;
  /** 0..1 HP left, default 0.62. */
  hpFraction?: number;
  maxHp?: number;
  number?: number;
  /** 'down': none up, the next arrives `nextInMs` after FIXTURE_NOW. */
  state?: 'up' | 'down';
  nextInMs?: number;
}

export function fixtureColossus(o: ColossusFixtureOptions = {}): ColossusState {
  const maxHp = o.maxHp ?? 3 * 2.4e9;
  if (o.state === 'down')
    return {
      count: o.number ?? 1,
      family: null,
      hp: 0,
      maxHp: 0,
      nextAt: FIXTURE_NOW + (o.nextInMs ?? 3 * 24 * 3600 * 1000),
      runDustStart: 0,
    };
  return {
    count: o.number ?? 1,
    family: o.family ?? 'umbra',
    hp: maxHp * (o.hpFraction ?? 0.62),
    maxHp,
    nextAt: null,
    runDustStart: 0,
  };
}

export interface Phase2FixtureOptions extends Phase1FixtureOptions {
  /** Turrets owned this run (default 23). */
  mines?: number;
  /** Run lode depth, at least; decides how many hardpoints are open (default 200: four). */
  depth?: number;
  loadout?: (EmplacementTypeId | null)[];
  unlocked?: EmplacementTypeId[];
  battery?: Partial<BatteryState>;
  colossus?: ColossusFixtureOptions;
  /** Owned automation perk ids with levels, e.g. { foreman: 1, 'deep-start': 2 }. */
  perks?: Record<string, number>;
}

/**
 * A mid-game save with Phase 2 on top of phase1FixtureState: four hardpoints
 * open (run depth 200) with the mixed loadout, a Gatling mid-spin, a Colossus at
 * 62% HP, a best run of 2.4B Dust, Refine 3.
 */
export function phase2FixtureState(content: Content, o: Phase2FixtureOptions = {}): GameState {
  const s = phase1FixtureState(content, o);
  s.run.mines = o.mines ?? 23;
  s.emplacements = fixtureEmplacements(o.loadout, o.unlocked);
  // Four hardpoints open: the run is at depth 200 (HARDPOINT_OPEN_DEPTH[3]) unless deeper.
  s.run.lode = {
    ...s.run.lode,
    depth: Math.max(s.run.lode.depth, o.depth ?? HARDPOINT_OPEN_DEPTH[3]!),
  };
  s.run.battery = fixtureBattery({ openSeen: 0, ...o.battery });
  s.colossus = fixtureColossus(o.colossus);
  s.records = { ...s.records, bestDepth: 72, bestRunDust: 2.4e9 };
  s.refines = 3;
  s.prismPerks = { ...s.prismPerks, ...o.perks };
  s.stats = { ...s.stats, fusions: 11, colossiDefeated: 0, autoTurrets: 140, autoPacks: 36 };
  return s;
}

/** Run depth at which exactly `open` hardpoints are open. */
export const depthForOpenHardpoints = (open: number): number => {
  const at = [...HARDPOINT_OPEN_DEPTH, ...EXTRA_HARDPOINT_OPEN_DEPTH];
  return open <= 0 ? 1 : at[Math.min(open, at.length) - 1]!;
};

const card = (gem: GemDef, shards: number): RevealedCard => ({
  gemId: gem.id,
  isNew: false,
  starsAfter: 5,
  shards,
  dust: 0,
  forced: false,
});

/**
 * A 10-pack bulk open with a two-link fusion chain for the Fusion grid lab:
 * three shattered Commons fuse into an Uncommon, which joins two shattered
 * Uncommons and fuses into a Rare. Card data only: the collection is not
 * touched, so render it against any state.
 */
export function fixtureBulkWithFusion(content: Content): BulkOpen {
  const byRarity = (r: Rarity) => content.gems.filter((g) => g.family !== null && g.rarity === r);
  const commons = byRarity('common');
  const uncommons = byRarity('uncommon');
  const rares = byRarity('rare');
  const results: OpenResult[] = Array.from({ length: 10 }, (_, p) => {
    const cards = [0, 1, 2, 3].map((c) => {
      const g = (p * 4 + c) % 3 === 0 ? uncommons : commons;
      const gem = g[(p * 4 + c) % g.length]!;
      return card(gem, SHATTER_SHARDS[gem.rarity]);
    });
    return {
      tier: 'brilliant',
      seal: null,
      source: 'bought',
      cards,
      newGems: 0,
      starsGained: 0,
      shards: cards.reduce((a, c) => a + c.shards, 0),
      keysDropped: 0,
      setsCompleted: [],
    };
  });
  const out = (gem: GemDef | undefined, isNew: boolean): RevealedCard => ({
    gemId: gem?.id ?? '',
    isNew,
    starsAfter: isNew ? 0 : 3,
    shards: 0,
    dust: 0,
    forced: false,
  });
  const fusions: FusionLink[] = [
    {
      from: 'common',
      inputs: [
        { pack: 0, card: 1 },
        { pack: 0, card: 2 },
        { pack: 1, card: 0 },
      ],
      output: out(uncommons[0], false),
      chain: 1,
    },
    {
      from: 'uncommon',
      inputs: [{ fusion: 0 }, { pack: 0, card: 0 }, { pack: 0, card: 3 }],
      output: out(rares[0], true),
      chain: 2,
    },
  ];
  // Fused cards pay no Shards.
  for (const f of fusions)
    for (const i of f.inputs)
      if ('pack' in i)
        results[i.pack]!.cards[i.card] = { ...results[i.pack]!.cards[i.card]!, shards: 0 };
  for (const r of results) r.shards = r.cards.reduce((a, c) => a + c.shards, 0);
  return { results, fusions };
}

/** The rarity after `r` (Mythic stays Mythic). */
export const nextRarity = (r: Rarity): Rarity =>
  RARITIES[Math.min(RARITIES.indexOf(r) + 1, RARITIES.length - 1)]!;
