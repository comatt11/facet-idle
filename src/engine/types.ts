/**
 * GameState: the single save-able state object (WP0 contract).
 * Pure data: JSON-serialisable, no classes, no functions, no Dates.
 * The engine is the only writer. UI reads it through the store's signal.
 * Bump SCHEMA_VERSION and add a migration (persistence package) on any shape change.
 */
import type {
  AchievementId,
  Currency,
  GemId,
  PackTier,
  PrismPerkId,
  UpgradeId,
} from '@facet/content';

export const SCHEMA_VERSION = 1;

/** xoshiro128** state plus a draw counter so runs are reproducible. */
export interface RngState {
  s: [number, number, number, number];
  counter: number;
}

export interface CollectionEntry {
  /** 0..MAX_STARS. 0 = owned once, no duplicates yet. */
  stars: number;
  /** Duplicates received past MAX_STARS (Star Polish feeds on these). */
  overflow: number;
  /** Unix ms of first discovery. */
  firstFound: number;
  /** False until the card is viewed in the Collection screen ("NEW" badge). */
  seen: boolean;
}

export interface Settings {
  audio: { muted: boolean; music: number; effects: number };
  /** null = follow prefers-reduced-motion; true/false override it. */
  reducedMotion: boolean | null;
  /** Haptic feedback on reveals (mobile). */
  haptics: boolean;
}

export interface Stats {
  totalDustEarned: number;
  totalPacksOpened: number;
  totalTaps: number;
  totalShardsEarned: number;
  /** Seconds of active play across all runs. */
  playTimeS: number;
  bestRarityFound: number;
}

export interface RunState {
  /** Seconds since this run started. */
  elapsedS: number;
  mines: number;
  /** Packs opened this run, per tier (drives tier unlocks). */
  packsOpened: Record<PackTier, number>;
  unlockedTiers: PackTier[];
  /** Shard tree levels. Reset on Refine. */
  upgrades: Record<UpgradeId, number>;
  /** Family Rares "+1 gem once per run" consumed flags. */
  bonusSlotUsed: Record<string, boolean>;
  /** Rich Veins timer, seconds until next vein / remaining vein duration. */
  vein: { nextInS: number; activeForS: number };
}

export interface GameState {
  schemaVersion: number;
  /** Unix ms. */
  createdAt: number;
  /** Unix ms, written on every save; offline earnings are computed from it. */
  lastSeen: number;
  /** Dust/s sampled at save time; offline earnings use this, never a recompute. */
  incomeAtSave: number;
  rng: RngState;
  currencies: Record<Currency, number>;
  /** Unopened packs, in purchase order. */
  packQueue: PackTier[];
  /** Persists through Refine. */
  collection: Record<GemId, CollectionEntry>;
  /** Packs since the last pity rarity, per tier. Persists through Refine. */
  pity: Record<PackTier, number>;
  prismPerks: Record<PrismPerkId, number>;
  /** Prisms granted from score so far; Refine grants sqrt(score/500) minus this. */
  prismsEarnedFromScore: number;
  refines: number;
  achievements: AchievementId[];
  run: RunState;
  settings: Settings;
  stats: Stats;
}

/** One revealed card in an opened pack. */
export interface RevealedCard {
  gemId: GemId;
  isNew: boolean;
  /** Stars on the gem after this card was applied. */
  starsAfter: number;
  /** Shards granted if the card shattered (duplicate past star cap or by relic rule), else 0. */
  shards: number;
  /** Dust granted instead of Shards (Philosopher's Geode), else 0. */
  dust: number;
  /** True if this slot was the pack's guaranteed or pity slot. */
  forced: boolean;
}

export interface OpenResult {
  tier: PackTier;
  cards: RevealedCard[];
  newGems: number;
  starsGained: number;
  shards: number;
  keysDropped: number;
  /** Set bonuses completed by this pack. */
  setsCompleted: string[];
}

export interface OfflineResult {
  /** Seconds credited after the cap. */
  elapsedS: number;
  /** Seconds actually away. */
  awayS: number;
  dust: number;
  /** Packs the offline Auto-Opener opened, if owned. */
  opened: OpenResult[];
}

export interface RefineResult {
  prisms: number;
  keys: number;
  scoreBefore: number;
}
