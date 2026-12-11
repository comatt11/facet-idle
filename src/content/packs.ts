import type { PackTierDef } from './types';

/**
 * Pack tiers, per the design doc "Packs and rarity tables". Weights are per
 * slot; the engine rolls each slot independently, then applies
 * guaranteedMinRarity and pity. Keys drop from Royal packs at 10% (engine rule,
 * see ROYAL_KEY_DROP_CHANCE).
 */
export const PACKS: readonly PackTierDef[] = [
  {
    id: 'rough',
    name: 'Rough Pack',
    price: { currency: 'dust', amount: 30 },
    gemsPerPack: 2,
    relicSlots: 0,
    unlock: { kind: 'start' },
    weights: { common: 0.7, uncommon: 0.25, rare: 0.05, epic: 0, legendary: 0, mythic: 0 },
  },
  {
    id: 'polished',
    name: 'Polished Pack',
    price: { currency: 'dust', amount: 9_700 },
    gemsPerPack: 3,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'rough', count: 11 },
    weights: { common: 0.5, uncommon: 0.32, rare: 0.15, epic: 0.03, legendary: 0, mythic: 0 },
    guaranteedMinRarity: 'rare',
  },
  {
    id: 'brilliant',
    name: 'Brilliant Pack',
    price: { currency: 'dust', amount: 610_000 },
    gemsPerPack: 4,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'polished', count: 9 },
    weights: { common: 0.3, uncommon: 0.35, rare: 0.24, epic: 0.09, legendary: 0.02, mythic: 0 },
    guaranteedMinRarity: 'rare',
    pity: { rarity: 'legendary', packs: 60 },
  },
  {
    id: 'royal',
    name: 'Royal Pack',
    price: { currency: 'dust', amount: 2_800_000 },
    gemsPerPack: 5,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'brilliant', count: 10 },
    weights: { common: 0.1, uncommon: 0.25, rare: 0.35, epic: 0.2, legendary: 0.08, mythic: 0.02 },
    guaranteedMinRarity: 'epic',
    pity: { rarity: 'mythic', packs: 80 },
  },
  {
    id: 'relic',
    name: 'Relic Pack',
    price: { currency: 'keys', amount: 3 },
    gemsPerPack: 3,
    relicSlots: 1,
    unlock: { kind: 'refine', count: 1 },
    weights: { common: 0, uncommon: 0, rare: 0.3, epic: 0.4, legendary: 0.22, mythic: 0.08 },
  },
  {
    // Elemental Realms (E0 placeholder at plan numbers; E2 rolls it, E9 sets the price).
    // Every card is from the attuned realm's family. Never unlocked before an Attune.
    id: 'elemental',
    name: 'Elemental Pack',
    price: { currency: 'dust', amount: 1e9 },
    gemsPerPack: 5,
    relicSlots: 0,
    unlock: { kind: 'realmBoss' },
    // E9: commons and uncommons in the mix so a realm's low tiers fill first; Mythic 3% paces the Sigil.
    weights: { common: 0.3, uncommon: 0.25, rare: 0.2, epic: 0.14, legendary: 0.08, mythic: 0.03 },
  },
];

/** Keys drop only from Royal packs, at this chance per pack. */
export const ROYAL_KEY_DROP_CHANCE = 0.1;
/** Rerolling one gem in an opened pack costs this many Keys. */
export const REROLL_KEY_COST = 1;
/** Mythic pity for Royal once the Museum set is complete. */
export const MUSEUM_MYTHIC_PITY_PACKS = 40;
