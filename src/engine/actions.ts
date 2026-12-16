/**
 * Action signatures (WP0 contract). The UI calls these and nothing else to
 * change state. Every action is synchronous and either returns a result or
 * throws ActionError. WP2 implements them.
 */
import type {
  AchievementId,
  EmplacementTypeId,
  EssencePerkId,
  GemId,
  PackTier,
  PrismPerkId,
  Rarity,
  RealmId,
  UpgradeId,
} from '@facet/content';
import type {
  AttuneResult,
  BulkOpen,
  GameState,
  OfflineResult,
  OpenResult,
  QueuedPack,
  RefineResult,
  Settings,
} from './types';

export interface GameActions {
  /** Advance the simulation by dt seconds. Call from the game loop; never from UI handlers. */
  tick(dtS: number): void;
  /**
   * Tap the active mine for a Dust burst. Also damages the lode; `weak: true`
   * when the tap landed on a boss weak point (the engine checks one is showing).
   */
  tap(opts?: { weak?: boolean }): void;
  /** Buy an additional mine with Dust. */
  buyMine(): void;
  /** Buy `count` packs of a tier into the queue. Throws on locked tier or insufficient funds. */
  buyPack(tier: PackTier, count?: number): void;
  /**
   * Open a queued pack: `index` into packQueue, default 0 (the head). Contents are
   * fully rolled and applied before returning.
   */
  openPack(index?: number): OpenResult;
  /** Open up to `count` queued packs for the bulk grid. Same as openBulk(count).results. */
  openPacks(count: number): OpenResult[];
  /**
   * Phase 2: open up to `count` queued packs and run the Fusion Press over the batch.
   * The bulk grid uses this to animate fusions.
   */
  openBulk(count: number): BulkOpen;
  /** Spend 1 Key to reroll one card of the most recent open. */
  rerollCard(cardIndex: number): OpenResult;
  buyUpgrade(id: UpgradeId): void;
  buyPrismPerk(id: PrismPerkId): void;
  /** Craft a specific gem for Shards (needs Crafting Bench). */
  craftGem(id: GemId): void;
  /** Prestige. Throws 'not-available' below the score threshold. */
  refine(): RefineResult;
  // Phase 1 -----------------------------------------------------------------
  /** Start the boss fight at a boss depth. Throws 'not-available' away from one or mid-fight. */
  challengeBoss(): void;
  /** Catch the Glint on screen. Throws 'not-available' when none is showing. */
  catchGlint(): void;
  /** Claim an unlocked trophy's reward. Throws if locked or already claimed. */
  claimTrophy(id: AchievementId): void;
  /** Claim a collection milestone step (1 = 10 unique gems). Throws if not reached or claimed. */
  claimMilestone(step: number): void;
  /**
   * Draw today's Commissions if `dayKey` (local day, "YYYY-MM-DD") differs from the
   * stored one. Idempotent for the same day. The UI passes the clock's day; the engine has none.
   */
  rollCommissions(dayKey: string): void;
  /** Claim a finished Commission slot (0..2). */
  claimCommission(slot: number): void;
  /** Open the daily crate once all three slots are claimed. */
  claimCommissionCrate(): void;
  /** Keep gem `pick` (0..2) of pending Jeweler's Choice `offer` (index into state.choices). */
  chooseGem(offer: number, pick: number): void;
  /** Keep effect `pick` (0..2) of the booster being formed (state.boosters.offer). Schema 9. */
  chooseBooster(pick: number): void;
  /** Pin a gem for crafting, or null to clear. */
  setWishlist(id: GemId | null): void;
  /** Spend overflow duplicates to make a 5-star gem Radiant. Throws if short. */
  makeRadiant(id: GemId): void;
  // Phase 2 -----------------------------------------------------------------
  /**
   * Put an unlocked emplacement type in ring slot 0..5, or null to clear it. The
   * slot may be closed this run (the pick is kept for when it opens).
   */
  setHardpoint(slot: number, type: EmplacementTypeId | null): void;
  /** Buy a Prism-cost emplacement unlock once its depth record is met. */
  unlockEmplacement(id: EmplacementTypeId): void;
  // Turret expansion -------------------------------------------------------
  /**
   * Socket an owned family gem into an open socket, or empty it (null). A gem
   * whose family is already in another socket is rejected. Free, any time. (T1)
   */
  setSocket(slot: number, gemId: GemId | null): void;
  /** Buy the next Armory Mark of a hardpoint type with Shards. Permanent. (T2) */
  buyMark(type: EmplacementTypeId): void;
  /** Fire one banked Volley charge by hand (Auto-Volley off). (T3) */
  fireVolley(): void;
  /**
   * Fire the ult of hardpoint `slot` (open, manned, fully charged). Hardpoint
   * redesign, schema 7. Throws ActionError locked / not-available.
   */
  fireUlt(slot: number): void;
  // Elemental Realms ---------------------------------------------------------
  /**
   * Second prestige: reset the run, Prisms and Prism perks, grant Essence, move to
   * `realm` (any realm, the current one included). Throws 'locked' before Attune
   * unlocks, 'not-available' when it would grant no Essence (except the first). (E2)
   */
  attune(realm: RealmId): AttuneResult;
  /** Buy an Essence perk (one-time). (E2) */
  buyEssencePerk(id: EssencePerkId): void;
  /** Collect every ripe Seed (Growth): each becomes a Bloom-sealed pack. (E3) */
  collectSeeds(): void;
  /** Compute and apply offline earnings for the gap up to `nowMs`. Returns what was granted. */
  collectOffline(nowMs: number): OfflineResult;
  /** Clear the NEW badge. */
  markSeen(id: GemId): void;
  updateSettings(patch: Partial<Settings>): void;
  /** Replace the whole state (import, debug, hard reset). Validated by the caller. */
  replaceState(state: GameState): void;
  /** Debug helpers, only wired in ?debug builds. */
  debug: {
    grant(currency: 'dust' | 'shards' | 'prisms' | 'keys', amount: number): void;
    /** Force the next roll's best rarity. */
    forceRarity(rarity: Rarity | null): void;
    warp(seconds: number): void;
    /** Add packs straight to the queue (any seal, source 'debug' by default). */
    grantPacks(packs: QueuedPack[]): void;
  };
}
