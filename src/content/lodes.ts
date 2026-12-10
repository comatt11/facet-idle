import type { LodeTraitDef } from './types';

/**
 * Lodes and bosses (Phase 1, expansion plan feature 1 and 2). Starting values
 * from the plan; X1 (lodes engine) owns this file and tunes it, X9 retunes.
 */
export const LODE_TUNING = {
  /** HP(d) = baseHp * hpGrowth ^ (d - 1). */
  baseHp: 40,
  hpGrowth: 1.25,
  /** Every Nth depth is a boss. */
  bossEvery: 10,
  /** Boss HP = bossHpMult x the normal lode at that depth. */
  bossHpMult: 2,
  bossDurationS: 30,
  /** A tap deals this many seconds of turret damage. */
  tapDamageS: 0.2,
  weakPointEveryS: 4,
  /** A tap on the weak point deals this many seconds of turret damage. */
  weakPointDamageS: 3,
  /** Break Shards = 1 + floor(depth / shardsDepthStep). */
  shardsDepthStep: 10,
  /** Traits previewed ahead of the current lode. */
  previewCount: 3,
} as const;

export const LODE_TRAITS_DEF: readonly LodeTraitDef[] = [
  {
    id: 'plain',
    name: 'Plain',
    description: 'A plain lode.',
    weight: 0.56,
    minDepth: 1,
    hpMult: 1,
    coreFraction: 0.1,
    shardMult: 1,
    nonCritDamageMult: 1,
    dropsPack: false,
  },
  {
    id: 'rich',
    name: 'Rich',
    description: 'The core pays half the lode in Dust.',
    weight: 0.15,
    minDepth: 1,
    hpMult: 1,
    coreFraction: 0.5,
    shardMult: 1,
    nonCritDamageMult: 1,
    dropsPack: false,
  },
  {
    id: 'shardbearing',
    name: 'Shardbearing',
    description: 'Shards x5 on break.',
    weight: 0.12,
    minDepth: 1,
    hpMult: 1,
    coreFraction: 0.1,
    shardMult: 5,
    nonCritDamageMult: 1,
    dropsPack: false,
  },
  {
    id: 'brittle',
    name: 'Brittle',
    description: 'Half HP.',
    weight: 0.08,
    minDepth: 1,
    hpMult: 0.5,
    coreFraction: 0.1,
    shardMult: 1,
    nonCritDamageMult: 1,
    dropsPack: false,
  },
  {
    id: 'armored',
    name: 'Armored',
    description: 'Non-crit bolts deal half. Shards x3.',
    weight: 0.05,
    minDepth: 20,
    hpMult: 1,
    coreFraction: 0.1,
    shardMult: 3,
    nonCritDamageMult: 0.5,
    dropsPack: false,
  },
  {
    id: 'geode',
    name: 'Geode',
    description: 'Drops a pack one tier under the best unlocked.',
    weight: 0.04,
    minDepth: 1,
    hpMult: 1,
    coreFraction: 0.1,
    shardMult: 1,
    nonCritDamageMult: 1,
    dropsPack: true,
  },
];
