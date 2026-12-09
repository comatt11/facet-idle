/**
 * content package. Owns the gem catalog, pack tables, upgrade and perk
 * definitions. Depends on nothing. WP1 replaces the empty tables below with
 * real data (keep the export names).
 */
export * from './types';
export * from './validate';
import type { Content } from './types';

/** Placeholder catalog. WP1 fills it. Keep the export name `CONTENT`. */
export const CONTENT: Content = {
  gems: [],
  packs: [],
  upgrades: [],
  prismPerks: [],
  sets: [],
  relicEffects: [],
  achievements: [],
};
