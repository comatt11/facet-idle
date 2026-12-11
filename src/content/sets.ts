import type { ElementalFamily, Family, SetBonusDef, SurfaceFamily } from './types';
import { ELEMENTAL_FAMILIES, SURFACE_FAMILIES } from './types';

const FAMILY_NAMES: Readonly<Record<Family, string>> = {
  ember: 'Ember',
  tide: 'Tide',
  verdant: 'Verdant',
  storm: 'Storm',
  umbra: 'Umbra',
  lumen: 'Lumen',
  blaze: 'Blaze',
  torrent: 'Torrent',
  rime: 'Rime',
  bloom: 'Bloom',
  mirage: 'Mirage',
  alloy: 'Alloy',
};

/** Family-complete perks. The effect id is what the engine switches on. */
const FAMILY_PERK: Readonly<Record<SurfaceFamily, { effect: string; text: string }>> = {
  ember: { effect: 'ember-tap-burst-x5', text: 'tap bursts x5' },
  tide: { effect: 'tide-offline-cap-plus-4h', text: 'offline cap +4 h' },
  verdant: { effect: 'verdant-shard-yield-plus-50', text: 'Shard yield +50%' },
  storm: { effect: 'storm-luck-plus-5', text: 'luck +5 points' },
  umbra: { effect: 'umbra-pack-price-minus-15', text: 'pack prices -15%' },
  lumen: { effect: 'lumen-prism-gain-plus-20', text: 'Prism gain +20%' },
};

/**
 * Elemental Complete sets pay their realm's Sigil (E2 grants it, E3 runs the
 * rule at SIGIL_STRENGTH in other realms). Realm and rule names as in realms.ts.
 */
const SIGIL: Readonly<Record<ElementalFamily, { realm: string; rule: string }>> = {
  blaze: { realm: 'Fire', rule: 'Burn' },
  torrent: { realm: 'Water', rule: 'Flow' },
  rime: { realm: 'Ice', rule: 'Freeze' },
  bloom: { realm: 'Nature', rule: 'Growth' },
  mirage: { realm: 'Sand', rule: 'Erosion' },
  alloy: { realm: 'Metal', rule: 'Temper' },
};

/** Effect id of an elemental Complete set (the realm's Sigil). */
export const sigilEffectId = (family: ElementalFamily): string => `${family}-sigil`;

function commonsAndRares(family: Family): SetBonusDef[] {
  const n = FAMILY_NAMES[family];
  return [
    {
      id: `${family}-commons`,
      name: `${n} Commons`,
      description: `All 6 ${n} Commons. Shards from ${n} duplicates x2.`,
      condition: { kind: 'familyRarity', family, rarity: 'common' },
      effect: 'family-shards-x2',
    },
    {
      id: `${family}-rares`,
      name: `${n} Rares`,
      description: `All 4 ${n} Rares. +1 gem per pack from the next tier up, once per run.`,
      condition: { kind: 'familyRarity', family, rarity: 'rare' },
      effect: 'next-tier-bonus-gem-once',
    },
  ];
}

function familySets(family: SurfaceFamily): SetBonusDef[] {
  const n = FAMILY_NAMES[family];
  return [
    ...commonsAndRares(family),
    {
      id: `${family}-complete`,
      name: `${n} Complete`,
      description: `All 20 ${n} gems. 1 Key, and ${FAMILY_PERK[family].text}.`,
      condition: { kind: 'family', family },
      effect: FAMILY_PERK[family].effect,
    },
  ];
}

function elementalSets(family: ElementalFamily): SetBonusDef[] {
  const n = FAMILY_NAMES[family];
  const { realm, rule } = SIGIL[family];
  return [
    ...commonsAndRares(family),
    {
      id: `${family}-complete`,
      name: `${n} Complete`,
      description: `All 20 ${n} gems. 1 Key, 1 Essence, and the ${realm} Sigil: ${rule} at 25% in every other realm.`,
      condition: { kind: 'family', family },
      effect: sigilEffectId(family),
    },
  ];
}

/**
 * 40 sets. Surface: 18 family sets + Rainbow + Museum. Elemental Realms (E1):
 * 18 family sets + Concord + Atlas. Every completed set is also a booster card.
 */
export const SETS: readonly SetBonusDef[] = [
  ...SURFACE_FAMILIES.flatMap(familySets),
  {
    id: 'rainbow',
    name: 'Rainbow',
    description:
      'One Mythic from each of the first six families. Royal packs guarantee a Legendary.',
    condition: { kind: 'rainbow' },
    effect: 'royal-guarantee-legendary',
  },
  {
    id: 'museum',
    name: 'Museum',
    description:
      'All 120 gems of the first six families. Relic packs unlock without a Refine and Mythic pity drops to 40.',
    condition: { kind: 'museum' },
    effect: 'museum',
  },
  ...ELEMENTAL_FAMILIES.flatMap(elementalSets),
  {
    id: 'concord',
    name: 'Concord',
    description: 'One Mythic from every elemental family. Elemental packs guarantee a Legendary.',
    condition: { kind: 'concord' },
    effect: 'concord',
  },
  {
    id: 'atlas',
    name: 'Atlas',
    description: 'All 120 elemental gems. Every Sigil runs at 50%.',
    condition: { kind: 'atlas' },
    effect: 'atlas',
  },
];

/** Every set effect id the engine must know, for the engine's exhaustiveness test. */
export const SET_EFFECT_IDS: readonly string[] = [
  'family-shards-x2',
  'next-tier-bonus-gem-once',
  ...SURFACE_FAMILIES.map((f) => FAMILY_PERK[f].effect),
  'royal-guarantee-legendary',
  'museum',
  ...ELEMENTAL_FAMILIES.map(sigilEffectId),
  'concord',
  'atlas',
];

/** Keys granted when a family-complete set fires. */
export const FAMILY_COMPLETE_KEYS = 1;
