/**
 * GameState: the single save-able state object (WP0 contract).
 * Pure data: JSON-serialisable, no classes, no functions, no Dates.
 * The engine is the only writer. UI reads it through the store's signal.
 * Bump SCHEMA_VERSION and add a migration (persistence package) on any shape change.
 */
import type {
  AchievementId,
  CommissionId,
  Currency,
  Family,
  GemId,
  LodeTraitId,
  PackTier,
  PrismPerkId,
  SealId,
  UpgradeId,
} from '@facet/content';

/** 2: Phase 1 (lodes, seals, glints, trophies, commissions, Radiant). Migration in persistence. */
export const SCHEMA_VERSION = 2;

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
  /** Pushed past 5 stars with overflow duplicates (Workshop). Persists through Refine. */
  radiant: boolean;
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
  /** Lifetime lodes broken (bosses included). */
  lodesBroken: number;
  /** Lifetime boss wins. */
  bossesBeaten: number;
  glintsCaught: number;
  /** Lifetime sealed packs opened. */
  sealedPacksOpened: number;
}

/** Where a queued pack came from. Everything except 'bought' is a free pack. */
export const PACK_SOURCES = [
  'bought',
  'headStart',
  'boss',
  'geode',
  'glint',
  'haul',
  'commission',
  'crate',
  'debug',
] as const;
export type PackSource = (typeof PACK_SOURCES)[number];

/** One unopened pack. Replaces the bare tier string of schema 1. */
export interface QueuedPack {
  tier: PackTier;
  /** null = unsealed. */
  seal: SealId | null;
  /** The family of a Family seal, rolled when the seal is (so the queue can tint it); else null. */
  family: Family | null;
  source: PackSource;
}

/** A running boss fight. Null on RunState.lode while no fight runs. */
export interface BossFight {
  /** Seconds left on the timer. */
  timeLeftS: number;
  durationS: number;
  /** Seconds until the next weak point shows. */
  weakPointInS: number;
  /** Seconds the current weak point stays tappable; 0 = none showing. */
  weakPointLeftS: number;
}

/** The breakable Mine gem. Resets on Refine. */
export interface LodeState {
  /** Depth of the current lode, 1-based. Every LODE_TUNING.bossEvery-th depth is a boss. */
  depth: number;
  hp: number;
  maxHp: number;
  trait: LodeTraitId;
  /** Traits of the next lodes, nearest first (LODE_TUNING.previewCount long). */
  upcoming: LodeTraitId[];
  /** Gem the lode is drawn as (an owned gem), or null for the default look. */
  skin: GemId | null;
  /** Non-null while a boss fight runs. */
  boss: BossFight | null;
  /**
   * True when the current depth is a boss depth and the boss is not being fought:
   * the Mine breaks farm lodes of the previous depth until challengeBoss().
   */
  farming: boolean;
  /** Bosses beaten this run. */
  bossesCleared: number;
}

/** Lifetime records. Persist through Refine. */
export interface Records {
  bestDepth: number;
  /** Boss depths ever beaten (first-clear rewards are paid once per depth). Ascending. */
  bossDepths: number[];
}

export const GLINT_PRIZES = ['frenzy', 'strike', 'pack'] as const;
export type GlintPrize = (typeof GLINT_PRIZES)[number];

export interface GlintState {
  /** Foreground seconds until the next Glint spawns. */
  nextInS: number;
  /** The Glint on screen, or null. Its prize is rolled at spawn. */
  active: { leftS: number; prize: GlintPrize } | null;
  /** Consecutive catches; a miss resets it. */
  streak: number;
  /** Seconds of Frenzy left; 0 = off. */
  frenzyLeftS: number;
}

export interface CommissionSlot {
  id: CommissionId;
  progress: number;
  claimed: boolean;
  /**
   * Lifetime counter (stats) value the job counts from, for kinds that follow a
   * counter other systems own (lodes, bosses, Glints, packs, sealed packs).
   * Absent on older saves: rebuilt as counter - progress on the next hook.
   */
  base?: number;
}

export interface CommissionsState {
  /** Local day the current slots were drawn for ("2026-12-10"), or null before the first draw. */
  dayKey: string | null;
  slots: CommissionSlot[];
  /** The all-three crate for dayKey has been claimed. */
  crateClaimed: boolean;
  /** Distinct days with a draw. Every 7th pays a Key. Never reset. */
  daysPlayed: number;
}

export const CHOICE_SOURCES = ['boss', 'milestone', 'crate', 'debug'] as const;
export type ChoiceSource = (typeof CHOICE_SOURCES)[number];

/** A pending Jeweler's Choice: three gems face up, keep one. */
export interface ChoiceOffer {
  gems: GemId[];
  source: ChoiceSource;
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
  /** The breakable Mine gem (Phase 1). */
  lode: LodeState;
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
  /** Unopened packs, in arrival order. openPack(index) opens any of them. */
  packQueue: QueuedPack[];
  /** Persists through Refine. */
  collection: Record<GemId, CollectionEntry>;
  /** Packs since the last pity rarity, per tier. Persists through Refine. */
  pity: Record<PackTier, number>;
  prismPerks: Record<PrismPerkId, number>;
  /** Prisms granted from score so far; Refine grants sqrt(score/500) minus this. */
  prismsEarnedFromScore: number;
  refines: number;
  /** Unlocked achievements and trophies. */
  achievements: AchievementId[];
  /** Trophies whose reward has been claimed by hand (subset of achievements). */
  trophiesClaimed: AchievementId[];
  /** Collection milestone steps claimed (1 = 10 unique gems, 2 = 20, ...). */
  milestonesClaimed: number[];
  records: Records;
  glint: GlintState;
  commissions: CommissionsState;
  /** Pending Jeweler's Choice offers, oldest first. */
  choices: ChoiceOffer[];
  /** Gem pinned for crafting, tracked by the Next-up strip. */
  wishlist: GemId | null;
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
  /** Seal the pack carried. Absent or null = unsealed. */
  seal?: SealId | null;
  /** Where the pack came from. Absent = 'bought' (older mocks). */
  source?: PackSource;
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
  /** Return Haul: packs added to the queue for the time away. */
  haul: QueuedPack[];
  /** Lodes broken offline (depth advances, stops at the next boss). */
  lodesBroken: number;
}

export interface RefineResult {
  prisms: number;
  keys: number;
  scoreBefore: number;
}

/** Derived.lode: what the Mine screen draws. */
export interface LodeView {
  depth: number;
  /** Current HP / max HP, 0..1. */
  hpFraction: number;
  /** 0..3: cracks at 75, 50 and 25% HP. */
  crackStage: number;
  /** Damage per second the battery deals right now (a bolt's damage is its Dust). */
  damagePerSecond: number;
  /** Seconds to break the current lode at that rate; Infinity with no damage. */
  secondsToBreak: number;
  isBossDepth: boolean;
  /** Null away from a boss depth. */
  boss: {
    fighting: boolean;
    /** Seconds left in a running fight, else 0. */
    timeLeftS: number;
    /** Idle damage alone would win a fresh 30 s fight. */
    projectedWin: boolean;
    /** Estimated seconds until idle damage wins a fight (0 = now); Infinity if never. */
    readyInS: number;
  } | null;
}

/** Screens a goal can jump to. Matches the UI's ScreenId values. */
export type GoalScreen = 'mine' | 'packs' | 'collection' | 'upgrades' | 'refine' | 'settings';

export const GOAL_KINDS = [
  'seam',
  'tierUnlock',
  'bossReady',
  'setNearlyDone',
  'wishlistCraft',
  'trophyClaim',
  'choicePending',
  'commission',
  'refine',
] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

/** One Next-up strip entry. Derived.nextGoals is sorted best first. */
export interface Goal {
  kind: GoalKind;
  /** Short line for the strip, e.g. "2 turrets to the next Seam". */
  label: string;
  /** 0..1 toward the goal. */
  progress: number;
  /** Actionable right now (strip pulses once when this turns true). */
  reachable: boolean;
  screen: GoalScreen;
}
