/**
 * Content type contract (WP0). WP1 fills these with data; every other package
 * reads them. Changing a shape here is a contract change: tell the other threads.
 *
 * Numbers in content are plain doubles. Percentages are expressed as fractions
 * (0.05 = 5%) unless the field name says "points" (luck points, offline points).
 */

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

/** The six launch families. Rainbow, Museum, the Mine's layer cycle and the Colossus use only these. */
export const SURFACE_FAMILIES = ['ember', 'tide', 'verdant', 'storm', 'umbra', 'lumen'] as const;
export type SurfaceFamily = (typeof SURFACE_FAMILIES)[number];

/**
 * Elemental Realms. Schema 8 (R0, Dallas 2026-12-15): every realm mirrors the
 * surface, six families of 20 gems, one per surface column (Ember, Tide, Verdant,
 * Storm, Umbra, Lumen order). Realm-major order: Fire's six, then Water's, ...
 * The first-build family of each realm (blaze, torrent, rime, bloom, mirage,
 * alloy) keeps its id and sits in its paired column. REALM_FAMILIES groups them.
 * Their gems drop only while attuned to their realm (realm switch).
 */
export const ELEMENTAL_FAMILIES = [
  // Fire
  'blaze',
  'steam',
  'charwood',
  'firebolt',
  'smokeglass',
  'sunfire',
  // Water
  'geyser',
  'torrent',
  'lagoon',
  'waterspout',
  'fathom',
  'wavelight',
  // Ice
  'thaw',
  'snowdrift',
  'permafrost',
  'hail',
  'polarnight',
  'rime',
  // Nature
  'briar',
  'marsh',
  'bloom',
  'windseed',
  'spore',
  'lightbloom',
  // Sand
  'scree',
  'delta',
  'thistle',
  'gust',
  'mirage',
  'sunsand',
  // Metal
  'slag',
  'mercury',
  'patina',
  'alloy',
  'iron',
  'gilt',
] as const;
export type ElementalFamily = (typeof ELEMENTAL_FAMILIES)[number];

/** Every family: the six surface families, then the six elemental ones. */
export const FAMILIES = [...SURFACE_FAMILIES, ...ELEMENTAL_FAMILIES] as const;
export type Family = SurfaceFamily | ElementalFamily;

const SURFACE_SET: ReadonlySet<string> = new Set(SURFACE_FAMILIES);
const ELEMENTAL_SET: ReadonlySet<string> = new Set(ELEMENTAL_FAMILIES);
export const isSurfaceFamily = (f: string | null | undefined): f is SurfaceFamily =>
  SURFACE_SET.has(f ?? '');
export const isElementalFamily = (f: string | null | undefined): f is ElementalFamily =>
  ELEMENTAL_SET.has(f ?? '');

/** Player-facing family names (docs/glossary.md). One name per family. */
export const FAMILY_NAMES: Readonly<Record<Family, string>> = {
  ember: 'Ember',
  tide: 'Tide',
  verdant: 'Verdant',
  storm: 'Storm',
  umbra: 'Umbra',
  lumen: 'Lumen',
  blaze: 'Blaze',
  steam: 'Steam',
  charwood: 'Charwood',
  firebolt: 'Firebolt',
  smokeglass: 'Smokeglass',
  sunfire: 'Sunfire',
  geyser: 'Geyser',
  torrent: 'Torrent',
  lagoon: 'Lagoon',
  waterspout: 'Waterspout',
  fathom: 'Fathom',
  wavelight: 'Wavelight',
  thaw: 'Thaw',
  snowdrift: 'Snowdrift',
  permafrost: 'Permafrost',
  hail: 'Hail',
  polarnight: 'Polarnight',
  rime: 'Rime',
  briar: 'Briar',
  marsh: 'Marsh',
  bloom: 'Bloom',
  windseed: 'Windseed',
  spore: 'Spore',
  lightbloom: 'Lightbloom',
  scree: 'Scree',
  delta: 'Delta',
  thistle: 'Thistle',
  gust: 'Gust',
  mirage: 'Mirage',
  sunsand: 'Sunsand',
  slag: 'Slag',
  mercury: 'Mercury',
  patina: 'Patina',
  alloy: 'Alloy',
  iron: 'Iron',
  gilt: 'Gilt',
};

/**
 * Pack tiers. 'elemental' (E0) is the realm tier: Dust-priced, every card from
 * the attuned realm's family, unlocked by the first realm boss. It is never
 * unlocked before an Attune, so tier-order logic (best unlocked tier) is unchanged
 * on the surface. Use SURFACE_PACK_TIERS for the five launch tiers.
 */
export const PACK_TIERS = [
  'rough',
  'polished',
  'brilliant',
  'royal',
  'relic',
  'elemental',
] as const;
export type PackTier = (typeof PACK_TIERS)[number];
export const SURFACE_PACK_TIERS = ['rough', 'polished', 'brilliant', 'royal', 'relic'] as const;
export const REALM_PACK_TIER = 'elemental' satisfies PackTier;

/** The 8 SVG cut silhouettes WP7 renders. */
export const CUTS = [
  'round',
  'oval',
  'pear',
  'marquise',
  'emerald',
  'cushion',
  'trillion',
  'heart',
  // Elemental Realms (E0): used by elemental gems only. Drawn by E4.
  'droplet',
  'spire',
  'ingot',
] as const;
export type Cut = (typeof CUTS)[number];
/** The 8 launch cuts (surface gems). */
export const SURFACE_CUTS = CUTS.slice(0, 8) as readonly Cut[];

export const CURRENCIES = ['dust', 'shards', 'prisms', 'keys'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Shard trees. 'breaker' (upgrade tree expansion, 2026-12-16): lode, boss and core play. */
export const TREES = ['mining', 'packs', 'refinery', 'breaker'] as const;
export type TreeId = (typeof TREES)[number];

/** Gems per family per rarity at launch: 6/5/4/3/1/1 = 20. */
export const GEMS_PER_FAMILY_BY_RARITY: Readonly<Record<Rarity, number>> = {
  common: 6,
  uncommon: 5,
  rare: 4,
  epic: 3,
  legendary: 1,
  mythic: 1,
};

/** Shards granted when a duplicate of this rarity shatters. */
export const SHATTER_SHARDS: Readonly<Record<Rarity, number>> = {
  common: 1,
  uncommon: 3,
  rare: 10,
  epic: 40,
  legendary: 200,
  mythic: 1000,
};

/** Flat income bonus (fraction) per unique gem owned. Stars add 20% of this each. */
export const GEM_INCOME_BONUS: Readonly<Record<Rarity, number>> = {
  common: 0.01,
  uncommon: 0.02,
  rare: 0.05,
  epic: 0.12,
  legendary: 0.3,
  mythic: 0.75,
};

/** Collection score weight per rarity. score = sum(weight * (1 + stars * 0.2)). */
export const SCORE_WEIGHT: Readonly<Record<Rarity, number>> = {
  common: 1,
  uncommon: 2,
  rare: 5,
  epic: 12,
  legendary: 30,
  mythic: 75,
};

export const MAX_STARS = 5;
export const STAR_BONUS_FRACTION = 0.2;
export const CRAFT_COST_MULTIPLIER = 20;
export const REFINE_SCORE_THRESHOLD = 300;
/**
 * Prisms earned in total = floor(e ^ ((score - PRISM_FIRST_SCORE) / PRISM_SCORE_PER_E) x gain).
 * The first Prism comes at PRISM_FIRST_SCORE; every PRISM_SCORE_PER_E x ln 2 (~563) more
 * score doubles the total, so 60 Prisms at the 3,924 maximum. Exponential in score keeps
 * the score needed per doubling constant, so early Refines don't bunch up.
 */
export const PRISM_FIRST_SCORE = 640;
export const PRISM_SCORE_PER_E = 600;
export const LUCK_POINT_CAP = 30;

/** Ids are plain strings, kebab-case, globally unique within their kind. */
export type GemId = string;
export type RelicEffectId = string;
export type UpgradeId = string;
export type PrismPerkId = string;
export type SetBonusId = string;
export type AchievementId = string;

export interface GemDef {
  id: GemId;
  name: string;
  /** Relics have no family. */
  family: Family | null;
  rarity: Rarity;
  cut: Cut;
  /** [primary, secondary] CSS colours used by the SVG generator. */
  colors: readonly [string, string];
  /** One line. */
  flavor: string;
  /** Present only on relics: the rule-changing effect the engine applies. */
  relicEffect?: RelicEffectId;
  /**
   * Schema 8 (R0): a generated stand-in for a realm family whose content package
   * (R1-R6) has not landed. Its id is final (`<family>-<rarity>-<n>`): content
   * packages replace name, cut, colours and flavour and drop this flag, never the id.
   */
  placeholder?: true;
}

export type PackUnlock =
  | { kind: 'start' }
  | { kind: 'opened'; tier: PackTier; count: number }
  | { kind: 'refine'; count: number }
  /** Elemental Realms: the first realm boss beaten (any realm). E2 evaluates it. */
  | { kind: 'realmBoss' };

export interface PackTierDef {
  id: PackTier;
  name: string;
  price: { currency: Currency; amount: number };
  /** Gems rolled from the weight table (relic slot not included). */
  gemsPerPack: number;
  /** Extra slots that always hold a relic (1 for the Relic tier, else 0). */
  relicSlots: number;
  unlock: PackUnlock;
  /** Per-slot rarity weights; they should sum to 1. */
  weights: Readonly<Record<Rarity, number>>;
  /** At least one card of this rarity or better is forced per pack. */
  guaranteedMinRarity?: Rarity;
  /** Pity: force `rarity` on the Nth pack without one. Persists through Refine. */
  pity?: { rarity: Rarity; packs: number };
}

/**
 * Upgrade effects are data, interpreted by the engine. Add a new kind here when
 * WP1 needs one the engine does not support yet, and tell the WP2 thread.
 */
export type UpgradeEffect =
  | { kind: 'incomeMult'; perLevel: number }
  /** Turret fire rate, additive: x(1 + perLevel * level). Dust scales with shots. */
  | { kind: 'fireRate'; perLevel: number }
  /** Turret fire rate, compounding: x(1 + perLevel) ^ level. */
  | { kind: 'fireRateMult'; perLevel: number }
  /** Extra bolts per shot. */
  | { kind: 'multiShot'; perLevel: number }
  /** Chance (0..1) per level that a bolt crits. */
  | { kind: 'critChance'; perLevel: number }
  /** Added to the crit Dust multiplier per level. */
  | { kind: 'critMult'; perLevel: number }
  | { kind: 'extraMine'; perLevel: number }
  | { kind: 'tapSeconds'; perLevel: number }
  | { kind: 'richVeins'; intervalS: number; mult: number; durationS: number }
  | { kind: 'packDiscount'; perLevel: number }
  | { kind: 'extraSlot'; perLevel: number }
  | { kind: 'luckPoints'; perLevel: number }
  | { kind: 'revealSpeed'; perLevel: number }
  | { kind: 'autoOpener'; intervalS: number }
  | { kind: 'shardMult'; perLevel: number }
  | { kind: 'unlockCrafting' }
  | { kind: 'craftDiscount'; perLevel: number }
  | { kind: 'starPolish'; mult: number }
  /** Sealwright (Phase 1): added to the chance (0..1) that a bought pack is sealed, per level. */
  | { kind: 'sealChance'; perLevel: number }
  /**
   * Fusion Press (Phase 2): in a bulk open of at least `minBatch` packs, three
   * shattered duplicates of one rarity fuse into one gem of the next rarity, up
   * to `topRarity` (the Crucible relic raises it to Mythic).
   */
  | { kind: 'fusion'; minBatch: number; topRarity: Rarity }
  // Upgrade tree expansion (2026-12-16). Tier-2 and endless nodes.
  /** Deadeye: crit chance and the crit chance cap both rise by perLevel per level. */
  | { kind: 'critCap'; perLevel: number }
  /** Long Charge: seconds added to every Volley per level. */
  | { kind: 'volleyDuration'; perLevel: number }
  /** Calibration: turret output x(1 + perLevel) ^ level (Dust and, through it, lode damage). */
  | { kind: 'turretOutput'; perLevel: number }
  /** Swift Opener: seconds taken off the Auto-Opener interval per level (floor minS). */
  | { kind: 'autoOpenerFaster'; perLevel: number; minS: number }
  /** Mythic Sense: every pity count x(1 - perLevel x level), at least 1 pack. */
  | { kind: 'pityCut'; perLevel: number }
  /** Keen Eye: Luck points and the Luck cap both rise by perLevel per level. */
  | { kind: 'luckCap'; perLevel: number }
  /** Haggle: Dust pack prices x(1 - perLevel) ^ level. */
  | { kind: 'packPrice'; perLevel: number }
  /** Radiant Lathe: Radiant duplicates needed x(1 - perLevel) ^ level, at least 1. */
  | { kind: 'radiantCost'; perLevel: number }
  // Breaker tree: lode damage modifiers (Mods.damage). Damage only, except coreDust.
  /** Boss Clock: seconds added to every boss timer per level. */
  | { kind: 'bossTime'; perLevel: number }
  /** Heavy Rounds: boss damage x(1 + perLevel) ^ level. */
  | { kind: 'bossDamage'; perLevel: number }
  /** Finisher: damage x(1 + perLevel x level) while a lode is at or under `below` of its HP. */
  | { kind: 'finisher'; below: number; perLevel: number }
  /** Follow-through: damage past a lode's HP carries into the next lode. */
  | { kind: 'overkill' }
  /** Core Tap: lode core Dust x(1 + perLevel x level). */
  | { kind: 'coreDust'; perLevel: number }
  /** Prospecting: trait roll weight points added per level (0.05 = 5 points). */
  | { kind: 'traitWeight'; traits: readonly LodeTraitId[]; perLevel: number }
  /** Pressure: all lode damage x(1 + perLevel) ^ level. */
  | { kind: 'lodeDamage'; perLevel: number };

export interface UpgradeNodeDef {
  id: UpgradeId;
  tree: TreeId;
  name: string;
  description: string;
  /** Infinity for an endless node (no cap; the cost keeps growing). */
  maxLevel: number;
  /** cost(level) = baseCost * costGrowth ^ level, in Shards. */
  baseCost: number;
  costGrowth: number;
  /** Node that must be at level >= 1 before this one is purchasable. */
  requires?: UpgradeId;
  effect: UpgradeEffect;
}

export type PrismPerkEffect =
  | { kind: 'headStart'; dustPerLevel: number; roughPacksPerLevel: number }
  | { kind: 'incomeMult'; perLevel: number }
  | { kind: 'offlineCapHours'; perLevel: number }
  | { kind: 'offlineRatePoints'; perLevel: number }
  | { kind: 'startTier'; tiersByLevel: readonly PackTier[] }
  | { kind: 'mythicPoints'; tier: PackTier; perLevel: number }
  | { kind: 'offlineAutoOpener'; intervalS: number }
  // Phase 2 automation perks. Each can be switched off in Settings.automation.
  /** Foreman: buy a turret whenever it costs at most `maxDustShare` of held Dust. */
  | { kind: 'foreman'; maxDustShare: number }
  /** Quartermaster: buy the best unlocked Dust pack when it costs at most `maxDustShare` of held Dust. */
  | { kind: 'quartermaster'; maxDustShare: number }
  /** Auto-Challenge: retry a boss as soon as a win is projected. */
  | { kind: 'autoChallenge' }
  /**
   * Deep Start: a run starts at `depthShareByLevel[level - 1]` of the depth record.
   * Skipped lodes pay their Shards, skipped bosses pay their packs.
   */
  | { kind: 'deepStart'; depthShareByLevel: readonly number[] };

export interface PrismPerkDef {
  id: PrismPerkId;
  name: string;
  description: string;
  maxLevel: number;
  costPerLevel: number;
  effect: PrismPerkEffect;
}

export type SetCondition =
  | { kind: 'familyRarity'; family: Family; rarity: Rarity }
  | { kind: 'family'; family: Family }
  /** One Mythic of each surface family. */
  | { kind: 'rainbow' }
  /** Every surface family gem. */
  | { kind: 'museum' }
  /** Elemental Realms: one Mythic of each elemental family (schema 8: the same as all six Spectrums). */
  | { kind: 'concord' }
  /** Elemental Realms: every elemental gem (schema 8: 720). */
  | { kind: 'atlas' }
  /** Schema 8: one Mythic of each of a realm's six families. */
  | { kind: 'realmSpectrum'; realm: RealmId }
  /** Schema 8: every gem of a realm's six families (120). Completing it earns the realm's Sigil. */
  | { kind: 'realmTreasury'; realm: RealmId };

export interface SetBonusDef {
  id: SetBonusId;
  name: string;
  description: string;
  condition: SetCondition;
  /** Effect ids are interpreted by the engine (WP2). */
  effect: string;
}

export interface RelicEffectDef {
  id: RelicEffectId;
  name: string;
  description: string;
}

/**
 * Trophy tracks (Phase 1). Each track has 5 tiers; a trophy unlocks when the
 * track's lifetime counter reaches `goal`. Achievements without a track are
 * one-off (the 16 launch achievements until X3 folds them into tracks).
 */
export const TROPHY_TRACKS = [
  'packsOpened',
  'uniqueGems',
  'depthRecord',
  'bossesBeaten',
  'refines',
  'taps',
  'glintsCaught',
  'fiveStarGems',
  'sets',
  'relics',
  'sealedPacks',
  'dustEarned',
  // Elemental Realms (E0). Counters: realm.visited / sigils (realms), elemental gems owned.
  'realms',
  'elementalGems',
] as const;
export type TrophyTrack = (typeof TROPHY_TRACKS)[number];

export interface AchievementDef {
  id: AchievementId;
  name: string;
  description: string;
  reward?: { currency: Currency; amount: number };
  /** Trophy track this belongs to. Absent on one-off achievements. */
  track?: TrophyTrack;
  /** 1..5 within the track. */
  tier?: number;
  /** Counter value that unlocks it. */
  goal?: number;
}

// ---------------------------------------------------------------------------
// Phase 1: Lodes, Seals, Commissions
// ---------------------------------------------------------------------------

/** Lode traits. Rolled per lode; the next three are previewed. */
export const LODE_TRAITS = [
  'plain',
  'rich',
  'shardbearing',
  'brittle',
  'armored',
  'geode',
] as const;
export type LodeTraitId = (typeof LODE_TRAITS)[number];

export interface LodeTraitDef {
  id: LodeTraitId;
  name: string;
  description: string;
  /** Relative roll weight among traits available at the depth. */
  weight: number;
  /** Rolled only at this depth or deeper (Armored: 20). 1 = from the start. */
  minDepth: number;
  /** Multiplier on the lode's HP (Brittle 0.5). */
  hpMult: number;
  /** Core Dust on break as a fraction of max HP (Plain 0.1, Rich 0.5). */
  coreFraction: number;
  /** Multiplier on break Shards (Shardbearing 5, Armored 3). */
  shardMult: number;
  /** Damage multiplier for non-crit bolts (Armored 0.5). */
  nonCritDamageMult: number;
  /** Drops a pack one tier under the best unlocked (Geode). */
  dropsPack: boolean;
}

/** Pack Seals. A sealed pack shows its seal in the queue and changes what is inside. */
export const SEALS = ['heavy', 'gilded', 'family', 'twin', 'prismatic'] as const;
export type SealId = (typeof SEALS)[number];

export interface SealDef {
  id: SealId;
  name: string;
  description: string;
  /** Share of sealed packs that get this seal; weights sum to 1. */
  weight: number;
}

/** What a Commission counts. Every kind points at an existing system. */
export const COMMISSION_KINDS = [
  'openPacks',
  'breakLodes',
  'beatBosses',
  'catchGlints',
  'findRarity',
  'buyTurrets',
  'craftGems',
  'openSealed',
  'buyUpgrades',
  // Elemental Realms (E0). Drawn only while attuned (CommissionDef.realm).
  'breakRealmLodes',
  'openElemental',
  'catchSeeds',
] as const;
export type CommissionKind = (typeof COMMISSION_KINDS)[number];
export type CommissionId = string;

export interface CommissionDef {
  id: CommissionId;
  name: string;
  description: string;
  kind: CommissionKind;
  /** Count needed. */
  goal: number;
  /** For findRarity: this rarity or better counts. */
  rarity?: Rarity;
  /** Elemental Realms: a realm job, drawn only while attuned; with `realms`, only in those realms. */
  realm?: boolean;
  realms?: readonly RealmId[];
}

// ---------------------------------------------------------------------------
// Phase 2: Emplacements, Fusion Press, automation, Colossus
// ---------------------------------------------------------------------------

/**
 * Special turret types for the hardpoint ring around the gem. Schema 7
 * (hardpoint redesign) replaced lancer/mortar/prospector/resonator/prism-lance
 * with railgun/orbital/smelter/beacon/tesla (LEGACY_EMPLACEMENT_IDS).
 */
export const EMPLACEMENT_TYPES = [
  'gatling',
  'railgun',
  'orbital',
  'smelter',
  'beacon',
  'tesla',
] as const;
export type EmplacementTypeId = (typeof EMPLACEMENT_TYPES)[number];

/** Schema 6 type ids and the schema 7 type each one became (saves, Marks, unlocks). */
export const LEGACY_EMPLACEMENT_IDS: Readonly<Record<string, EmplacementTypeId>> = {
  lancer: 'railgun',
  gatling: 'gatling',
  mortar: 'orbital',
  prospector: 'smelter',
  resonator: 'beacon',
  'prism-lance': 'tesla',
};

/** Hardpoints in the ring. Slot i neighbours slots i - 1 and i + 1 (mod ring size). */
export const HARDPOINT_COUNT = 6;
/** Run depth at which hardpoint i opens (schema 7): every 50 depths. Closes again on Refine. */
export const HARDPOINT_OPEN_DEPTH: readonly number[] = [50, 100, 150, 200, 250, 300];
/**
 * Strength of the 1st, 2nd and 3rd-or-later copy of one type in the ring
 * (copies are ranked by slot order). A Beacon boost multiplies this.
 */
export const EMPLACEMENT_COPY_STRENGTH: readonly number[] = [1, 0.7, 0.5];

/** How a type becomes placeable. Unlocks are permanent (survive Refine). */
export type EmplacementUnlock =
  | { kind: 'start' }
  | { kind: 'depthRecord'; depth: number }
  | { kind: 'trophies'; count: number }
  | { kind: 'refines'; count: number }
  /** Depth record reached, then bought once with Prisms (unlockEmplacement). */
  | { kind: 'depthAndPrisms'; depth: number; prisms: number };

/**
 * What one full-strength copy does all the time (its passive). Copies scale
 * every bonus part by their summed strength.
 */
export type EmplacementEffect =
  /** Lode damage x mult, spinning up to x spinMax over spinS on a lode. Spin survives breaks. */
  | { kind: 'gatling'; mult: number; spinMax: number; spinS: number }
  /** Every periodS a slug removes hpShare of the lode's max HP (bossHpShare on a boss). */
  | { kind: 'railgun'; hpShare: number; bossHpShare: number; periodS: number }
  /** Boss damage x bossMult; overkill carries into the next lode. */
  | { kind: 'orbital'; bossMult: number }
  /** Lode core Dust x dustMult and lode Shards x shardMult. */
  | { kind: 'smelter'; dustMult: number; shardMult: number }
  /** No damage. Both neighbours' strength x (1 + neighbourBonus); their ults charge x (1 + chargeBonus). */
  | { kind: 'beacon'; neighbourBonus: number; chargeBonus: number }
  /** Lode damage x (1 + perTurret x turrets owned this run). */
  | { kind: 'tesla'; perTurret: number };

/** A hardpoint's ult: what one fire does, at full strength (copy strength does not scale it). */
export type UltEffect =
  /** Lode damage x damageMult for durationS. */
  | { kind: 'bulletStorm'; durationS: number; damageMult: number }
  /** Breaks the lode and the next depths - 1 (drops paid); on a boss, bossHpShare of its max HP. */
  | { kind: 'piercer'; depths: number; bossHpShare: number }
  /** Wins a boss fight outright; a normal lode breaks with drops x dropMult; Colossus loses colossusHpShare. */
  | { kind: 'starfall'; dropMult: number; colossusHpShare: number }
  /** For durationS, every lode broken pays rewardMult Dust and Shards and rolls packChance for a pack. */
  | { kind: 'goldRush'; durationS: number; rewardMult: number; packChance: number }
  /** Fills fill (0..1) of every other manned hardpoint's ult charge. */
  | { kind: 'overdrive'; fill: number }
  /** For durationS the boss timer stops and lode damage is x damageMult. */
  | { kind: 'stormCage'; durationS: number; damageMult: number };

export interface UltDef {
  name: string;
  description: string;
  /** Seconds of open, manned run time (offline counts) to charge one ult. */
  chargeS: number;
  effect: UltEffect;
}

export interface EmplacementDef {
  id: EmplacementTypeId;
  name: string;
  description: string;
  unlock: EmplacementUnlock;
  effect: EmplacementEffect;
  /** Hardpoint redesign (schema 7): the ult this type channels. */
  ult: UltDef;
  /** Turret expansion (T0): Armory Marks II to V for this type. */
  marks: EmplacementMarksDef;
}

// ---------------------------------------------------------------------------
// Turret expansion (schema 4, T0): Gem Sockets, Armory Marks, Volley
// ---------------------------------------------------------------------------

/** Sockets on the basic battery. */
export const FOCUS_SOCKET_COUNT = 3;

/**
 * What opens socket i. Unlocks are permanent: a save that already meets one
 * opens that socket on load (migration 3 to 4 and the sockets system).
 */
export type FocusSocketUnlock =
  { kind: 'depthRecord'; depth: number } | { kind: 'refines'; count: number };

export const FOCUS_SOCKET_UNLOCKS: readonly FocusSocketUnlock[] = [
  { kind: 'depthRecord', depth: 30 },
  { kind: 'refines', count: 2 },
  { kind: 'depthRecord', depth: 130 },
];

/** Socket points by rarity, before the star bonus. */
export const FOCUS_RARITY_POINTS: Readonly<Record<Rarity, number>> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 5,
  legendary: 8,
  mythic: 12,
};
/** Each star adds this fraction of the rarity points. */
export const FOCUS_STAR_BONUS = 0.1;
/** A Radiant gem's points are multiplied by this. */
export const FOCUS_RADIANT_MULT = 2;

/**
 * What one socket point of a family's element does. Damage only: no element
 * touches Dust income.
 */
export type FocusEffect =
  /** Tap and weak-point damage +perPoint (fraction) per point. Mods.damage.tapMult. */
  | { kind: 'tapDamage'; perPoint: number }
  /** Lode damage while away +perPoint per point. Mods.damage.offlineMult. */
  | { kind: 'offlineDamage'; perPoint: number }
  /** Geode lode roll weight +perPoint per point. Mods.damage.traitWeightBonus.geode. */
  | { kind: 'geodeWeight'; perPoint: number }
  /** Crit damage against lodes +perPoint per point. Mods.damage.critBonus. */
  | { kind: 'critDamage'; perPoint: number }
  /** Boss timer +perPoint seconds per point. Mods.damage.bossTimeS. */
  | { kind: 'bossTime'; perPoint: number }
  /** Lode damage during a Volley +perPoint per point. Mods.damage.volleyMult. */
  | { kind: 'volleyDamage'; perPoint: number }
  // Elemental Realms (E0). Each boosts one realm rule; E3 applies them (Mods.realm.ruleBoost).
  /** Kindle (Blaze): Burn damage +perPoint per point. */
  | { kind: 'burnDamage'; perPoint: number }
  /** Surge (Torrent): carried (Flow) damage +perPoint per point. */
  | { kind: 'carryDamage'; perPoint: number }
  /** Chill (Rime): boss HP -perPoint per point. */
  | { kind: 'bossHp'; perPoint: number }
  /** Thorn (Bloom): Seed chance +perPoint per point. */
  | { kind: 'seedChance'; perPoint: number }
  /** Grit (Mirage): Erosion rate +perPoint per point. */
  | { kind: 'erosionRate'; perPoint: number }
  /** Anneal (Alloy): chevron damage +perPoint per point. */
  | { kind: 'chevronDamage'; perPoint: number };

/** One family's socket element. One row per family. */
export interface FocusElementDef {
  /** Surface rows: the family. Elemental rows: one family of the realm (read with focusElementFor). */
  family: Family;
  /**
   * Schema 8: set on the six elemental rows. One element per realm, shared by its
   * six families (Kindle for every Fire family). Look rows up with focusElementFor.
   */
  realm?: RealmId;
  /** Element name shown in the socket picker, e.g. "Scorch". */
  name: string;
  description: string;
  effect: FocusEffect;
}

/**
 * A family's socket element: its own row on the surface, its realm's row for an
 * elemental family (schema 8). Undefined when content has none.
 */
export function focusElementFor(
  content: Pick<Content, 'focusElements'>,
  family: Family | null,
): FocusElementDef | undefined {
  if (family === null) return undefined;
  const realm = realmOfFamily(family);
  return realm
    ? content.focusElements.find((e) => e.realm === realm)
    : content.focusElements.find((e) => e.family === family && e.realm === undefined);
}

/** Highest Armory Mark. Every type starts at Mark I. */
export const MARK_MAX = 5;
/** Shard cost to reach Mark i (index = Mark). Indexes 0 and 1 are unused (Mark I is free). */
export const MARK_COSTS: readonly number[] = [0, 0, 1_000, 10_000, 100_000, 1_000_000];

/** Marks for one hardpoint type. */
export interface EmplacementMarksDef {
  /** Each Mark past I adds this fraction of the type's Mark I numbers (0.25: Mark V = x2). */
  perMark: number;
  /** Behaviour Mark III adds, for the Armory sheet. */
  iii: string;
  /** Behaviour Mark V adds, for the Armory sheet. */
  v: string;
}

// ---------------------------------------------------------------------------
// Elemental Realms (schema 5, E0): Attune, realms, Essence, Sigils
// ---------------------------------------------------------------------------

/** Realms, in the balance player's order (ELEMENTAL_FAMILIES is realm-major in this order). */
export const REALMS = ['fire', 'water', 'ice', 'nature', 'sand', 'metal'] as const;
export type RealmId = (typeof REALMS)[number];

/**
 * Schema 8 (R0): a realm's six families, one per surface column (index i pairs
 * with SURFACE_FAMILIES[i]). Every realm system (drop pool, Mine cycle, score,
 * Spectrum, Treasury) reads this.
 */
export const REALM_FAMILIES: Readonly<Record<RealmId, readonly ElementalFamily[]>> = {
  fire: ['blaze', 'steam', 'charwood', 'firebolt', 'smokeglass', 'sunfire'],
  water: ['geyser', 'torrent', 'lagoon', 'waterspout', 'fathom', 'wavelight'],
  ice: ['thaw', 'snowdrift', 'permafrost', 'hail', 'polarnight', 'rime'],
  nature: ['briar', 'marsh', 'bloom', 'windseed', 'spore', 'lightbloom'],
  sand: ['scree', 'delta', 'thistle', 'gust', 'mirage', 'sunsand'],
  metal: ['slag', 'mercury', 'patina', 'alloy', 'iron', 'gilt'],
};

/**
 * Fill a per-family table for all 36 realm families from one row per realm:
 * every realm family takes its realm's row (realm-wide look, audio and fixture tables).
 */
export function withRealmFamilies<T>(
  byRealm: Readonly<Record<RealmId, T>>,
): Record<ElementalFamily, T> {
  return Object.fromEntries(
    REALMS.flatMap((r) => REALM_FAMILIES[r].map((f) => [f, byRealm[r]])),
  ) as Record<ElementalFamily, T>;
}

const REALM_OF = new Map<string, RealmId>(
  REALMS.flatMap((r) => REALM_FAMILIES[r].map((f) => [f, r] as const)),
);

/** The realm an elemental family belongs to; null for surface families and relics. */
export const realmOfFamily = (f: Family | null | undefined): RealmId | null =>
  (f && REALM_OF.get(f)) ?? null;

/** Schema 8: the surface family in an elemental family's column (its paired mastery). */
export const pairedSurfaceFamily = (f: ElementalFamily): SurfaceFamily => {
  const r = REALM_OF.get(f)!;
  return SURFACE_FAMILIES[REALM_FAMILIES[r].indexOf(f)]!;
};

/** Realm rules, one per realm (same order as REALMS). E3 implements them. */
export const REALM_RULES = ['burn', 'flow', 'freeze', 'growth', 'erosion', 'temper'] as const;
export type RealmRuleId = (typeof REALM_RULES)[number];

/**
 * One realm. E1 fills content/realms.ts. Names follow docs/glossary.md:
 * realm Fire, family Blaze, rule Burn, socket element Kindle.
 */
export interface RealmDef {
  id: RealmId;
  /** "Fire". */
  name: string;
  /** Schema 8: the realm's six families, REALM_FAMILIES[id] (column order). */
  families: readonly ElementalFamily[];
  rule: RealmRuleId;
  /** "Burn". */
  ruleName: string;
  /** One line for the gate card and Power panel. */
  ruleDescription: string;
  /** One line of flavour for the gate. */
  flavor: string;
}

export type EssencePerkId = string;

/** What an Essence perk does. One-time purchases; never reset. E2 applies them. */
export type EssencePerkEffect =
  /** Automation Prism perks (Foreman, Quartermaster, Auto-Challenge, Deep Start) survive Attune. */
  | { kind: 'standingOrders' }
  /** Seal chance x mult. */
  | { kind: 'sealChanceMult'; mult: number }
  /** Refine automatically at a chosen Prism gain (Settings.automation.autoRefineAt). */
  | { kind: 'autoRefine' }
  /** One more hardpoint in the ring (HARDPOINT_COUNT + slots). */
  | { kind: 'extraHardpoint'; slots: number }
  /** Star cap +stars for every gem (Radiant moves up with it). */
  | { kind: 'starCap'; stars: number }
  /** The first Attune into each realm grants that family's commons. */
  | { kind: 'headOfTheLine' };

export interface EssencePerkDef {
  id: EssencePerkId;
  name: string;
  description: string;
  /** Essence. */
  cost: number;
  effect: EssencePerkEffect;
}

/** Attune unlocks the first time every surface set is complete (sets with a surface condition). */
export const ATTUNE_UNLOCK_SETS = 20;
/** Goals shows the Realms segment from this many complete surface sets. */
export const REALMS_SEGMENT_FROM_SETS = 15;
/** A rule's strength in other realms once its Sigil is earned (schema 8: the realm's Treasury set). */
export const SIGIL_STRENGTH = 0.25;
/**
 * Elemental gems score and pay income at this multiple of the surface rarity weights.
 * Schema 8: 1 (was 5), so a complete realm scores like the surface (~3,924). Migration
 * 7 -> 8 divides realm.cycleScoreBase by the old 5.
 */
export const ELEMENTAL_WEIGHT_MULT = 1;
/** Damage in a realm layer: x(1 + masteryDamage x realm mastery + PAIRED_MASTERY_DAMAGE x paired mastery). */
export const PAIRED_MASTERY_DAMAGE = 1;
/** Essence on Attune = floor(sqrt(Prisms earned this cycle / ESSENCE_PRISM_DIVISOR)). */
export const ESSENCE_PRISM_DIVISOR = 12;
/** Essence for the first completion of each realm family (its Sigil). */
export const ESSENCE_PER_FIRST_SIGIL = 1;
/** Elemental pack: cards from the realm's families; first card of other packs is a realm card while attuned. */
export const REALM_CARD_SLOTS = 1;
/** Schema 8: sets per realm. 6 families x (Commons, Rares, Complete) + Spectrum + Treasury. */
export const SETS_PER_REALM = 20;
/** Schema 8: gems per realm (six families of 20). */
export const GEMS_PER_REALM = 120;

/** Everything the engine needs. One object, validated once at startup. */
export interface Content {
  gems: readonly GemDef[];
  packs: readonly PackTierDef[];
  upgrades: readonly UpgradeNodeDef[];
  prismPerks: readonly PrismPerkDef[];
  sets: readonly SetBonusDef[];
  relicEffects: readonly RelicEffectDef[];
  achievements: readonly AchievementDef[];
  /** Phase 1. Empty is valid (the engine then rolls every lode Plain). */
  lodeTraits: readonly LodeTraitDef[];
  /** Phase 1. Empty is valid (no pack is ever sealed). */
  seals: readonly SealDef[];
  /** Phase 1. Empty is valid (no Commissions are drawn). */
  commissions: readonly CommissionDef[];
  /** Phase 2. Empty is valid (hardpoints open but nothing can be placed). */
  emplacements: readonly EmplacementDef[];
  /** Turret expansion. Empty is valid (sockets hold gems but do nothing). */
  focusElements: readonly FocusElementDef[];
  /** Elemental Realms. Empty is valid (Attune never unlocks). */
  realms: readonly RealmDef[];
  /** Elemental Realms. Empty is valid. */
  essencePerks: readonly EssencePerkDef[];
}
