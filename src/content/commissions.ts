import type { CommissionDef } from './types';

/**
 * Commissions pool (Phase 1, expansion plan feature 9). X7 owns this file.
 * Three are drawn per local day; together they are sized for 10 to 20 minutes
 * of play. Jobs the save cannot do yet (crafting before the bench, bosses
 * before depth 8, Legendaries before an Epic) are skipped at draw time.
 */
export const COMMISSIONS: readonly CommissionDef[] = [
  { id: 'open-8', name: 'Busy Hands', description: 'Open 8 packs.', kind: 'openPacks', goal: 8 },
  { id: 'open-20', name: 'Bulk Order', description: 'Open 20 packs.', kind: 'openPacks', goal: 20 },
  {
    id: 'break-15',
    name: 'Deep Work',
    description: 'Break 15 lodes.',
    kind: 'breakLodes',
    goal: 15,
  },
  {
    id: 'break-40',
    name: 'Strip Mine',
    description: 'Break 40 lodes.',
    kind: 'breakLodes',
    goal: 40,
  },
  {
    id: 'boss-1',
    name: 'Boss Hunt',
    description: 'Beat a boss.',
    kind: 'beatBosses',
    goal: 1,
  },
  {
    id: 'glint-2',
    name: 'Quick Eyes',
    description: 'Catch 2 Glints.',
    kind: 'catchGlints',
    goal: 2,
  },
  {
    id: 'glint-4',
    name: 'Glint Chase',
    description: 'Catch 4 Glints.',
    kind: 'catchGlints',
    goal: 4,
  },
  {
    id: 'find-rare',
    name: 'Good Eye',
    description: 'Find 3 Rare or better gems.',
    kind: 'findRarity',
    goal: 3,
    rarity: 'rare',
  },
  {
    id: 'find-epic',
    name: 'Eye for Quality',
    description: 'Find an Epic or better gem.',
    kind: 'findRarity',
    goal: 1,
    rarity: 'epic',
  },
  {
    id: 'find-legendary',
    name: 'Crown Jewel',
    description: 'Find a Legendary or better gem.',
    kind: 'findRarity',
    goal: 1,
    rarity: 'legendary',
  },
  {
    id: 'turrets-5',
    name: 'Expansion',
    description: 'Buy 5 turrets.',
    kind: 'buyTurrets',
    goal: 5,
  },
  { id: 'craft-1', name: 'Bench Work', description: 'Craft a gem.', kind: 'craftGems', goal: 1 },
  {
    id: 'sealed-2',
    name: 'Wax Work',
    description: 'Open 2 sealed packs.',
    kind: 'openSealed',
    goal: 2,
  },
  {
    id: 'upgrades-3',
    name: 'Retool',
    description: 'Buy 3 upgrade levels.',
    kind: 'buyUpgrades',
    goal: 3,
  },
  {
    id: 'upgrades-8',
    name: 'Overhaul',
    description: 'Buy 8 upgrade levels.',
    kind: 'buyUpgrades',
    goal: 8,
  },
  // Elemental Realms (E1): drawn only while attuned (Seeds only in the Nature realm).
  {
    id: 'realm-break-10',
    name: 'Foreign Rock',
    description: 'Break 10 realm lodes.',
    kind: 'breakRealmLodes',
    goal: 10,
    realm: true,
  },
  {
    id: 'realm-break-25',
    name: 'Field Survey',
    description: 'Break 25 realm lodes.',
    kind: 'breakRealmLodes',
    goal: 25,
    realm: true,
  },
  {
    id: 'elemental-2',
    name: 'Local Goods',
    description: 'Open 2 Elemental packs.',
    kind: 'openElemental',
    goal: 2,
    realm: true,
  },
  {
    id: 'seeds-3',
    name: 'Harvest',
    description: 'Collect 3 Seeds.',
    kind: 'catchSeeds',
    goal: 3,
    realm: true,
    realms: ['nature'],
  },
];

export const COMMISSION_TUNING = {
  /** Commissions drawn per local day. */
  perDay: 3,
  /** Every Nth distinct day played pays keysPerWeek Keys. Days are counted, never streaks. */
  keyEveryDays: 7,
  keysPerWeek: 1,
  /** beatBosses is drawn only once records.bestDepth reaches this. */
  bossMinDepth: 8,
} as const;

/** Return Haul (expansion plan feature 8): packs waiting after time away. */
export const HAUL_TUNING = {
  /** Seconds away per hauled pack. */
  secondsPerPack: 2 * 3600,
  /** Packs per return before Long Shift. */
  baseCap: 4,
  /** Extra cap per Long Shift level. */
  capPerLongShift: 1,
  /** Prism perk that raises the cap. */
  longShiftPerk: 'long-shift',
} as const;
