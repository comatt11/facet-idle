import type { AchievementDef, Currency, TrophyTrack } from './types';

/**
 * Trophies: 14 tracks x 5 tiers (12 launch tracks, 2 Elemental Realms tracks). A trophy unlocks when its track's lifetime
 * counter reaches `goal` (rules in src/engine/achievements.ts) and pays its
 * reward when claimed by hand. Every claimed trophy adds 1% Renown (Dust).
 * Trophies persist through Refine.
 *
 * Ids kept from the launch achievements where the goal is unchanged, so saves
 * that were already paid for them (trophiesClaimed) are never paid twice.
 */

/** Shards paid on claim by tier (index 0 = tier 1). */
export const TROPHY_TIER_SHARDS = [4, 18, 70, 275, 880] as const;

/** Tracks whose tier-5 trophy pays a Key instead of Shards (8 Keys in total). */
const KEY_TOP_TIER: ReadonlySet<TrophyTrack> = new Set<TrophyTrack>([
  'packsOpened',
  'uniqueGems',
  'depthRecord',
  'bossesBeaten',
  'refines',
  'fiveStarGems',
  'sets',
  'relics',
]);

type Tier = readonly [id: string, name: string, goal: number, description: string];

const TRACKS: Readonly<Record<TrophyTrack, readonly Tier[]>> = {
  packsOpened: [
    ['first-pack', 'First Tear', 1, 'Open your first pack.'],
    ['packs-10', 'Regular', 10, 'Open 10 packs.'],
    ['packs-100', 'Habit', 100, 'Open 100 packs.'],
    ['packs-1000', 'Compulsion', 1_000, 'Open 1,000 packs.'],
    ['packs-10000', 'Ten Thousand Tears', 10_000, 'Open 10,000 packs.'],
  ],
  uniqueGems: [
    ['gems-10', 'Starter Tray', 10, 'Own 10 unique gems.'],
    ['gems-25', 'Shelf', 25, 'Own 25 unique gems.'],
    ['gems-50', 'Display Case', 50, 'Own 50 unique gems.'],
    ['gems-100', 'Vault', 100, 'Own 100 unique gems.'],
    ['gems-132', 'Full Catalog', 133, 'Own 133 unique gems.'],
  ],
  depthRecord: [
    ['depth-10', 'Topsoil', 10, 'Reach depth 10.'],
    ['depth-25', 'Bedrock', 25, 'Reach depth 25.'],
    ['depth-50', 'Deep Rock', 50, 'Reach depth 50.'],
    ['depth-100', 'Mantle', 100, 'Reach depth 100.'],
    ['depth-200', 'Core Sample', 200, 'Reach depth 200.'],
  ],
  bossesBeaten: [
    ['bosses-1', 'Giant Killer', 1, 'Beat a boss.'],
    ['bosses-5', 'Hunter', 5, 'Beat 5 bosses.'],
    ['bosses-15', 'Breaker', 15, 'Beat 15 bosses.'],
    ['bosses-40', 'Crusher', 40, 'Beat 40 bosses.'],
    ['bosses-100', 'Boss Bane', 100, 'Beat 100 bosses.'],
  ],
  refines: [
    ['first-refine', 'Refined', 1, 'Refine for the first time.'],
    ['refine-3', 'Second Wind', 3, 'Refine 3 times.'],
    ['refine-5', 'Fifth Pass', 5, 'Refine 5 times.'],
    ['refine-10', 'Tenth Pass', 10, 'Refine 10 times.'],
    ['refine-25', 'Perfect Cut', 25, 'Refine 25 times.'],
  ],
  taps: [
    ['taps-50', 'Warm Up', 50, 'Tap the lode 50 times.'],
    ['taps-500', 'Knuckles', 500, 'Tap the lode 500 times.'],
    ['taps-2500', 'Drummer', 2_500, 'Tap the lode 2,500 times.'],
    ['taps-10000', 'Jackhammer', 10_000, 'Tap the lode 10,000 times.'],
    ['taps-50000', 'Unstoppable', 50_000, 'Tap the lode 50,000 times.'],
  ],
  glintsCaught: [
    ['glints-1', 'Quick Eye', 1, 'Catch a Glint.'],
    ['glints-10', 'Sharp Eye', 10, 'Catch 10 Glints.'],
    ['glints-50', 'Hawk Eye', 50, 'Catch 50 Glints.'],
    ['glints-150', 'Glint Hunter', 150, 'Catch 150 Glints.'],
    ['glints-500', 'Nothing Escapes', 500, 'Catch 500 Glints.'],
  ],
  fiveStarGems: [
    ['five-star', 'Five Stars', 1, 'Raise a gem to 5 stars.'],
    ['five-star-10', 'Buffed', 10, 'Raise 10 gems to 5 stars.'],
    ['five-star-30', 'Gleaming', 30, 'Raise 30 gems to 5 stars.'],
    ['five-star-60', 'Top Shelf', 60, 'Raise 60 gems to 5 stars.'],
    ['five-star-120', 'Full Shine', 120, 'Raise 120 gems to 5 stars.'],
  ],
  sets: [
    ['sets-1', 'Matched', 1, 'Complete a set.'],
    ['sets-3', 'Matched Trio', 3, 'Complete 3 sets.'],
    ['sets-6', 'Curator', 6, 'Complete 6 sets.'],
    ['sets-12', 'Archivist', 12, 'Complete 12 sets.'],
    ['sets-20', 'Museum Piece', 20, 'Complete 20 sets.'],
  ],
  relics: [
    ['first-relic', 'Rule Breaker', 1, 'Find a relic.'],
    ['relics-3', 'Oddities', 3, 'Own 3 relics.'],
    ['relics-6', 'Cabinet', 6, 'Own 6 relics.'],
    ['relics-9', 'Hoard', 9, 'Own 9 relics.'],
    ['all-relics', 'Reliquary', 13, 'Own all 13 relics.'],
  ],
  sealedPacks: [
    ['sealed-1', 'Break the Seal', 1, 'Open a sealed pack.'],
    ['sealed-10', 'Wax Collector', 10, 'Open 10 sealed packs.'],
    ['sealed-50', 'Seal Breaker', 50, 'Open 50 sealed packs.'],
    ['sealed-200', 'Notary', 200, 'Open 200 sealed packs.'],
    ['sealed-1000', 'Keeper of Seals', 1_000, 'Open 1,000 sealed packs.'],
  ],
  dustEarned: [
    ['dust-1e5', 'Dusty', 1e5, 'Earn 100K Dust in total.'],
    ['dust-1e7', 'Dust Storm', 1e7, 'Earn 10M Dust in total.'],
    ['dust-1e9', 'Dune', 1e9, 'Earn 1B Dust in total.'],
    ['dust-1e12', 'Desert', 1e12, 'Earn 1T Dust in total.'],
    ['dust-1e15', 'Cosmic Dust', 1e15, 'Earn 1Qa Dust in total.'],
  ],
  // Elemental Realms. The realms counter is realms visited + Sigils earned (0..12).
  realms: [
    ['realms-1', 'Elsewhere', 1, 'Attune into a realm.'],
    ['realms-3', 'Wayfarer', 3, 'Reach 3 realm points: 1 per realm visited, 1 per Sigil.'],
    ['realms-6', 'Six Doors', 6, 'Reach 6 realm points: 1 per realm visited, 1 per Sigil.'],
    ['realms-9', 'Realm Walker', 9, 'Reach 9 realm points: 1 per realm visited, 1 per Sigil.'],
    ['realms-12', 'Master of Realms', 12, 'Visit all six realms and earn all six Sigils.'],
  ],
  elementalGems: [
    ['elemental-60', 'Novice Elementalist', 60, 'Own 60 elemental gems.'],
    ['elemental-180', 'Elementalist', 180, 'Own 180 elemental gems.'],
    ['elemental-360', 'Halfway Through', 360, 'Own 360 elemental gems.'],
    ['elemental-540', 'Deep Collector', 540, 'Own 540 elemental gems.'],
    ['elemental-720', 'Every Element', 720, 'Own all 720 elemental gems.'],
  ],
};

const reward = (track: TrophyTrack, tier: number): { currency: Currency; amount: number } =>
  tier === 5 && KEY_TOP_TIER.has(track)
    ? { currency: 'keys', amount: 1 }
    : { currency: 'shards', amount: TROPHY_TIER_SHARDS[tier - 1]! };

/** All trophies, grouped by track, tier 1..5 within each. */
export const ACHIEVEMENTS: readonly AchievementDef[] = (
  Object.entries(TRACKS) as [TrophyTrack, readonly Tier[]][]
).flatMap(([track, tiers]) =>
  tiers.map(([id, name, goal, description], i) => ({
    id,
    name,
    description,
    track,
    tier: i + 1,
    goal,
    reward: reward(track, i + 1),
  })),
);

/** Player-facing track names (Trophies screen headers). */
export const TROPHY_TRACK_NAMES: Readonly<Record<TrophyTrack, string>> = {
  packsOpened: 'Packs opened',
  uniqueGems: 'Unique gems',
  depthRecord: 'Depth record',
  bossesBeaten: 'Bosses beaten',
  refines: 'Refines',
  taps: 'Taps',
  glintsCaught: 'Glints caught',
  fiveStarGems: '5-star gems',
  sets: 'Sets complete',
  relics: 'Relics owned',
  sealedPacks: 'Sealed packs',
  dustEarned: 'Dust earned',
  realms: 'Realms',
  elementalGems: 'Elemental gems',
};
