import type { Currency, PackTier } from '@facet/content';
import { CURRENCIES, PACK_TIERS } from '@facet/content';
import { seedState } from './rng';
import type { GameState } from './types';
import { SCHEMA_VERSION } from './types';

const zeroBy = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** A fresh save. Real, not a stub: UI threads render against this. */
export function createInitialState(opts: { now?: number; seed?: number } = {}): GameState {
  const now = opts.now ?? 0;
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    lastSeen: now,
    incomeAtSave: 0,
    rng: seedState(opts.seed ?? now),
    currencies: zeroBy<Currency>(CURRENCIES),
    packQueue: [],
    collection: {},
    pity: zeroBy<PackTier>(PACK_TIERS),
    prismPerks: {},
    prismsEarnedFromScore: 0,
    refines: 0,
    achievements: [],
    run: {
      elapsedS: 0,
      mines: 1,
      packsOpened: zeroBy<PackTier>(PACK_TIERS),
      unlockedTiers: ['rough'],
      upgrades: {},
      bonusSlotUsed: {},
      vein: { nextInS: 60, activeForS: 0 },
    },
    settings: {
      audio: { muted: false, music: 0.6, effects: 0.8 },
      reducedMotion: null,
      haptics: true,
    },
    stats: {
      totalDustEarned: 0,
      totalPacksOpened: 0,
      totalTaps: 0,
      totalShardsEarned: 0,
      playTimeS: 0,
      bestRarityFound: 0,
    },
  };
}
