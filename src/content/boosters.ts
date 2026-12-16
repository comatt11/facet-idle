/**
 * Boosters (fragments rework, Dallas 2026-12-16). Completed sets pay booster
 * fragments by set size, and rare drops add more (Relic and Elemental packs,
 * the first win over each depth-50 boss, every Colossus). BOOSTER_FRAGMENT_COST fragments form one
 * booster: it rolls a rarity, three effects of that rarity are dealt face up and
 * the player keeps one. Boosters are permanent (they survive Refine and Attune).
 * Copies of an effect stack: multipliers multiply, points and seconds add.
 *
 * Pure data. The engine (src/engine/systems/boosters.ts) applies the values.
 */
import type { SetCondition } from './types';

export const BOOSTER_RARITIES = ['rare', 'epic', 'legendary', 'mythic'] as const;
export type BoosterRarity = (typeof BOOSTER_RARITIES)[number];

export const BOOSTER_EFFECT_IDS = [
  'overdrive',
  'windfall',
  'critical-mass',
  'titan-breaker',
  'supercharger',
  'haggler',
  'lucky-star',
  'deep-pockets',
  'collectors-eye',
  'shatterstorm',
  'bright-lens',
  'keymaster',
  'night-owl',
  'running-start',
] as const;
export type BoosterEffectId = (typeof BOOSTER_EFFECT_IDS)[number];

/** Fragments per booster (Dallas chose 5). */
export const BOOSTER_FRAGMENT_COST = 5;

/** Effects dealt per forming; the player keeps one. */
export const BOOSTER_OFFER_SIZE = 3;

/** Rarity odds when a booster forms. */
export const BOOSTER_RARITY_WEIGHTS: Readonly<Record<BoosterRarity, number>> = {
  rare: 0.55,
  epic: 0.3,
  legendary: 0.12,
  mythic: 0.03,
};

/** After this many boosters in a row below Legendary, the next is at least Legendary. */
export const BOOSTER_LEGENDARY_PITY = 5;

/** Fragments a completed set pays, by its condition kind (bigger sets pay more). */
export const SET_FRAGMENTS: Readonly<Record<SetCondition['kind'], number>> = {
  familyRarity: 1,
  family: 3,
  rainbow: 3,
  realmSpectrum: 3,
  museum: 5,
  realmTreasury: 5,
  concord: 5,
  atlas: 10,
};

/**
 * Rare fragment drops: a chance per Relic or Elemental pack opened (Royal packs
 * come by the hundred late, so they never drop), one fragment the first time a
 * boss at every bossDepthStep-th depth falls, and one per Colossus.
 */
export const BOOSTER_DROPS = {
  pack: { relic: 0.03, elemental: 0.02 } as Readonly<Record<string, number>>,
  bossDepthStep: 50,
  colossus: 1,
} as const;

/**
 * Stack limits. Collector's Eye copies combine as 1 - (1 - a)(1 - b)..., so they
 * approach double the realm new-gem draw and never pass it; Deep Pockets, Lucky
 * Star and Supercharger stop at these totals.
 */
export const BOOSTER_CAPS = {
  extraGems: 3,
  luck: 30,
  volleySpeed: 8,
  volleyBank: 4,
  /** Surface packs have no new-gem draw of their own: Collector's Eye gives them this x its total. */
  surfaceNewGem: 0.05,
} as const;

/** Values by rarity: [rare, epic, legendary, mythic]. */
type ByRarity = readonly [number, number, number, number];

export interface BoosterEffectDef {
  id: BoosterEffectId;
  name: string;
  /** Short line for the card face, with {v} (and {w}) for the rarity's values. */
  text: string;
  /** Appended when the second value is above 0. */
  text2?: string;
  /** Main value per rarity. */
  values: ByRarity;
  /** Second value per rarity, where the effect has one. */
  values2?: ByRarity;
  /** Lowest rarity this effect is dealt at. */
  minRarity?: BoosterRarity;
  /** How the main value shows: x3, +5, -30%, +8 h... */
  format: 'mult' | 'points' | 'pct' | 'price' | 'count';
  /** Card colour (CSS). */
  color: string;
  /** What the card art shows. */
  glyph:
    | 'turret'
    | 'coin'
    | 'crit'
    | 'skull'
    | 'bolt'
    | 'tag'
    | 'clover'
    | 'pack'
    | 'eye'
    | 'shard'
    | 'prism'
    | 'key'
    | 'moon'
    | 'flag';
}

export const BOOSTER_EFFECTS: readonly BoosterEffectDef[] = [
  {
    id: 'overdrive',
    name: 'Overdrive',
    text: 'All turret output x{v}: Dust and lode damage',
    values: [3, 5, 10, 25],
    format: 'mult',
    color: '#ff6b3d',
    glyph: 'turret',
  },
  {
    id: 'windfall',
    name: 'Windfall',
    text: 'All Dust x{v}: turrets, taps, cores and time away',
    values: [4, 8, 16, 40],
    format: 'mult',
    color: '#ffc145',
    glyph: 'coin',
  },
  {
    id: 'critical-mass',
    name: 'Critical Mass',
    text: 'Crit chance +{v}% (over the cap) and crit damage +{w}x',
    values: [5, 8, 12, 20],
    values2: [1, 2, 3, 5],
    format: 'points',
    color: '#ff4d6d',
    glyph: 'crit',
  },
  {
    id: 'titan-breaker',
    name: 'Titan Breaker',
    text: 'Boss and Colossus damage x{v}, boss timer +{w}%',
    values: [5, 10, 25, 100],
    values2: [25, 50, 75, 100],
    format: 'mult',
    color: '#b061ff',
    glyph: 'skull',
  },
  {
    id: 'supercharger',
    name: 'Supercharger',
    text: 'Overcharge fills x{v} faster, banks +{w} (max x8)',
    values: [1.5, 2, 3, 4],
    values2: [1, 1, 1, 2],
    format: 'mult',
    color: '#3dd5ff',
    glyph: 'bolt',
  },
  {
    id: 'haggler',
    name: 'Haggler',
    text: 'Dust pack prices -{v}%',
    values: [30, 50, 70, 90],
    format: 'price',
    color: '#5ee07a',
    glyph: 'tag',
  },
  {
    id: 'lucky-star',
    name: 'Lucky Star',
    text: 'Luck +{v} over the cap, all but Elemental packs (max +30)',
    values: [4, 6, 10, 15],
    format: 'points',
    color: '#7cf29c',
    glyph: 'clover',
  },
  {
    id: 'deep-pockets',
    name: 'Deep Pockets',
    text: '+{v} gem in every pack (max +3)',
    values: [1, 1, 1, 2],
    minRarity: 'legendary',
    format: 'count',
    color: '#ff9de2',
    glyph: 'pack',
  },
  {
    id: 'collectors-eye',
    name: "Collector's Eye",
    text: 'Gems you lack turn up {v}% more often (max x2)',
    values: [15, 25, 40, 60],
    format: 'points',
    color: '#4dd0c8',
    glyph: 'eye',
  },
  {
    id: 'shatterstorm',
    name: 'Shatterstorm',
    text: 'Shards from duplicates x{v}',
    values: [2, 3, 5, 10],
    format: 'mult',
    color: '#9fb4ff',
    glyph: 'shard',
  },
  {
    id: 'bright-lens',
    name: 'Bright Lens',
    text: 'Prisms from every Refine +{v}%',
    values: [20, 35, 60, 100],
    format: 'pct',
    color: '#e6f0ff',
    glyph: 'prism',
  },
  {
    id: 'keymaster',
    name: 'Keymaster',
    text: 'Key drops x{v}',
    text2: ', +{w} Key per Refine',
    values: [2, 3, 4, 6],
    values2: [0, 0, 1, 2],
    format: 'mult',
    color: '#ffd76a',
    glyph: 'key',
  },
  {
    id: 'night-owl',
    name: 'Night Owl',
    text: 'Time-away Dust rate +{v}%, cap +{w} h',
    values: [15, 25, 40, 60],
    values2: [2, 4, 8, 12],
    format: 'pct',
    color: '#8a7dff',
    glyph: 'moon',
  },
  {
    id: 'running-start',
    name: 'Running Start',
    text: 'Every run starts with +{v} turrets',
    values: [5, 10, 20, 40],
    format: 'count',
    color: '#ff8f4d',
    glyph: 'flag',
  },
];

export const BOOSTER_RARITY_NAMES: Readonly<Record<BoosterRarity, string>> = {
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export const boosterRarityIndex = (r: BoosterRarity): 0 | 1 | 2 | 3 =>
  BOOSTER_RARITIES.indexOf(r) as 0 | 1 | 2 | 3;

export const boosterEffectDef = (id: BoosterEffectId): BoosterEffectDef =>
  BOOSTER_EFFECTS.find((e) => e.id === id)!;

/** The card line for an effect at a rarity, numbers filled in. */
export function boosterText(id: BoosterEffectId, rarity: BoosterRarity): string {
  const def = boosterEffectDef(id);
  const i = boosterRarityIndex(rarity);
  const w = def.values2?.[i] ?? 0;
  const line = def.text + (def.text2 && w > 0 ? def.text2 : '');
  return line.replaceAll('{v}', String(def.values[i])).replaceAll('{w}', String(w));
}
