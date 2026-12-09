/** Screen ids for the bottom nav. WP5 owns the screens; keep these ids. */
export const SCREENS = ['mine', 'packs', 'collection', 'upgrades', 'refine', 'settings'] as const;
export type ScreenId = (typeof SCREENS)[number];
export const SCREEN_LABELS: Record<ScreenId, string> = {
  mine: 'Mine',
  packs: 'Packs',
  collection: 'Collection',
  upgrades: 'Upgrades',
  refine: 'Refine',
  settings: 'Settings',
};
