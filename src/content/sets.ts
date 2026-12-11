import type { SetBonusDef, SurfaceFamily } from './types';
import { SURFACE_FAMILIES } from './types';

const FAMILY_NAMES: Readonly<Record<SurfaceFamily, string>> = {
  ember: 'Ember',
  tide: 'Tide',
  verdant: 'Verdant',
  storm: 'Storm',
  umbra: 'Umbra',
  lumen: 'Lumen',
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

function familySets(family: SurfaceFamily): SetBonusDef[] {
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
    {
      id: `${family}-complete`,
      name: `${n} Complete`,
      description: `All 20 ${n} gems. 1 Key, and ${FAMILY_PERK[family].text}.`,
      condition: { kind: 'family', family },
      effect: FAMILY_PERK[family].effect,
    },
  ];
}

/** 18 family sets + Rainbow + Museum = 20. */
export const SETS: readonly SetBonusDef[] = [
  ...SURFACE_FAMILIES.flatMap(familySets),
  {
    id: 'rainbow',
    name: 'Rainbow',
    description: 'One Mythic from every family. Royal packs guarantee a Legendary.',
    condition: { kind: 'rainbow' },
    effect: 'royal-guarantee-legendary',
  },
  {
    id: 'museum',
    name: 'Museum',
    description: 'All 120 gems. Relic packs unlock without a Refine and Mythic pity drops to 40.',
    condition: { kind: 'museum' },
    effect: 'museum',
  },
];

/** Every set effect id the engine must know, for the engine's exhaustiveness test. */
export const SET_EFFECT_IDS: readonly string[] = [
  'family-shards-x2',
  'next-tier-bonus-gem-once',
  ...SURFACE_FAMILIES.map((f) => FAMILY_PERK[f].effect),
  'royal-guarantee-legendary',
  'museum',
];

/** Keys granted when a family-complete set fires. */
export const FAMILY_COMPLETE_KEYS = 1;
