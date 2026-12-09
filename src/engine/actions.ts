/**
 * Action signatures (WP0 contract). The UI calls these and nothing else to
 * change state. Every action is synchronous and either returns a result or
 * throws ActionError. WP2 implements them.
 */
import type { GemId, PackTier, PrismPerkId, Rarity, UpgradeId } from '@facet/content';
import type { GameState, OfflineResult, OpenResult, RefineResult, Settings } from './types';

export interface GameActions {
  /** Advance the simulation by dt seconds. Call from the game loop; never from UI handlers. */
  tick(dtS: number): void;
  /** Tap the active mine for a Dust burst. */
  tap(): void;
  /** Buy an additional mine with Dust. */
  buyMine(): void;
  /** Buy `count` packs of a tier into the queue. Throws on locked tier or insufficient funds. */
  buyPack(tier: PackTier, count?: number): void;
  /** Open the next queued pack. Contents are fully rolled and applied before returning. */
  openPack(): OpenResult;
  /** Open up to `count` queued packs for the bulk grid. */
  openPacks(count: number): OpenResult[];
  /** Spend 1 Key to reroll one card of the most recent open. */
  rerollCard(cardIndex: number): OpenResult;
  buyUpgrade(id: UpgradeId): void;
  buyPrismPerk(id: PrismPerkId): void;
  /** Craft a specific gem for Shards (needs Crafting Bench). */
  craftGem(id: GemId): void;
  /** Prestige. Throws 'not-available' below the score threshold. */
  refine(): RefineResult;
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
  };
}
