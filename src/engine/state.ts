import type { Currency, PackTier } from '@facet/content';
import { CURRENCIES, LODE_TUNING, PACK_TIERS } from '@facet/content';
import { seedState } from './rng';
import type {
  CommissionsState,
  GameState,
  GlintState,
  LodeState,
  QueuedPack,
  Records,
} from './types';
import { SCHEMA_VERSION } from './types';

/** Depth-1 Plain lode with Plain previews. The start of every run, and the v1 -> v2 default. */
export function freshLode(): LodeState {
  return {
    depth: 1,
    hp: LODE_TUNING.baseHp,
    maxHp: LODE_TUNING.baseHp,
    trait: 'plain',
    upcoming: Array.from({ length: LODE_TUNING.previewCount }, () => 'plain' as const),
    skin: null,
    boss: null,
    farming: false,
    bossesCleared: 0,
  };
}

/** First Glint after 150 s of foreground time (expansion plan: one per 150 to 300 s). */
export const FIRST_GLINT_S = 150;

export const freshGlint = (): GlintState => ({
  nextInS: FIRST_GLINT_S,
  active: null,
  streak: 0,
  frenzyLeftS: 0,
});

export const freshRecords = (): Records => ({ bestDepth: 0, bossDepths: [] });

export const freshCommissions = (): CommissionsState => ({
  dayKey: null,
  slots: [],
  crateClaimed: false,
  daysPlayed: 0,
});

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
    trophiesClaimed: [],
    milestonesClaimed: [],
    records: freshRecords(),
    glint: freshGlint(),
    commissions: freshCommissions(),
    choices: [],
    wishlist: null,
    run: {
      elapsedS: 0,
      mines: 1,
      packsOpened: zeroBy<PackTier>(PACK_TIERS),
      unlockedTiers: ['rough'],
      upgrades: {},
      bonusSlotUsed: {},
      vein: { nextInS: 60, activeForS: 0 },
      lode: freshLode(),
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
      lodesBroken: 0,
      bossesBeaten: 0,
      glintsCaught: 0,
      sealedPacksOpened: 0,
    },
  };
}

/** An unsealed queued pack. Tests, fixtures and drops build queue entries with this. */
export const queuedPack = (
  tier: PackTier,
  opts: Partial<Omit<QueuedPack, 'tier'>> = {},
): QueuedPack => ({ tier, seal: null, family: null, source: 'bought', ...opts });
