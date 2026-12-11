import type { LodeTraitDef, PackTier, SealId } from './types';

/**
 * Lodes and bosses (Phase 1, expansion plan feature 1 and 2). Starting values
 * from the plan; X1 (lodes engine) owns this file and tunes it, X9 retunes.
 */
export const LODE_TUNING = {
  /**
   * Depth curve: curve(d) = baseHp * hpGrowth ^ (d - 1). Bosses sit on the curve
   * (bossHpMult x curve). Lodes inside a layer are cheap so turrets shred them:
   * HP(d) = curve(layer start) * layerHpShare * layerHpGrowth ^ (d - layer start).
   * Bosses are the walls; the 9 lodes after a boss break in a second or two.
   */
  baseHp: 40,
  hpGrowth: 1.25,
  layerHpShare: 0.1,
  layerHpGrowth: 1.05,
  /** Every Nth depth is a boss. */
  bossEvery: 10,
  /** Boss HP = bossHpMult x the depth curve at that depth. */
  bossHpMult: 6,
  bossDurationS: 30,
  /** Bosses are Armored from this depth, every armoredBossEvery depths (60, 80, ...). */
  armoredBossFrom: 60,
  armoredBossEvery: 20,
  /** A tap deals this many seconds of turret damage. */
  tapDamageS: 0.2,
  weakPointEveryS: 4,
  /** Seconds a weak point stays tappable. */
  weakPointWindowS: 1.5,
  /** A tap on the weak point deals this many seconds of turret damage. */
  weakPointDamageS: 3,
  /** Break Shards = (shardsBase + floor(depth / shardsDepthStep)) x trait shardMult. */
  shardsBase: 1,
  shardsDepthStep: 10,
  /** Traits previewed ahead of the current lode. */
  previewCount: 3,
  /** Offline: most lodes broken in one collect (bounds the loop when farming). */
  offlineMaxBreaks: 30_000,
  /**
   * Family layers: every `bossEvery` depths is one family's layer, in FAMILIES
   * order (the boss closes it). Damage in a layer is x(1 + masteryDamage x that
   * family's mastery, 0..1), so full mastery is x3.
   */
  masteryDamage: 2,
} as const;

/** A boss pack before the cap. `seal: 'random'` rolls one by seal weight. */
export interface BossPackDef {
  tier: PackTier;
  seal: SealId | 'random' | null;
}

/**
 * Per-run boss drops by depth (plan feature 2). The deepest row at or above
 * `fromDepth` applies. The engine caps every tier at one above the best
 * unlocked Dust tier.
 */
export const BOSS_DROPS: readonly { fromDepth: number; packs: readonly BossPackDef[] }[] = [
  {
    fromDepth: 10,
    packs: [
      { tier: 'rough', seal: null },
      { tier: 'rough', seal: null },
    ],
  },
  {
    fromDepth: 20,
    packs: [
      { tier: 'polished', seal: null },
      { tier: 'rough', seal: null },
    ],
  },
  {
    fromDepth: 30,
    packs: [
      { tier: 'polished', seal: 'gilded' },
      { tier: 'polished', seal: null },
    ],
  },
  {
    fromDepth: 40,
    packs: [
      { tier: 'brilliant', seal: null },
      { tier: 'polished', seal: null },
    ],
  },
  {
    fromDepth: 50,
    packs: [{ tier: 'brilliant', seal: 'random' }],
  },
  {
    fromDepth: 60,
    packs: [{ tier: 'royal', seal: null }],
  },
  {
    fromDepth: 80,
    packs: [{ tier: 'royal', seal: 'random' }],
  },
];

/** Lifetime first-clear rewards, paid once per boss depth. */
export const BOSS_FIRST_CLEAR = {
  /** Jeweler's Choice offers. */
  choiceDepths: [30, 70],
  /** One Key each. */
  keyDepths: [50, 100, 150, 200],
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
