/**
 * Engine tuning constants and the effect-id vocabulary the engine interprets.
 * WP1 content must use these ids for set bonuses (SetBonusDef.effect) and
 * relic effects (GemDef.relicEffect). WP9 tunes the numbers.
 */
import type { PackTier, Rarity } from '@facet/content';

/** Dust per second produced by one mine before any multiplier. */
export const BASE_MINE_DUST_PER_S = 1;
/** Shots per second of one turret before fire-rate upgrades (one shot per 1.4 s). */
export const BASE_SHOTS_PER_S = 1 / 1.4;
/** Dust multiplier of a crit bolt before Crit-damage upgrades. */
export const BASE_CRIT_MULT = 4;
/** Crit chance cap. */
export const MAX_CRIT_CHANCE = 0.3;
/**
 * Run economy numbers, in one object so the balance tools can sweep them.
 * The engine treats it as read-only.
 *
 * Mines: the Nth Dust-bought mine costs mineBaseCost x mineCostGrowth ^ (N - 1).
 * Seams are the in-run compounding Dust sink: every seamStep Dust-bought mines
 * strike a deeper seam and multiply all mine output by seamMult, so mine output
 * is mines x seamMult ^ floor(mines / seamStep). Mine costs grow faster than
 * seams pay, so each seam takes longer than the last. Both reset on Refine.
 *
 * Collection multiplier = (1 + summed gem bonus) ^ collectionPower.
 */
export const ECONOMY = {
  mineBaseCost: 95,
  mineCostGrowth: 1.43,
  seamStep: 5,
  seamMult: 2.1,
  collectionPower: 1,
  /**
   * Dust pack prices x (1 + Prisms earned) ^ prismPricePower. Carried-over income
   * (collection, Prism Light) is amplified by Seams, so without this every run
   * after the first rushes the pack ladder and Refines bunch up. 0 in the first run.
   */
  prismPricePower: 4,
  /**
   * Boosters (fragments rework, 2026-12-16): 1 = owned boosters apply, 0 = they
   * do not (balance guards and `npm run balance -- --boost 0` measure the economy
   * without them). Values are in content/boosters.ts.
   */
  boostersOn: 1,
  /**
   * Chance a surface card is drawn from the gems of its rarity not owned yet (packs.ts).
   * Packs are far rarer since the volume cut (PACK_PRICE_GROWTH), so more of a pack is new.
   */
  newGemBias: 0.5,
  /** Pity counts (PackTierDef.pity.packs, the Museum's 40) are divided by this (economy.pityRule). */
  pityDivisor: 6,
  /** Packs a boss win pays at most (the first rows of BOSS_DROPS; the family pack is one of them). */
  bossPackCount: 1,
  /** Whether bosses Deep Start skips pay their packs. */
  deepStartPacks: false,
};
/**
 * Dust pack prices grow by this factor per pack of the same tier bought in the
 * current run, and reset on Refine. Keeps each tier a real choice while income
 * grows exponentially (WP9 balance).
 */
export const PACK_PRICE_GROWTH: Readonly<Record<PackTier, number>> = {
  rough: 1.6,
  polished: 1.41,
  brilliant: 1.51,
  royal: 1.72,
  relic: 1,
  // Elemental Realms: placeholder; E9 tunes.
  // E9: x10,000 per Elemental pack per run: a run buys a few, whatever the booster-scaled income.
  elemental: 1e4,
};
/**
 * Pack supply (economy.packSupplyDebt): the Dust tiers share a supply that refills one
 * pack per refillS of run time, banks up to `bank`, and starts a run with `start`.
 * Buying past it costs x + x^3 / curve price steps for the xth pack ahead.
 */
export const PACK_SUPPLY = {
  refillS: 60,
  bank: 5,
  start: 3,
  curve: 0.6,
};
/** Flat Dust per tap before Steady Hands and relics. */
export const BASE_TAP_DUST = 1;

/** Chance per opened pack to drop 1 Key, by tier. Tiers absent never drop Keys. */
export const KEY_DROP_CHANCE: Partial<Record<PackTier, number>> = { royal: 0.1 };

/** Shards per milestone step: step N pays MILESTONE_SHARDS_PER_STEP * N. */
export const MILESTONE_SHARDS_PER_STEP = 10;

/** Offline earnings. */
export const OFFLINE_BASE_CAP_S = 8 * 3600;
export const OFFLINE_BASE_RATE = 0.5;

/** Rich Veins defaults when the upgrade node omits them. */
export const DEFAULT_VEIN = { intervalS: 60, mult: 10, durationS: 5 };
/** Volley charges that can be banked (manual mode). A full meter on a full bank fires one. */
export const VOLLEY_BANK = 2;
/**
 * Battery heat (Derived.battery.heat): 0 up to coolShotsPerS (the fastest rate
 * the Mine draws one bolt per shot), 1 at hotShotsPerS, log-scaled between.
 */
export const BATTERY_HEAT = { coolShotsPerS: 1 / 0.3, hotShotsPerS: 100 / 3 };

/** Polished stays unlocked at run start once the player has refined at least once. */
export const TIER_UNLOCKED_AFTER_FIRST_REFINE: PackTier = 'polished';
/** Museum set lowers every Mythic pity to this many packs. */
export const MUSEUM_MYTHIC_PITY = 40;

/** Twin Stone relic: every Nth pack opened is rolled twice. */
export const TWIN_PRISM_EVERY = 10;
/** Philosopher's Stone: Common duplicates shatter into this many seconds of income as Dust. */
export const GEODE_INCOME_SECONDS = 10;

/**
 * Set bonus effect ids (SetBonusDef.effect), matching WP1's SET_EFFECT_IDS.
 * Family-complete sets (condition kind 'family') also grant FAMILY_COMPLETE_KEYS.
 */
export const SET_EFFECTS = {
  /** Family Commons: Shards from that family's duplicates x2. */
  familyShardsX2: 'family-shards-x2',
  /** Family Rares: +1 gem per pack from the next tier up, once per run (per family). */
  familyBonusSlot: 'next-tier-bonus-gem-once',
  emberTapX5: 'ember-tap-burst-x5',
  tideOfflineCap4h: 'tide-offline-cap-plus-4h',
  verdantShards50: 'verdant-shard-yield-plus-50',
  stormLuck5: 'storm-luck-plus-5',
  umbraDiscount15: 'umbra-pack-price-minus-15',
  lumenPrisms20: 'lumen-prism-gain-plus-20',
  /** Rainbow: Royal packs guarantee a Legendary. */
  rainbowRoyalLegendary: 'royal-guarantee-legendary',
  /** Museum: Relic packs unlock without a Refine and Mythic pity drops to 40. */
  museum: 'museum',
} as const;

export const FAMILY_COMPLETE_KEYS = 1;

/** Relic effect ids (GemDef.relicEffect / RelicEffectDef.id), matching WP1's RELIC_EFFECTS. */
export const RELIC_EFFECTS = {
  /** Offline earnings at 100% rate. */
  offlineFullRate: 'offline-full-rate',
  /** Every 10th pack opened is rolled and granted twice. */
  twinPack: 'every-tenth-pack-doubles',
  /** Every tap grants at least 1 second of current income. */
  tapOneSecond: 'tap-is-one-second',
  /** Common duplicates shatter into Dust worth 10 s of income instead of Shards. */
  commonDupesToDust: 'common-dupes-to-dust',
  /** Luck cap 30 -> 40 points. */
  luckCapPlus10: 'luck-cap-plus-10',
  /** Royal Key drop chance x2. */
  royalKeyX2: 'royal-key-chance-x2',
  /** Every duplicate shatters for x2 Shards. */
  shatterX2: 'shatter-shards-x2',
  /** Offline cap +8 h. */
  offlineCapPlus8h: 'offline-cap-plus-8h',
  /** Each pack bought with Dust has a 5% chance to be free. */
  freePack5: 'free-pack-chance-5',
  /** Auto-Opener and Mk II intervals halved. */
  autoOpenerHalf: 'auto-opener-half-interval',
  /** Crafting costs half. */
  craftHalf: 'craft-cost-half',
  /** Refine grants 2 Keys instead of 1. */
  refineExtraKey: 'refine-extra-key',
} as const;

export const LUCK_CAP_WITH_LOUPE = 40;
export const FREE_PACK_CHANCE = 0.05;
export const REROLL_KEY_COST = 1;

export const RARITY_RANK: Readonly<Record<Rarity, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};

/**
 * Elemental Realms engine numbers (E2 at plan numbers; E9 tunes them from the sim).
 *
 * Prisms in a realm come from cycle score (score gained since the last Attune):
 * floor(e ^ ((cycle score - cyclePrismFirstScore) / cyclePrismScorePerE)). A
 * complete realm family at 5 stars is about 1,770 cycle score (5x weights), which
 * is about 60 Prisms; the first Prism comes at 120 (a few commons and uncommons).
 *
 * lodeHpMult multiplies every lode and boss HP while attuned (the booster lever).
 */
export const REALM_TUNING = {
  /** Set effect ids of the elemental Concord and Atlas sets (E1 content). */
  concordEffect: 'concord',
  atlasEffect: 'atlas',
  /** Sigil strength once Atlas is complete ("Every Sigil runs at 50%"). */
  atlasSigilStrength: 0.5,
  /** Shortest boss fight when bossTimeS is negative (Burn). */
  minBossDurationS: 5,
  /**
   * Cycle Prisms = exp((realm score - first) / perE). E9 tuned exp((family score - 700) / 305)
   * for one family at 5x weights (~33 at a complete family on 5 stars). Schema 8 (R7): the
   * score is six families at 1x, six times one family's, so the curve is scaled by 6 and a
   * complete realm pays what a complete first-build family did. The surface formula
   * (640/600) would pay ~11 there, far under the ~60 per realm target. R9 measured
   * 57-61 Prisms at each Sigil with this curve, so it stays.
   */
  cyclePrismFirstScore: 840,
  cyclePrismScorePerE: 366,
  lodeHpMult: 1,
  /**
   * Boosters from a finished realm: realm lode HP and the Elemental pack price take
   * sigilAbsorb ^ Sigils while attuned (economy.realmBoostAbsorb), so each realm
   * starts about as hard as the first. Fragments rework: 1 vs 10 moved six Sigils
   * 33.0/32.8 h -> 33.2/35.3 h (seeds 1/2); 10 kept (realm boosters are mostly not power).
   */
  sigilAbsorb: 10,
  /** Share of non-Elemental packs whose first card is the realm family's while attuned (the realm slot). */
  realmSlotChance: 1,
  /** Share of realm-boss wins that pay an Elemental pack (bosses Deep Start skips never do). */
  bossElementalChance: 0.04,
  /**
   * Chance a realm card is an unowned gem: of its rarity, else of the nearest lower
   * rarity with one (Luck drains Common weight). R9: the main realm pacing lever;
   * 0.02 puts a realm at 5-12 h and six Sigils at 42-51 h (0.04: 22-29 h).
   */
  newGemBias: 0.02,
};
