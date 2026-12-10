import type { SealDef } from './types';

/**
 * Pack Seals (Phase 1, expansion plan feature 3). Starting values from the
 * plan; X4 (seals and queue) owns this file.
 */
export const SEAL_TUNING = {
  /** Chance a bought pack is sealed before Sealwright. */
  baseChance: 0.12,
  /** Seal chance of packs dropped by Glints and Hauls. */
  dropChance: { glint: 0.5, haul: 0.25 },
} as const;

export const SEALS_DEF: readonly SealDef[] = [
  { id: 'heavy', name: 'Heavy', description: '+2 gems.', weight: 0.35 },
  { id: 'gilded', name: 'Gilded', description: 'One slot is one rarity better.', weight: 0.3 },
  { id: 'family', name: 'Family', description: 'Every slot from one family.', weight: 0.2 },
  { id: 'twin', name: 'Twin', description: 'Opens twice.', weight: 0.12 },
  {
    id: 'prismatic',
    name: 'Prismatic',
    description: 'The best slot becomes Legendary (Epic below Brilliant).',
    weight: 0.03,
  },
];
