/**
 * GameState: the single save-able state object (WP0 contract).
 * Pure data: JSON-serialisable, no classes, no functions, no Dates.
 * The engine is the only writer. UI reads it through the store's signal.
 * Bump SCHEMA_VERSION and add a migration (persistence package) on any shape change.
 */
import type {
  AchievementId,
  BoosterEffectId,
  BoosterRarity,
  CommissionId,
  Currency,
  ElementalFamily,
  EmplacementTypeId,
  EssencePerkId,
  Family,
  FocusSocketUnlock,
  GemId,
  LodeTraitId,
  PackTier,
  PrismPerkId,
  Rarity,
  RealmId,
  RealmRuleId,
  SealId,
  UpgradeId,
} from '@facet/content';

/**
 * 2: Phase 1 (lodes, seals, glints, trophies, commissions, Radiant).
 * 3: Phase 2 (emplacements, battery, Colossus, automation settings, bestRunDust).
 * 4: Turret expansion (sockets, armory, run.vein -> run.volley, Auto-Volley setting).
 * 5: Elemental Realms (realm, run.rules, 'elemental' pack tier, Auto-Refine settings, 3 Stats counters).
 * 6: Realm integration (realm.bossWins, cycleScoreBase rebase).
 * 7: Hardpoint redesign (new type ids, depth-opened slots, ults; battery fields replaced).
 * 8: Realms of 120 gems (six families per realm, Spectrum/Treasury sets, 1x elemental weights; cycleScoreBase rescaled).
 * 9: Boosters from fragments (state.boosters: drop fragments, owned boosters, the pending offer).
 * Migrations in persistence.
 */
export const SCHEMA_VERSION = 9;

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
  /** Phase 2 automation perks: each runs only when owned and switched on here. */
  automation: AutomationSettings;
}

export interface AutomationSettings {
  foreman: boolean;
  quartermaster: boolean;
  autoChallenge: boolean;
  /** Auto-Volley: fire a Volley as soon as a charge is ready (today's Overcharge cycle). Default on. */
  volley: boolean;
  /** Elemental Realms: Auto-Refine (Essence perk) switch. Default on; runs only when owned. */
  autoRefine: boolean;
  /** Auto-Refine fires when a Refine would grant at least this many Prisms. Default 5. */
  autoRefineAt: number;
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
  // Phase 2
  /** Lifetime Fusion Press fusions (each chain link counts). */
  fusions: number;
  colossiDefeated: number;
  /** Turrets bought by Foreman. */
  autoTurrets: number;
  /** Packs bought by Quartermaster. */
  autoPacks: number;
  // Turret expansion
  /** Lifetime Volleys fired (automatic and manual). */
  volleysFired: number;
  /** Lifetime Armory Marks bought. */
  marksBought: number;
  // Elemental Realms
  /** Lifetime lodes broken in realm layers (bosses included). */
  realmLodesBroken: number;
  /** Lifetime Elemental packs opened. */
  elementalPacksOpened: number;
  /** Lifetime Seeds collected (Growth). */
  seedsCollected: number;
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
  'colossus',
  'deepStart',
  /** First-socket reward of a family (turret expansion, T1). */
  'socket',
  /** Turret expansion (T2): Armory Mark III reward. */
  'armory',
  /** Elemental Realms: the scripted first Elemental pack of an Attune. */
  'attune',
  /** Elemental Realms: a ripe Seed (Growth). */
  'seed',
  /** Hardpoint redesign: a Gold Rush ult drop. */
  'ult',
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
  /**
   * Elemental Realms (Freeze): seconds the timer stays paused. Absent or 0 = running.
   * Set by a weak-point tap when Mods.damage.weakTapPauseS > 0.
   */
  pausedS?: number;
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
  /** Dust earned in the last finished run (set on Refine and Attune; name kept for saves). Sizes the Colossus. */
  bestRunDust: number;
}

/**
 * Hardpoint ring (Phase 2). The loadout is the player's pick per slot and is
 * kept across Refines; a slot only fires once the run reaches its depth
 * (HARDPOINT_OPEN_DEPTH, schema 7). Persists through Refine.
 */
export interface EmplacementsState {
  /** HARDPOINT_COUNT entries. null = empty slot. */
  loadout: (EmplacementTypeId | null)[];
  /** Types unlocked for placement (permanent). */
  unlocked: EmplacementTypeId[];
}

/**
 * Per-run hardpoint state that changes while turrets fire. Resets on Refine.
 * Schema 7 (hardpoint redesign) replaced the Gatling ramp and Prism Lance
 * stacks with the Gatling spin, the Railgun timer and the ults.
 */
export interface BatteryState {
  /** Seconds the Gatling has been spinning (0..spinS). Kept through breaks; a failed boss resets it. */
  gatlingSpinS: number;
  /** Seconds until the next Railgun slug. */
  railgunInS: number;
  /** Ult charge per slot, 0..1 (one entry per hardpoint). 1 = ready. */
  ultCharge: number[];
  /** The type each ultCharge belongs to; a different type in the slot restarts it. */
  ultTypes: (EmplacementTypeId | null)[];
  /** Seconds left of each timed ult firing now (Bullet Storm, Gold Rush, Storm Cage). */
  ultLeftS: Partial<Record<EmplacementTypeId, number>>;
  /** Hardpoints open at the last tick (hardpoint.open fires when this grows). */
  openSeen: number;
  /**
   * Veterancy: lodes broken this run per slot while its current type stood
   * there (one entry per hardpoint). Optional: older saves start at zero.
   */
  vetLodes?: number[];
  /** The type each vetLodes count belongs to; a different type restarts that slot. */
  vetTypes?: (EmplacementTypeId | null)[];
  /** stats.lodesBroken at the last count. */
  vetBroken?: number;
}

/** The Colossus (Phase 2): one huge gem that takes days. Survives Refine. */
export interface ColossusState {
  /** Colossi spawned so far; the current one is number `count`. 0 = none yet. */
  count: number;
  /** Family of the Colossus on screen; null when none is up. */
  family: Family | null;
  hp: number;
  maxHp: number;
  /** Unix ms when the next Colossus arrives; null while one is up or before the first. */
  nextAt: number | null;
  /** stats.totalDustEarned when this run started (best-run tracking). */
  runDustStart: number;
}

/**
 * Gem Sockets (turret expansion): owned gems socketed into the basic battery.
 * Socketing consumes nothing. Persists through Refine.
 */
export interface SocketsState {
  /** FOCUS_SOCKET_COUNT entries: the socketed gem, or null. No two share a family. */
  gems: (GemId | null)[];
  /** FOCUS_SOCKET_COUNT flags: socket i has opened (FOCUS_SOCKET_UNLOCKS[i]). Permanent. */
  open: boolean[];
  /** Families whose first-socket reward pack has been paid, in pay order. */
  rewarded: Family[];
}

/** Armory (turret expansion): permanent Marks per hardpoint type. Survives Refine. */
export interface ArmoryState {
  /** Mark per type, 1..MARK_MAX. Every type starts at Mark I. */
  marks: Record<EmplacementTypeId, number>;
}

/**
 * Volley (turret expansion): the Overcharge burst as a charge. Replaces the
 * schema 3 run.vein timer and keeps its fields. Resets on Refine.
 */
export interface VolleyState {
  /** Seconds until the meter fills the next charge. */
  nextInS: number;
  /** Seconds left of the Volley firing now; 0 = none. */
  activeForS: number;
  /** Charges banked, 0..Mods.volley.bank. Auto-Volley fires instead of banking. */
  charges: number;
}

// ---------------------------------------------------------------------------
// Elemental Realms (schema 5, E0)
// ---------------------------------------------------------------------------

/** A Seed (Growth): ripens into a Bloom-sealed pack. Survives Refine; cleared by Attune. */
export interface SeedState {
  /** Seconds until it is ripe; 0 = ripe, waiting to be collected. */
  ripensInS: number;
}

/**
 * The second prestige. Persists through Refine. Attune resets the run, Prisms
 * and Prism perks (see the plan's "What resets") and sets the realm.
 */
export interface RealmState {
  /** Realm attuned now; null on the surface (before the first Attune). */
  current: RealmId | null;
  /** Lifetime Attunes. */
  attunes: number;
  /** Unspent Essence. Never reset. */
  essence: number;
  /** Lifetime Essence earned. */
  essenceEarned: number;
  /** Essence perks owned (one-time). Never reset. */
  perks: EssencePerkId[];
  /** Realms whose Complete set has been made: the Sigil (rule at SIGIL_STRENGTH elsewhere). Earn order. */
  sigils: RealmId[];
  /** Sigils whose first-completion Essence has been paid (ESSENCE_PER_FIRST_SIGIL). */
  sigilsPaid: RealmId[];
  /** Realms ever attuned, in first-visit order. */
  visited: RealmId[];
  /** Realms whose first realm-layer boss has been beaten: their Elemental tier unlocks at the start of every run (schema 6). */
  bossWins: RealmId[];
  /** Collection score at the last Attune; cycle score = score - this. 0 before the first Attune. */
  cycleScoreBase: number;
  /** Prisms granted from cycle score since the last Attune (prismsEarnedFromScore's role in a realm). */
  cyclePrisms: number;
  /** Refines since the last Attune (state.refines stays lifetime). */
  cycleRefines: number;
  /** Attune unlocked (all surface sets complete once). Permanent. */
  unlocked: boolean;
  /** Seeds growing or ripe (Growth). */
  seeds: SeedState[];
}

/** Per-run realm rule state (E3). Resets on Refine and Attune. */
export interface RuleRunState {
  /** Burn: stacks on the current lode. */
  burnStacks: number;
  /** Burn: damage per second the stacks deal. */
  burnDps: number;
  /** Flow: damage carried into the next lode, not yet dealt. */
  carry: number;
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
  /**
   * Pack supply position after the last Dust pack bought this run, in packs
   * (economy.packSupplyDebt). Absent until the first purchase of the run.
   */
  packHeat?: number;
  /** Shard tree levels. Reset on Refine. */
  upgrades: Record<UpgradeId, number>;
  /** Family Rares "+1 gem once per run" consumed flags. */
  bonusSlotUsed: Record<string, boolean>;
  /** Volley meter, banked charges and the burst in progress (was run.vein). */
  volley: VolleyState;
  /** The breakable Mine gem (Phase 1). */
  lode: LodeState;
  /** Gatling ramp and Prism Lance stacks (Phase 2). */
  battery: BatteryState;
  /** Realm rule state (Elemental Realms, E3). */
  rules: RuleRunState;
}

/** Where booster fragments came from. */
export type BoosterFragmentSource = 'set' | 'pack' | 'boss' | 'colossus';

/** One booster: an effect at a rarity. Permanent. */
export interface OwnedBooster {
  effect: BoosterEffectId;
  rarity: BoosterRarity;
}

/** A formed booster waiting for the player to keep one of its effects. */
export interface BoosterOffer {
  rarity: BoosterRarity;
  /** BOOSTER_OFFER_SIZE distinct effects, face up. */
  effects: BoosterEffectId[];
}

/**
 * Boosters (schema 9). Set fragments are derived from the collection; only drop
 * fragments are stored. Persists through Refine and Attune.
 */
export interface BoostersState {
  /** Fragments from drops (packs, boss wins, Colossus). */
  dropFragments: number;
  /** Boosters kept, in the order formed. */
  owned: OwnedBooster[];
  /** The booster being formed, or null. One at a time. */
  offer: BoosterOffer | null;
  /** Boosters formed in a row below Legendary (pity). */
  sinceLegendary: number;
  /** stats.colossiDefeated already paid a fragment. */
  colossiPaid: number;
  /** Deepest BOOSTER_DROPS.bossDepthStep boss depth that has paid its fragment. */
  bossDepthPaid: number;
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
  // Phase 2
  emplacements: EmplacementsState;
  colossus: ColossusState;
  // Turret expansion
  sockets: SocketsState;
  armory: ArmoryState;
  // Elemental Realms
  realm: RealmState;
  // Boosters (schema 9)
  boosters: BoostersState;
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
  /** What this card moved on its gem, as of the moment it was applied. Absent on older mocks. */
  step?: CardStep;
}

/**
 * The rung a card moved on its gem's ladder: new, a star, the Radiant charge
 * (duplicates past the star cap before Radiant), or Lustre (duplicates after Radiant).
 */
export interface CardStep {
  kind: 'new' | 'star' | 'radiant' | 'lustre';
  /** Progress after this card toward `need`: stars or Radiant duplicates (Lustre: the level). */
  have: number;
  need: number;
  /** Lustre level after this card (0 for other kinds). */
  level: number;
  /** This card completed a rung: reached the star cap, filled the Radiant charge, or raised Lustre (always). */
  levelUp: boolean;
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
  /** Damage dealt to the Colossus while away (Phase 2). */
  colossusDamage: number;
}

export interface RefineResult {
  prisms: number;
  keys: number;
  scoreBefore: number;
}

/** What attune(realm) returns (and attune.done carries). */
export interface AttuneResult {
  /** Realm entered. */
  realm: RealmId;
  /** Realm left, or null from the surface. */
  from: RealmId | null;
  /** Essence granted: formula part plus first-Sigil bonuses not yet paid. */
  essence: number;
  /** Prisms (held) that the Attune cleared. */
  prismsReset: number;
  /** Packs granted on arrival (the scripted first Elemental pack; Head of the Line commons). */
  packs: QueuedPack[];
  /** First time in this realm. */
  firstVisit: boolean;
}

/** Derived.lode: what the Mine screen draws. */
export interface LodeView {
  depth: number;
  /** Family of the layer the lode sits in (10 depths per layer: surface families in order; a realm's family leads the cycle while attuned). */
  family: Family;
  /** The layer is the attuned realm's layer (its family is elemental). */
  realmLayer: boolean;
  /** That family's mastery from the collection, 0..1. */
  mastery: number;
  /** Damage multiplier the mastery gives in this layer (1 + masteryDamage x mastery). */
  masteryMult: number;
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

/**
 * Where a goal's tap lands: a UI tab, or a segment of one (sets and workshop are
 * Collection segments; prisms is the Goals segment with Refine and Prism perks).
 */
export type GoalScreen =
  | 'mine'
  | 'packs'
  | 'collection'
  | 'sets'
  | 'workshop'
  | 'upgrades'
  | 'prisms'
  | 'goals'
  /** Elemental Realms: the Goals > Realms segment. */
  | 'realms';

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
  // Phase 2
  'hardpoint',
  'colossus',
  // Turret expansion
  'socket',
  'mark',
  // Elemental Realms
  'attune',
  'seed',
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

// ---------------------------------------------------------------------------
// Phase 2 views and results
// ---------------------------------------------------------------------------

/** One consumed input of a fusion: a card of an opened pack, or an earlier fusion's output (chain). */
export type FusionInput = { pack: number; card: number } | { fusion: number };

/** Three shattered duplicates of one rarity fused into one gem of the next rarity. */
export interface FusionLink {
  /** Rarity of the three inputs; the output is the next rarity. */
  from: Rarity;
  /** The three consumed inputs. Their Shards are taken back (fused cards pay none). */
  inputs: FusionInput[];
  /** The fused gem, already applied to the collection. */
  output: RevealedCard;
  /** 1 for a fusion of pack cards; n + 1 when an input is a chain-n output. */
  chain: number;
}

/** What a bulk open returns: every pack in order, then the fusions the Press made from them. */
export interface BulkOpen {
  results: OpenResult[];
  /** Empty without the Fusion Press or below its batch size. In the order they happened. */
  fusions: FusionLink[];
}

/** Derived.emplacements: one ring slot. */
export interface HardpointView {
  slot: number;
  /** Open this run (run depth >= opensAt). */
  open: boolean;
  /** Run depth at which this slot opens (schema 7; was turrets owned). */
  opensAt: number;
  type: EmplacementTypeId | null;
  /** Effective strength: copy strength x Beacon boosts. 0 when closed or empty. */
  strength: number;
  /** Slots whose Beacon boosts this one. */
  boostedBy: number[];
  /** Veterancy chevrons earned this run (0..VETERANCY.thresholds.length). */
  chevrons: number;
  /** Lodes broken this run while this type stood here. */
  vetLodes: number;
  /** Lodes needed for the next chevron; null at the cap or when empty. */
  nextChevronAt: number | null;
  /** Ult charge 0..1 (0 when closed or empty). */
  ultCharge: number;
  /** The ult can be fired now (open, manned, charge 1). */
  ultReady: boolean;
  /** Seconds to a full charge at the current rate; 0 when ready, null when closed or empty. */
  ultInS: number | null;
}

/** A timed ult firing now. */
export interface ActiveUltView {
  type: EmplacementTypeId;
  leftS: number;
  durationS: number;
}

/** Derived.emplacements: the hardpoint ring for the Mine screen and the picker. */
export interface EmplacementView {
  hardpoints: HardpointView[];
  openCount: number;
  unlocked: EmplacementTypeId[];
  /** Types not yet unlocked: progress 0..1 toward the unlock; buyable = a Prism unlock can be bought now. */
  locked: { id: EmplacementTypeId; progress: number; buyable: boolean }[];
  /** Live Gatling multiplier on lode damage (1 = none). */
  gatlingMult: number;
  /** Seconds to the next Railgun slug; null without a Railgun. */
  railgunInS: number | null;
  /** Timed ults firing now. */
  activeUlts: ActiveUltView[];
}

/** Derived.colossus: the second HP bar on the Mine screen. */
export interface ColossusView {
  /** A Colossus is up. */
  active: boolean;
  family: Family | null;
  /** 1-based ordinal of the current or last Colossus; 0 before the first. */
  number: number;
  hpFraction: number;
  /** 0..9: a crack at every 10% of HP lost. */
  crackStage: number;
  /** Damage per second landing on it now. */
  damagePerSecond: number;
  /** Unix ms of the next arrival (none up), else null. */
  nextAt: number | null;
}

// ---------------------------------------------------------------------------
// Turret expansion views (T0)
// ---------------------------------------------------------------------------

/** One Gem Socket for the socket strip and picker. */
export interface SocketView {
  slot: number;
  open: boolean;
  unlock: FocusSocketUnlock;
  /** 0..1 toward the unlock (1 when open). */
  progress: number;
  gemId: GemId | null;
  family: Family | null;
  /** Element name of the socketed gem's family, or null. */
  element: string | null;
  /** Socket points of the socketed gem (rarity x stars x Radiant), 0 when empty. */
  points: number;
  /** The socketed gem's two colours (bolt and core tint), or null. */
  colors: readonly [string, string] | null;
}

/** Derived.battery.volley: the Volley button and charge glow. */
export interface VolleyView {
  /** The Overcharge node is owned this run. */
  owned: boolean;
  /** Auto-Volley switch (Settings.automation.volley). */
  auto: boolean;
  charges: number;
  /** Most charges that can be banked. */
  bank: number;
  /** 0..1 of the meter toward the next charge. */
  fill: number;
  nextInS: number;
  /** A Volley is firing. */
  active: boolean;
  activeForS: number;
  durationS: number;
  /** Fire-rate multiplier during a Volley. */
  mult: number;
}

/** One factor of the lode-damage chain for the Battery sheet. */
export interface DamageChainLink {
  id:
    'turrets' | 'seam' | 'fireRate' | 'bolts' | 'crits' | 'boosters' | 'income' | 'volley' | 'ring';
  /** Count for 'turrets', a multiplier for the rest. */
  value: number;
}

/**
 * Derived.battery: everything the Mine draws for the basic battery. One input
 * for the renderer (BatteryLook in src/ui/turrets) and the Battery sheet.
 */
export interface BatteryView {
  /** Turrets on screen (bought plus Extra Turret). */
  turrets: number;
  /** Seams struck this run: the battery's plating rank. */
  rank: number;
  /** Shots per second per turret right now, Volley included (no visual clamp). */
  shotsPerS: number;
  /** Shots per second without a Volley. */
  baseShotsPerS: number;
  boltsPerShot: number;
  /** Twin Barrels owned (boltsPerShot >= 2). */
  twin: boolean;
  critChance: number;
  critMult: number;
  /** Hot Bolts levels (crit colour step: 0 gold, then orange, then white). */
  critTier: number;
  /** 0..1 barrel heat from shotsPerS (BATTERY_HEAT). */
  heat: number;
  volley: VolleyView;
  sockets: SocketView[];
  /** Bolt colours, one per filled socket in slot order; empty = the default violet. */
  boltColors: string[];
  /** Lode-damage factors; their product (turrets x the rest) is lode damage per second on a Plain lode. */
  chain: DamageChainLink[];
}

/** One hardpoint type in the Armory sheet. */
export interface ArmoryTypeView {
  id: EmplacementTypeId;
  mark: number;
  /** Placeable (Derived.emplacements.unlocked). Marks can be bought either way. */
  unlocked: boolean;
  /** Shards for the next Mark, or null at MARK_MAX. */
  nextCost: number | null;
  affordable: boolean;
}

/** Derived.armory. */
export interface ArmoryView {
  types: ArmoryTypeView[];
  /** Marks bought across all types (0 at all Mark I). */
  totalMarks: number;
}

// ---------------------------------------------------------------------------
// Elemental Realms views (E0)
// ---------------------------------------------------------------------------

/** One realm gate on the Realms screen. */
export interface RealmGateView {
  id: RealmId;
  /** Schema 8: the realm's six families (REALM_FAMILIES, column order). */
  families: readonly ElementalFamily[];
  rule: RealmRuleId;
  /** Attuned there now. */
  current: boolean;
  visited: boolean;
  /** Its Sigil is earned (schema 8: Treasury set made; Sigils earned before stay). */
  sigil: boolean;
  /** Schema 8: its Spectrum set is complete now. */
  spectrum: boolean;
  /** Unique gems of its six families owned, of their total in content (120 once R1-R6 land). */
  owned: number;
  total: number;
}

/** Derived.realm: Goals > Realms, the HUD badge, the Attune sheet, Power panel rows. */
export interface RealmView {
  current: RealmId | null;
  /** Attune ever unlocked (all surface sets complete once). */
  unlocked: boolean;
  /** Surface sets complete now, toward ATTUNE_UNLOCK_SETS. */
  surfaceSets: number;
  surfaceSetsNeeded: number;
  /** Goals shows the Realms segment (REALMS_SEGMENT_FROM_SETS reached, or unlocked). */
  segmentVisible: boolean;
  /** attune() would succeed now. */
  canAttune: boolean;
  /** Essence an Attune would grant now. */
  essenceGain: number;
  essence: number;
  /** Rule strength 0..1 per rule now (1 attuned there, SIGIL_STRENGTH with its Sigil, else 0). */
  rules: Record<RealmRuleId, number>;
  /** Score gained since the last Attune (Prisms in a realm come from this). */
  cycleScore: number;
  attunes: number;
  gates: RealmGateView[];
  perks: { id: EssencePerkId; owned: boolean; affordable: boolean }[];
  seedsGrowing: number;
  seedsRipe: number;
}
