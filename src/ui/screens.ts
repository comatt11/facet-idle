/**
 * Where things live in the UI. Five bottom tabs, each system has one home:
 * - Mine: the lode, turrets, emplacements.
 * - Packs: shop, queue, opening.
 * - Collection: Gems (milestone track on top), Sets, Workshop.
 * - Upgrades: the three Shard trees.
 * - Goals: Goals (Commissions, Trophies, lifetime stats), Prisms (Refine, Prism perks, automation)
 *   and Realms (Attune, realm gates, Essence perks; shown from 15 surface sets).
 * Settings is not a tab: the gear in the HUD opens it.
 */
import type { TreeId } from '@facet/content';

/** Bottom-nav tabs. */
export const SCREENS = ['mine', 'packs', 'collection', 'upgrades', 'goals'] as const;
export type ScreenId = (typeof SCREENS)[number];
export const SCREEN_LABELS: Record<ScreenId, string> = {
  mine: 'Mine',
  packs: 'Packs',
  collection: 'Collection',
  upgrades: 'Upgrades',
  goals: 'Goals',
};

/** What the shell shows: a tab, or Settings over it. */
export type Route = ScreenId | 'settings';

/** Segments of the Collection tab. */
export const COLLECTION_SEGMENTS = ['gems', 'sets', 'workshop'] as const;
export type CollectionSegment = (typeof COLLECTION_SEGMENTS)[number];

/** Segments of the Upgrades tab: the three Shard trees. */
export type UpgradesSegment = TreeId;

/** Segments of the Goals tab. */
export const GOALS_SEGMENTS = ['goals', 'prisms', 'realms'] as const;
export type GoalsSegment = (typeof GOALS_SEGMENTS)[number];

/** A place a link or a Next-up goal can jump to. */
export type NavTarget =
  | { screen: 'collection'; segment?: CollectionSegment }
  | { screen: 'upgrades'; segment?: UpgradesSegment }
  | { screen: 'goals'; segment?: GoalsSegment }
  | { screen: Exclude<ScreenId, 'collection' | 'upgrades' | 'goals'> | 'settings' };
