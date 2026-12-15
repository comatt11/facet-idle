import type { ElementalFamily, Family, RealmId, SetBonusDef, SurfaceFamily } from './types';
import {
  ELEMENTAL_FAMILIES,
  FAMILY_NAMES,
  REALMS,
  REALM_FAMILIES,
  SURFACE_FAMILIES,
} from './types';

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
 * Schema 8: each realm's Treasury (all 120 of its gems) pays its Sigil (the realm
 * tick grants it, E3 runs the rule at SIGIL_STRENGTH in other realms).
 */
const REALM_TEXT: Readonly<Record<RealmId, { name: string; rule: string }>> = {
  fire: { name: 'Fire', rule: 'Burn' },
  water: { name: 'Water', rule: 'Flow' },
  ice: { name: 'Ice', rule: 'Freeze' },
  nature: { name: 'Nature', rule: 'Growth' },
  sand: { name: 'Sand', rule: 'Erosion' },
  metal: { name: 'Metal', rule: 'Temper' },
};

/** Effect id of a realm's Treasury set (its Sigil). */
export const sigilEffectId = (realm: RealmId): string => `${realm}-sigil`;
/** Effect id of a realm's Spectrum set. */
export const spectrumEffectId = (realm: RealmId): string => `${realm}-spectrum`;
/** Effect of an elemental family's Complete set: its Key (FAMILY_COMPLETE_KEYS) and booster only. */
export const ELEMENTAL_COMPLETE_EFFECT = 'elemental-complete';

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

function elementalFamilySets(family: ElementalFamily): SetBonusDef[] {
  const n = FAMILY_NAMES[family];
  return [
    ...commonsAndRares(family),
    {
      id: `${family}-complete`,
      name: `${n} Complete`,
      description: `All 20 ${n} gems. 1 Key.`,
      condition: { kind: 'family', family },
      effect: ELEMENTAL_COMPLETE_EFFECT,
    },
  ];
}

/**
 * A realm's 20 sets (schema 8): Commons, Rares and Complete for each of its six
 * families, then Spectrum and Treasury. Text is a template; R1-R6 may reword it.
 */
export function realmSets(realm: RealmId): SetBonusDef[] {
  const { name, rule } = REALM_TEXT[realm];
  return [
    ...REALM_FAMILIES[realm].flatMap(elementalFamilySets),
    {
      id: `${realm}-spectrum`,
      name: `${name} Spectrum`,
      description: `One Mythic from each of the six ${name} families.`,
      condition: { kind: 'realmSpectrum', realm },
      effect: spectrumEffectId(realm),
    },
    {
      id: `${realm}-treasury`,
      name: `${name} Treasury`,
      description: `All 120 ${name} gems. 1 Essence, and the ${name} Sigil: ${rule} at 25% in every other realm.`,
      condition: { kind: 'realmTreasury', realm },
      effect: sigilEffectId(realm),
    },
  ];
}

/**
 * 142 sets. Surface: 18 family sets + Rainbow + Museum. Elemental Realms
 * (schema 8): 20 per realm (realmSets) + Concord + Atlas. Every completed set is
 * also a booster card.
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
  ...REALMS.flatMap(realmSets),
  {
    id: 'concord',
    name: 'Concord',
    description: 'Every realm Spectrum. Elemental packs guarantee a Legendary.',
    condition: { kind: 'concord' },
    effect: 'concord',
  },
  {
    id: 'atlas',
    name: 'Atlas',
    description: `All ${ELEMENTAL_FAMILIES.length * 20} elemental gems. Every Sigil runs at 50%.`,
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
  ELEMENTAL_COMPLETE_EFFECT,
  ...REALMS.map(spectrumEffectId),
  ...REALMS.map(sigilEffectId),
  'concord',
  'atlas',
];

/** Keys granted when a family-complete set fires. */
export const FAMILY_COMPLETE_KEYS = 1;
