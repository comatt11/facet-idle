/**
 * Mocked openPack results for WP3 development and the debug panel. WP2 owns the
 * real roll; this only produces plausible OpenResult shapes against a tiny
 * self-contained gem catalog, so the opening UI can run before WP1/WP2 land.
 */
import type { Content, GemDef, PackTier, Rarity } from '@facet/content';
import { RARITIES, SHATTER_SHARDS, SURFACE_CUTS, SURFACE_FAMILIES } from '@facet/content';
import type { OpenResult, RevealedCard } from '@facet/engine';
import { createRng, seedState } from '@facet/engine';
import { rarityIndex } from './rarity';

const COLORS: Record<string, readonly [string, string]> = {
  ember: ['#ff6a3d', '#ffb347'],
  tide: ['#3d8bff', '#7fe0ff'],
  verdant: ['#3ddc84', '#b4ff9a'],
  storm: ['#9b5cff', '#e0b3ff'],
  umbra: ['#2b2740', '#6c6a8a'],
  lumen: ['#f5f3ff', '#cfe8ff'],
};

const NAMES: Record<Rarity, string[]> = {
  common: ['Chip', 'Pebble', 'Flake', 'Grain', 'Shard', 'Bead'],
  uncommon: ['Quartz', 'Agate', 'Jasper', 'Calcite', 'Garnet'],
  rare: ['Sapphire', 'Emerald', 'Ruby', 'Amethyst'],
  epic: ['Star Sapphire', 'Fire Opal', 'Tanzanite'],
  legendary: ['Heart of the Forge'],
  mythic: ['The Prism Eternal'],
};

/** Two gems per family per rarity is enough to exercise every treatment. */
export const MOCK_GEMS: readonly GemDef[] = SURFACE_FAMILIES.flatMap((family, fi) =>
  RARITIES.flatMap((rarity, ri) =>
    (NAMES[rarity] ?? [])
      .slice(0, rarity === 'legendary' || rarity === 'mythic' ? 1 : 2)
      .map((name, ni): GemDef => ({
        id: `mock-${family}-${rarity}-${ni}`,
        name: `${family[0]!.toUpperCase()}${family.slice(1)} ${name}`,
        family,
        rarity,
        cut: SURFACE_CUTS[(fi + ri + ni) % SURFACE_CUTS.length]!,
        colors: COLORS[family]!,
        flavor: 'A placeholder gem for the opening animation.',
      })),
  ),
);

const WEIGHTS: Record<PackTier, Record<Rarity, number>> = {
  rough: { common: 0.7, uncommon: 0.25, rare: 0.05, epic: 0, legendary: 0, mythic: 0 },
  polished: { common: 0.5, uncommon: 0.32, rare: 0.15, epic: 0.03, legendary: 0, mythic: 0 },
  brilliant: { common: 0.3, uncommon: 0.35, rare: 0.24, epic: 0.09, legendary: 0.02, mythic: 0 },
  royal: { common: 0.1, uncommon: 0.25, rare: 0.35, epic: 0.2, legendary: 0.08, mythic: 0.02 },
  relic: { common: 0, uncommon: 0, rare: 0.3, epic: 0.4, legendary: 0.22, mythic: 0.08 },
  elemental: { common: 0, uncommon: 0.1, rare: 0.3, epic: 0.35, legendary: 0.18, mythic: 0.07 },
};
const GEMS_PER_PACK: Record<PackTier, number> = {
  rough: 3,
  polished: 4,
  brilliant: 5,
  royal: 6,
  relic: 4,
  elemental: 5,
};

export interface MockOpenOptions {
  seed?: number;
  /** Force at least one card of this rarity (debug "force rarity"). */
  forceBest?: Rarity | null;
  /** Gem ids the player already owns; duplicates roll stars/shatter. */
  owned?: Record<string, number>;
}

let autoSeed = 1;

/** Produce one OpenResult for a tier. Deterministic for a given seed. */
export function mockOpen(tier: PackTier, opts: MockOpenOptions = {}): OpenResult {
  const rng = createRng(seedState(opts.seed ?? autoSeed++));
  const weights = WEIGHTS[tier];
  const n = GEMS_PER_PACK[tier];
  const owned = { ...(opts.owned ?? {}) };
  const cards: RevealedCard[] = [];
  for (let i = 0; i < n; i++) {
    let rarity = RARITIES[rng.weighted(RARITIES.map((r) => weights[r]))]!;
    const forced = opts.forceBest != null && i === n - 1 && !cards.some((c) => c.forced);
    if (forced) rarity = opts.forceBest!;
    const pool = MOCK_GEMS.filter((g) => g.rarity === rarity);
    const gem = pool[rng.int(pool.length)]!;
    const had = owned[gem.id];
    const isNew = had === undefined;
    let starsAfter = 0;
    let shards = 0;
    if (isNew) owned[gem.id] = 0;
    else if (had < 5) starsAfter = owned[gem.id] = had + 1;
    else {
      starsAfter = 5;
      shards = SHATTER_SHARDS[rarity];
    }
    cards.push({ gemId: gem.id, isNew, starsAfter, shards, dust: 0, forced });
  }
  const best = cards.reduce((b, c) => Math.max(b, rarityIndex(gemById(c.gemId).rarity)), 0);
  return {
    tier,
    cards,
    newGems: cards.filter((c) => c.isNew).length,
    starsGained: cards.filter((c) => !c.isNew && c.shards === 0).length,
    shards: cards.reduce((s, c) => s + c.shards, 0),
    keysDropped: best >= rarityIndex('legendary') ? 1 : 0,
    setsCompleted: [],
  };
}

export const mockOpenMany = (tier: PackTier, count: number, opts: MockOpenOptions = {}) =>
  Array.from({ length: count }, (_, i) =>
    mockOpen(tier, { ...opts, seed: (opts.seed ?? autoSeed++) + i * 7919 }),
  );

const byId = new Map(MOCK_GEMS.map((g) => [g.id, g]));

export function gemById(id: string): GemDef {
  const g = byId.get(id);
  if (!g) throw new Error(`mock gem not found: ${id}`);
  return g;
}

/** Resolve a gem from the real catalog first, then the mock one. */
export const makeGemResolver =
  (content: Content) =>
  (id: string): GemDef =>
    content.gems.find((g) => g.id === id) ?? gemById(id);
