/**
 * Pure economy maths: modifiers from upgrades, perks, sets and relics;
 * income, collection score, prices, luck, offline parameters.
 * Nothing here mutates state.
 */
import type {
  Content,
  EssencePerkId,
  Family,
  LodeTraitId,
  GemDef,
  PackTier,
  PackTierDef,
  Rarity,
  RealmId,
  RealmRuleId,
  SetBonusDef,
} from '@facet/content';
import {
  CRAFT_COST_MULTIPLIER,
  ELEMENTAL_FAMILIES,
  ELEMENTAL_WEIGHT_MULT,
  FAMILIES,
  GEM_INCOME_BONUS,
  LODE_TUNING,
  LUCK_POINT_CAP,
  MAX_STARS,
  PRISM_FIRST_SCORE,
  PRISM_SCORE_PER_E,
  RARITIES,
  realmOfFamily,
  REALM_FAMILIES,
  REALM_PACK_TIER,
  REFINE_SCORE_THRESHOLD,
  SCORE_WEIGHT,
  REALM_RULES,
  SHATTER_SHARDS,
  SIGIL_STRENGTH,
  STAR_BONUS_FRACTION,
  SURFACE_FAMILIES,
  isElementalFamily,
  isSurfaceFamily,
} from '@facet/content';
import {
  BASE_MINE_DUST_PER_S,
  BASE_SHOTS_PER_S,
  BASE_CRIT_MULT,
  MAX_CRIT_CHANCE,
  BASE_TAP_DUST,
  DEFAULT_VEIN,
  VOLLEY_BANK,
  ECONOMY,
  FREE_PACK_CHANCE,
  LUCK_CAP_WITH_LOUPE,
  KEY_DROP_CHANCE,
  MUSEUM_MYTHIC_PITY,
  OFFLINE_BASE_CAP_S,
  OFFLINE_BASE_RATE,
  PACK_PRICE_GROWTH,
  PACK_SUPPLY,
  RARITY_RANK,
  REALM_TUNING,
  RELIC_EFFECTS,
  SET_EFFECTS,
} from './tuning';
import { applyBoosterMods } from './boosters';
import type { GameState } from './types';

/** Every multiplier the engine needs, resolved once per state change. */
export interface Mods {
  incomeMult: number;
  /** Turret fire rate multiplier (Turrets tree). Dust scales with it. */
  fireRateMult: number;
  /** Bolts per turret shot. */
  boltsPerShot: number;
  /** Chance a bolt crits, 0..critCap. */
  critChance: number;
  /** Crit chance cap: MAX_CRIT_CHANCE plus Deadeye. */
  critCap: number;
  /** Dust multiplier of a crit bolt. */
  critMult: number;
  extraMines: number;
  tapSeconds: number;
  /** Floor on a tap, in seconds of income (Lantern relic). */
  minTapSeconds: number;
  tapMult: number;
  /**
   * Volley (Overcharge as a charge, turret expansion). Null until the Overcharge
   * node is owned. A charge fills in intervalS; firing gives mult x fire rate for
   * durationS; up to bank charges can be held (manual mode, systems/volley.ts).
   */
  volley: { intervalS: number; mult: number; durationS: number; bank: number } | null;
  /** Fraction kept of a Dust pack price (0.85 = 15% off). */
  priceMult: number;
  /** Multiplier on every pity count (Mythic Sense), 0..1. */
  pityMult: number;
  /** Multiplier on Radiant duplicate costs (Radiant Lathe), 0..1. */
  radiantCostMult: number;
  /** Chance a Dust pack purchase is refunded (Fool's Coin relic). */
  freePackChance: number;
  extraSlots: number;
  luckPoints: number;
  luckCap: number;
  /** Extra mythic points by tier (Clear Cut). */
  mythicPoints: Partial<Record<PackTier, number>>;
  shardMult: number;
  commonDupesToDust: boolean;
  twinPack: boolean;
  craftingUnlocked: boolean;
  craftMult: number;
  starPolishMult: number;
  autoOpenerIntervalS: number | null;
  offlineAutoOpenerIntervalS: number | null;
  offlineCapS: number;
  offlineRate: number;
  prismGainMult: number;
  keyDropMult: number;
  refineKeys: number;
  /** Relic effect ids owned. */
  relics: ReadonlySet<string>;
  /** Set bonus ids currently complete. */
  sets: ReadonlySet<string>;
  /** Families whose Commons set is complete (Shards x2). */
  shardX2Families: ReadonlySet<Family>;
  /** Families whose Rares set is complete (bonus slot once per run). */
  bonusSlotFamilies: readonly Family[];
  startTiers: readonly PackTier[];
  headStart: { dust: number; roughPacks: number };
  /** Chance (0..1) a bought pack is sealed: Sealwright levels plus what the seals system adds. */
  sealChance: number;
  /** Phase 2: lode damage modifiers (Emplacements). Damage only; Dust income is unchanged. */
  damage: DamageMods;
  /** Boosters owned (fragments rework: formed from fragments, one effect each). */
  boosters: number;
  /** Turret output multiplier from Overdrive boosters (Dust and lode damage). */
  turretBoost: number;
  /** Dust multiplier from Windfall boosters (Dust only: damage.mult divides it back out). */
  dustBoost: number;
  /** Collector's Eye, 0..1: realm new-gem draw x (1 + this); surface packs get BOOSTER_CAPS.surfaceNewGem x this. */
  newGemBoost: number;
  /** Turrets every run starts with on top of the first (Running Start). */
  startTurrets: number;
  /** Luck points from Lucky Star boosters, over the cap, on every pack but Elemental (realm Commons stay in reach). */
  boosterLuck: number;
  /**
   * R9: Elemental pack price multiplier that cancels the boosters of finished
   * realms (realmBoostAbsorb), so later realms do not buy their cards faster.
   */
  elementalPriceMult: number;
  /** Phase 2: Fusion Press, null until owned. The Crucible relic raises topRarity. */
  fusion: { minBatch: number; topRarity: Rarity } | null;
  /** Elemental Realms: realm, rule strengths, socket boosts, Essence perks. */
  realm: RealmMods;
  /** Star cap of every gem: MAX_STARS plus the Sixth Star Essence perk. Radiant needs it. */
  starCap: number;
}

/**
 * Elemental Realms modifiers. computeBaseMods fills current, rules and
 * essencePerks from state; the realm-rules system (E3) adds ruleBoost from
 * sockets and turns rule strengths into DamageMods fields in its mods hook.
 */
export interface RealmMods {
  current: RealmId | null;
  /** Strength 0..1 of each rule now: 1 in its realm, SIGIL_STRENGTH with its Sigil elsewhere, else 0. */
  rules: Record<RealmRuleId, number>;
  /** Socket element boosts per rule (Kindle, Surge, Chill, Thorn, Grit, Anneal), as a fraction. 0 = none. */
  ruleBoost: Record<RealmRuleId, number>;
  essencePerks: ReadonlySet<EssencePerkId>;
}

const zeroRules = (): Record<RealmRuleId, number> =>
  Object.fromEntries(REALM_RULES.map((r) => [r, 0])) as Record<RealmRuleId, number>;

/** Rule strengths from the attuned realm and the Sigils (content.realms maps realm to rule). */
export function ruleStrengths(state: GameState, content: Content): Record<RealmRuleId, number> {
  const out = zeroRules();
  const realm = state.realm;
  // Atlas (every elemental gem): every Sigil runs at REALM_TUNING.atlasSigilStrength.
  const atlas =
    realm.sigils.length > 0 &&
    content.sets.some(
      (set) => set.effect === REALM_TUNING.atlasEffect && isSetComplete(state, set, content),
    );
  const sigil = atlas ? REALM_TUNING.atlasSigilStrength : SIGIL_STRENGTH;
  for (const def of content.realms) {
    if (def.id === realm.current) out[def.rule] = 1;
    else if (realm.sigils.includes(def.id)) out[def.rule] = Math.max(out[def.rule], sigil);
  }
  return out;
}

export const neutralRealmMods = (): RealmMods => ({
  current: null,
  rules: zeroRules(),
  ruleBoost: zeroRules(),
  essencePerks: new Set(),
});

/**
 * Lode damage modifiers (Phase 2). The emplacements system fills them in its
 * mods hook; the lode system applies them. Neutral values change nothing.
 */
export interface DamageMods {
  /** Every lode, boss and the Colossus. */
  mult: number;
  /** Extra multiplier during a boss fight. */
  bossMult: number;
  /** Extra multiplier while the lode is at or under lowHpBelow of its HP. */
  lowHpMult: number;
  /** 0..1; 0 = off. */
  lowHpBelow: number;
  /** Damage past a lode's HP carries into the next lode. */
  overkillCarry: boolean;
  /** Multiplier on lode break Shards. */
  shardMult: number;
  /** Multiplier on lode core Dust (Smelter, Gold Rush; hardpoint redesign). */
  coreDustMult: number;
  /** Added to trait roll weights (0.05 = 5 points). */
  traitWeightBonus: Partial<Record<LodeTraitId, number>>;
  // Turret expansion (T0). Filled by the sockets (T1) and armory (T2) mods hooks.
  /** Tap and weak-point damage multiplier (Ember socket). */
  tapMult: number;
  /** Damage multiplier on the offline lode and Colossus pool (Tide socket). */
  offlineMult: number;
  /** Extra crit-bolt damage against lodes, as a fraction of a crit (Storm socket). 0 = off. */
  critBonus: number;
  /** Seconds added to every boss fight timer (Umbra socket). */
  bossTimeS: number;
  /** Extra multiplier while a Volley is firing (Lumen socket). */
  volleyMult: number;
  /** 0..1 share of turret damage that ignores a trait's non-crit penalty (Lancer Mark III). */
  armorPierce: number;
  /** 0..1 of the next normal lode's HP removed when a lode breaks (Mortar Mark V). */
  nextLodeChip: number;
  /** Geode packs are the best unlocked Dust tier, not one under (Prospector Mark III). */
  geodeBestTier: boolean;
  /** Geode packs arrive with a random seal (Prospector Mark V). */
  geodeSealed: boolean;
  /** bossMult also applies to the Colossus (Lancer Mark V). */
  colossusBossMult: boolean;
  /** Colossus damage multiplier (Titan Breaker boosters). */
  colossusMult: number;
  /**
   * Family mastery, 0..1, from the collection (familyMastery). Damage against a
   * lode in that family's layer, and against that family's Colossus, is
   * x(1 + LODE_TUNING.masteryDamage x mastery). Filled by computeBaseMods.
   */
  mastery: Record<Family, number>;
  /**
   * Lode damage multiplier per family from the Lustre of its gems (radiant system).
   * Applied with mastery (lode.masteryMult). A family absent here is x1.
   */
  lustre: Partial<Record<Family, number>>;
  // Elemental Realms (E0). Filled by the realm-rules system (E3); neutral values change nothing.
  /** Multiplier on boss HP (Freeze 1.5, Temper 1.25, Chill below 1). */
  bossHpMult: number;
  /** Seconds a weak-point tap pauses the boss timer (Freeze). 0 = off. */
  weakTapPauseS: number;
  /** Seconds into a fight after which an Armored boss fights as Plain (Erosion). 0 = off. */
  armorShedS: number;
  /** Share of a lode's max HP it loses per second on its own (Erosion 0.01). 0 = off. */
  erosionPerS: number;
  /** Multiplier on lodes counted toward veterancy chevrons (Temper 2). */
  chevronRateMult: number;
  /** Multiplier on chevron damage (Temper 2, Anneal adds). */
  chevronDamageMult: number;
}

const ZERO_MASTERY: Readonly<Record<Family, number>> = Object.fromEntries(
  FAMILIES.map((f) => [f, 0]),
) as Record<Family, number>;
const noMastery = (): Record<Family, number> => ({ ...ZERO_MASTERY });

export const neutralDamageMods = (): DamageMods => ({
  mult: 1,
  bossMult: 1,
  lowHpMult: 1,
  lowHpBelow: 0,
  overkillCarry: false,
  shardMult: 1,
  coreDustMult: 1,
  traitWeightBonus: {},
  tapMult: 1,
  offlineMult: 1,
  critBonus: 0,
  bossTimeS: 0,
  volleyMult: 1,
  armorPierce: 0,
  nextLodeChip: 0,
  geodeBestTier: false,
  geodeSealed: false,
  colossusBossMult: false,
  colossusMult: 1,
  mastery: noMastery(),
  lustre: {},
  bossHpMult: 1,
  weakTapPauseS: 0,
  armorShedS: 0,
  erosionPerS: 0,
  chevronRateMult: 1,
  chevronDamageMult: 1,
});

/**
 * Mastery points one gem can hold: owned, MAX_STARS stars, Radiant. A Sixth Star
 * counts too (family mastery is capped at 1, so it only gets there sooner).
 */
export const MASTERY_POINTS_PER_GEM = MAX_STARS + 2;

const familySizes = new WeakMap<Content, Record<Family, number>>();

/**
 * Mastery of each family, 0..1: every owned gem of the family holds 1 point,
 * plus 1 per star, plus 1 when Radiant, out of MASTERY_POINTS_PER_GEM per gem
 * in the family. This is how the collection powers the Mine beyond Dust.
 */
export function familyMasteryOf(
  collection: Readonly<Record<string, { stars: number; radiant?: boolean }>>,
  content: Content,
): Record<Family, number> {
  let sizes = familySizes.get(content);
  if (!sizes) {
    sizes = noMastery();
    for (const g of content.gems) if (g.family !== null) sizes[g.family] += 1;
    familySizes.set(content, sizes);
  }
  const gems = gemById(content);
  const points = noMastery();
  for (const [id, entry] of Object.entries(collection)) {
    const family = gems.get(id)?.family;
    if (family) points[family] += 1 + entry.stars + (entry.radiant ? 1 : 0);
  }
  for (const f of FAMILIES)
    points[f] = sizes[f] > 0 ? Math.min(1, points[f] / (sizes[f] * MASTERY_POINTS_PER_GEM)) : 0;
  return points;
}

export const familyMastery = (state: GameState, content: Content): Record<Family, number> =>
  familyMasteryOf(state.collection, content);

export const upgradeLevel = (state: GameState, id: string): number => state.run.upgrades[id] ?? 0;
export const perkLevel = (state: GameState, id: string): number => state.prismPerks[id] ?? 0;

const gemMaps = new WeakMap<Content, ReadonlyMap<string, GemDef>>();
/** id -> GemDef, cached per content object. */
export function gemById(content: Content): ReadonlyMap<string, GemDef> {
  let m = gemMaps.get(content);
  if (!m) {
    m = new Map(content.gems.map((g) => [g.id, g]));
    gemMaps.set(content, m);
  }
  return m;
}

const setMembers = new WeakMap<SetBonusDef, readonly (readonly GemDef[])[]>();
/**
 * A set is complete when every group has at least one owned gem and, for
 * 'all' groups, every gem is owned. Groups are cached per set definition.
 */
function groupsFor(set: SetBonusDef, content: Content): readonly (readonly GemDef[])[] {
  let g = setMembers.get(set);
  if (g) return g;
  const c = set.condition;
  switch (c.kind) {
    case 'familyRarity':
      g = content.gems
        .filter((x) => x.family === c.family && x.rarity === c.rarity)
        .map((x) => [x]);
      break;
    case 'family':
      g = content.gems.filter((x) => x.family === c.family).map((x) => [x]);
      break;
    case 'rainbow':
      g = SURFACE_FAMILIES.map((f) =>
        content.gems.filter((x) => x.family === f && x.rarity === 'mythic'),
      );
      break;
    case 'museum':
      g = content.gems.filter((x) => isSurfaceFamily(x.family)).map((x) => [x]);
      break;
    case 'concord':
      g = ELEMENTAL_FAMILIES.map((f) =>
        content.gems.filter((x) => x.family === f && x.rarity === 'mythic'),
      );
      break;
    case 'atlas':
      g = content.gems.filter((x) => isElementalFamily(x.family)).map((x) => [x]);
      break;
    case 'realmSpectrum': {
      const fams = REALM_FAMILIES[c.realm];
      g = fams.map((f) => content.gems.filter((x) => x.family === f && x.rarity === 'mythic'));
      break;
    }
    case 'realmTreasury': {
      const fams: readonly (Family | null)[] = REALM_FAMILIES[c.realm];
      g = content.gems.filter((x) => fams.includes(x.family)).map((x) => [x]);
      break;
    }
  }
  setMembers.set(set, g);
  return g;
}

export function isSetComplete(state: GameState, set: SetBonusDef, content: Content): boolean {
  const groups = groupsFor(set, content);
  return groups.length > 0 && groups.every((grp) => grp.some((g) => g.id in state.collection));
}

/** Per content: each set's member ids by group, for the per-tick completedSets scan. */
const setIdGroups = new WeakMap<Content, { id: string; groups: string[][] }[]>();

/**
 * Sets complete now. Runs on every Mods build (142 sets since schema 8), so it
 * walks cached id arrays with plain loops; an incomplete set usually fails on
 * its first group.
 */
export function completedSets(state: GameState, content: Content): Set<string> {
  let table = setIdGroups.get(content);
  if (!table) {
    table = content.sets.map((set) => ({
      id: set.id,
      groups: groupsFor(set, content).map((grp) => grp.map((g) => g.id)),
    }));
    setIdGroups.set(content, table);
  }
  const owned = state.collection;
  const out = new Set<string>();
  for (const { id, groups } of table) {
    if (groups.length === 0) continue;
    let complete = true;
    for (const grp of groups) {
      let any = false;
      for (const gid of grp)
        if (gid in owned) {
          any = true;
          break;
        }
      if (!any) {
        complete = false;
        break;
      }
    }
    if (complete) out.add(id);
  }
  return out;
}

/**
 * Modifiers from upgrades, perks, relics and sets only. Use computeMods (mods.ts),
 * which adds the Phase 1 systems' adjustments; this exists so economy.ts does not
 * import the systems registry (systems import economy).
 */
export function computeBaseMods(state: GameState, content: Content): Mods {
  const gems = gemById(content);
  const relics = new Set<string>();
  for (const id of Object.keys(state.collection)) {
    const g = gems.get(id);
    if (g?.relicEffect) relics.add(g.relicEffect);
  }
  const sets = completedSets(state, content);
  const setEffects = new Set<string>();
  const shardX2Families = new Set<Family>();
  const bonusSlotFamilies: Family[] = [];
  for (const set of content.sets) {
    if (!sets.has(set.id)) continue;
    setEffects.add(set.effect);
    if (set.condition.kind === 'familyRarity') {
      if (set.effect === SET_EFFECTS.familyShardsX2) shardX2Families.add(set.condition.family);
      if (set.effect === SET_EFFECTS.familyBonusSlot) bonusSlotFamilies.push(set.condition.family);
    }
  }

  const m: Mods = {
    incomeMult: 1,
    fireRateMult: 1,
    boltsPerShot: 1,
    critChance: 0,
    critCap: MAX_CRIT_CHANCE,
    critMult: BASE_CRIT_MULT,
    extraMines: 0,
    tapSeconds: 0,
    minTapSeconds: relics.has(RELIC_EFFECTS.tapOneSecond) ? 1 : 0,
    tapMult: setEffects.has(SET_EFFECTS.emberTapX5) ? 5 : 1,
    volley: null,
    priceMult: setEffects.has(SET_EFFECTS.umbraDiscount15) ? 0.85 : 1,
    freePackChance: relics.has(RELIC_EFFECTS.freePack5) ? FREE_PACK_CHANCE : 0,
    pityMult: 1,
    radiantCostMult: 1,
    extraSlots: 0,
    luckPoints: setEffects.has(SET_EFFECTS.stormLuck5) ? 5 : 0,
    luckCap: relics.has(RELIC_EFFECTS.luckCapPlus10) ? LUCK_CAP_WITH_LOUPE : LUCK_POINT_CAP,
    mythicPoints: {},
    shardMult:
      (setEffects.has(SET_EFFECTS.verdantShards50) ? 1.5 : 1) *
      (relics.has(RELIC_EFFECTS.shatterX2) ? 2 : 1),
    commonDupesToDust: relics.has(RELIC_EFFECTS.commonDupesToDust),
    twinPack: relics.has(RELIC_EFFECTS.twinPack),
    craftingUnlocked: false,
    craftMult: relics.has(RELIC_EFFECTS.craftHalf) ? 0.5 : 1,
    starPolishMult: 1,
    autoOpenerIntervalS: null,
    offlineAutoOpenerIntervalS: null,
    offlineCapS:
      OFFLINE_BASE_CAP_S +
      (setEffects.has(SET_EFFECTS.tideOfflineCap4h) ? 4 * 3600 : 0) +
      (relics.has(RELIC_EFFECTS.offlineCapPlus8h) ? 8 * 3600 : 0),
    offlineRate: OFFLINE_BASE_RATE,
    prismGainMult: setEffects.has(SET_EFFECTS.lumenPrisms20) ? 1.2 : 1,
    keyDropMult: relics.has(RELIC_EFFECTS.royalKeyX2) ? 2 : 1,
    refineKeys: relics.has(RELIC_EFFECTS.refineExtraKey) ? 2 : 1,
    relics,
    sets,
    shardX2Families,
    bonusSlotFamilies,
    startTiers: [],
    headStart: { dust: 0, roughPacks: 0 },
    sealChance: 0,
    damage: { ...neutralDamageMods(), mastery: familyMastery(state, content) },
    boosters: 0,
    turretBoost: 1,
    dustBoost: 1,
    newGemBoost: 0,
    startTurrets: 0,
    boosterLuck: 0,
    elementalPriceMult: realmBoostAbsorb(state),
    fusion: null,
    realm: {
      ...neutralRealmMods(),
      current: state.realm.current,
      rules: ruleStrengths(state, content),
      essencePerks: new Set(state.realm.perks),
    },
    starCap: starCapOf(state, content),
  };

  const autoMult = relics.has(RELIC_EFFECTS.autoOpenerHalf) ? 0.5 : 1;
  let discount = 0;
  let haggle = 1;
  let autoFaster = 0;
  let autoMinS = 0;
  let volleyExtraS = 0;
  for (const up of content.upgrades) {
    const level = upgradeLevel(state, up.id);
    if (level <= 0) continue;
    const e = up.effect;
    switch (e.kind) {
      case 'incomeMult':
        // Additive per level (+25% per level = x1 + 0.25 L). Seams are the
        // in-run compounding source; a compounding Shard node fed by Royal
        // duplicates ran away (economy pass, 2026-12-09).
        m.incomeMult *= 1 + e.perLevel * level;
        break;
      case 'fireRate':
        // Rapid Fire: additive, x(1 + 0.25 L).
        m.fireRateMult *= 1 + e.perLevel * level;
        break;
      case 'fireRateMult':
        m.fireRateMult *= (1 + e.perLevel) ** level;
        break;
      case 'multiShot':
        m.boltsPerShot += e.perLevel * level;
        break;
      case 'critChance':
        m.critChance += e.perLevel * level;
        break;
      case 'critMult':
        m.critMult += e.perLevel * level;
        break;
      case 'extraMine':
        m.extraMines += e.perLevel * level;
        break;
      case 'tapSeconds':
        m.tapSeconds += e.perLevel * level;
        break;
      case 'richVeins':
        m.volley = {
          intervalS: e.intervalS || DEFAULT_VEIN.intervalS,
          mult: e.mult || DEFAULT_VEIN.mult,
          durationS: e.durationS || DEFAULT_VEIN.durationS,
          bank: VOLLEY_BANK,
        };
        break;
      case 'packDiscount':
        discount += e.perLevel * level;
        break;
      case 'extraSlot':
        m.extraSlots += e.perLevel * level;
        break;
      case 'luckPoints':
        m.luckPoints += e.perLevel * level;
        break;
      case 'revealSpeed':
        break; // UI-only
      case 'autoOpener':
        m.autoOpenerIntervalS = e.intervalS * autoMult;
        break;
      case 'shardMult':
        m.shardMult *= 1 + e.perLevel * level;
        break;
      case 'unlockCrafting':
        m.craftingUnlocked = true;
        break;
      case 'craftDiscount':
        m.craftMult *= Math.max(0, 1 - e.perLevel * level);
        break;
      case 'starPolish':
        m.starPolishMult = e.mult;
        break;
      case 'sealChance':
        m.sealChance += e.perLevel * level;
        break;
      case 'fusion':
        m.fusion = { minBatch: e.minBatch, topRarity: e.topRarity };
        break;
      // Upgrade tree expansion (2026-12-16).
      case 'critCap':
        m.critChance += e.perLevel * level;
        m.critCap += e.perLevel * level;
        break;
      case 'volleyDuration':
        volleyExtraS += e.perLevel * level;
        break;
      case 'turretOutput':
        m.incomeMult *= (1 + e.perLevel) ** level;
        break;
      case 'autoOpenerFaster':
        autoFaster += e.perLevel * level;
        autoMinS = Math.max(autoMinS, e.minS);
        break;
      case 'pityCut':
        m.pityMult *= Math.max(0, 1 - e.perLevel * level);
        break;
      case 'luckCap':
        m.luckPoints += e.perLevel * level;
        m.luckCap += e.perLevel * level;
        break;
      case 'packPrice':
        haggle *= (1 - e.perLevel) ** level;
        break;
      case 'radiantCost':
        m.radiantCostMult *= (1 - e.perLevel) ** level;
        break;
      case 'bossTime':
        m.damage.bossTimeS += e.perLevel * level;
        break;
      case 'bossDamage':
        m.damage.bossMult *= (1 + e.perLevel) ** level;
        break;
      case 'finisher':
        m.damage.lowHpBelow = Math.max(m.damage.lowHpBelow, e.below);
        m.damage.lowHpMult *= 1 + e.perLevel * level;
        break;
      case 'overkill':
        m.damage.overkillCarry = true;
        break;
      case 'coreDust':
        m.damage.coreDustMult *= 1 + e.perLevel * level;
        break;
      case 'traitWeight': {
        const bonus = { ...m.damage.traitWeightBonus };
        for (const t of e.traits) bonus[t] = (bonus[t] ?? 0) + e.perLevel * level;
        m.damage.traitWeightBonus = bonus;
        break;
      }
      case 'lodeDamage':
        m.damage.mult *= (1 + e.perLevel) ** level;
        break;
    }
  }
  if (m.volley && volleyExtraS > 0)
    m.volley = { ...m.volley, durationS: m.volley.durationS + volleyExtraS };
  if (m.autoOpenerIntervalS !== null && autoFaster > 0)
    m.autoOpenerIntervalS = Math.max(
      autoMinS * autoMult,
      m.autoOpenerIntervalS - autoFaster * autoMult,
    );
  m.priceMult *= Math.max(0, 1 - discount) * haggle;
  m.priceMult *= (1 + state.prismsEarnedFromScore) ** ECONOMY.prismPricePower;

  for (const perk of content.prismPerks) {
    const level = perkLevel(state, perk.id);
    if (level <= 0) continue;
    const e = perk.effect;
    switch (e.kind) {
      case 'headStart':
        m.headStart = { dust: e.dustPerLevel * level, roughPacks: e.roughPacksPerLevel * level };
        break;
      case 'incomeMult':
        m.incomeMult *= 1 + e.perLevel * level;
        break;
      case 'offlineCapHours':
        m.offlineCapS += e.perLevel * level * 3600;
        break;
      case 'offlineRatePoints':
        m.offlineRate = Math.min(1, m.offlineRate + (e.perLevel * level) / 100);
        break;
      case 'startTier':
        m.startTiers = e.tiersByLevel.slice(0, level);
        break;
      case 'mythicPoints':
        m.mythicPoints[e.tier] = (m.mythicPoints[e.tier] ?? 0) + e.perLevel * level;
        break;
      case 'offlineAutoOpener':
        m.offlineAutoOpenerIntervalS = e.intervalS * autoMult;
        break;
    }
  }
  const boost = applyBoosterMods(state, m);
  m.luckPoints = Math.min(m.luckCap, m.luckPoints);
  // Critical Mass boosters add over the cap.
  m.critChance = Math.min(1, Math.min(m.critCap, m.critChance) + boost.critChance);
  if (relics.has(RELIC_EFFECTS.offlineFullRate)) m.offlineRate = 1;
  return m;
}

/**
 * Per-gem income bonus and score weight, cached per content (these run several
 * times per frame). Elemental gems score and pay income at ELEMENTAL_WEIGHT_MULT x
 * the surface rarity weights.
 */
const gemWeightMaps = new WeakMap<Content, Map<string, { income: number; score: number }>>();
export function gemWeights(content: Content): Map<string, { income: number; score: number }> {
  let m = gemWeightMaps.get(content);
  if (!m) {
    m = new Map(
      content.gems.map((g) => {
        const k = isElementalFamily(g.family) ? ELEMENTAL_WEIGHT_MULT : 1;
        return [
          g.id,
          { income: GEM_INCOME_BONUS[g.rarity] * k, score: SCORE_WEIGHT[g.rarity] * k },
        ];
      }),
    );
    gemWeightMaps.set(content, m);
  }
  return m;
}

/** 1 + sum of per-gem bonuses with stars. */
export function collectionMultiplier(state: GameState, content: Content): number {
  const weights = gemWeights(content);
  // (1 + summed bonus) ^ ECONOMY.collectionPower: the collection is the main income
  // engine; pack price growth per run keeps it from running away (WP9 balance).
  let bonus = 0;
  for (const [id, entry] of Object.entries(state.collection)) {
    const w = weights.get(id);
    if (!w) continue;
    bonus += w.income * (1 + entry.stars * STAR_BONUS_FRACTION);
  }
  return (1 + bonus) ** ECONOMY.collectionPower;
}

export function collectionScore(state: GameState, content: Content): number {
  const weights = gemWeights(content);
  let score = 0;
  for (const [id, entry] of Object.entries(state.collection)) {
    const w = weights.get(id);
    if (!w) continue;
    // Radiant is the 6th star for score, so Radiant progress still feeds Prisms.
    const stars = entry.stars + (entry.radiant ? 1 : 0);
    score += w.score * (1 + stars * STAR_BONUS_FRACTION);
  }
  return score;
}

/** Score of one family's gems (stars and Radiant included, as in collectionScore). */
export function familyScore(state: Readonly<GameState>, content: Content, family: Family): number {
  const weights = gemWeights(content);
  const gems = gemById(content);
  let score = 0;
  for (const [id, entry] of Object.entries(state.collection)) {
    if (gems.get(id)?.family !== family) continue;
    const w = weights.get(id);
    if (!w) continue;
    const stars = entry.stars + (entry.radiant ? 1 : 0);
    score += w.score * (1 + stars * STAR_BONUS_FRACTION);
  }
  return score;
}

/** Score of one realm's six families (stars and Radiant included, as in collectionScore). */
export function realmScore(state: Readonly<GameState>, content: Content, realm: RealmId): number {
  const weights = gemWeights(content);
  const gems = gemById(content);
  let score = 0;
  for (const id in state.collection) {
    if (realmOfFamily(gems.get(id)?.family) !== realm) continue;
    const w = weights.get(id);
    if (!w) continue;
    const entry = state.collection[id]!;
    const stars = entry.stars + (entry.radiant ? 1 : 0);
    score += w.score * (1 + stars * STAR_BONUS_FRACTION);
  }
  return score;
}

/**
 * The score a realm cycle counts: the attuned realm's six families (0 on the
 * surface). Cycle score = this minus realm.cycleScoreBase, so surface stars,
 * Radiants and Sixth Star never feed realm Prisms.
 */
export const realmFamilyScore = (state: Readonly<GameState>, content: Content): number =>
  state.realm.current === null ? 0 : realmScore(state, content, state.realm.current);

export const totalMines = (state: GameState, mods: Mods): number =>
  state.run.mines + mods.extraMines;

/** Seams struck by `mines` Dust-bought mines. */
export const seamsFor = (mines: number): number => Math.floor(mines / ECONOMY.seamStep);
/** Mine output multiplier from seams: SEAM_MULT ^ seams. */
export const seamMultiplier = (mines: number): number => ECONOMY.seamMult ** seamsFor(mines);
/** Dust-bought mine count at which the next seam strikes. */
export const nextSeamAt = (mines: number): number => (seamsFor(mines) + 1) * ECONOMY.seamStep;

/** Mine output before income multipliers: total mines x seam multiplier. */
export const mineOutput = (mines: number, extraMines: number): number =>
  (mines + extraMines) * seamMultiplier(mines);

/** Average Dust multiplier of turret fire: fire rate x bolts x expected crit. */
export const turretMult = (mods: Mods): number =>
  mods.fireRateMult * mods.boltsPerShot * (1 + mods.critChance * (mods.critMult - 1));

/** What the Mine screen draws: shots per second per turret, bolts, crits, Overcharge. */
export interface TurretFire {
  /** Sustained shots per second of one turret (no Overcharge). */
  shotsPerS: number;
  boltsPerShot: number;
  critChance: number;
  critMult: number;
  /** A Volley (Overcharge) is firing right now. */
  overcharged: boolean;
  /** Fire-rate multiplier while overcharged (1 when not owned). */
  overchargeMult: number;
}

export function turretFire(state: GameState, mods: Mods): TurretFire {
  return {
    shotsPerS: BASE_SHOTS_PER_S * mods.fireRateMult,
    boltsPerShot: mods.boltsPerShot,
    critChance: mods.critChance,
    critMult: mods.critMult,
    overcharged: volleyActive(state, mods),
    overchargeMult: mods.volley?.mult ?? 1,
  };
}

/** A Volley (Overcharge burst) is firing: owned and run.volley.activeForS > 0. */
export const volleyActive = (state: GameState, mods: Mods): boolean =>
  mods.volley !== null && state.run.volley.activeForS > 0;

/** Dust per second, ignoring the Volley burst. */
export function baseIncome(state: GameState, content: Content, mods: Mods): number {
  return (
    mineOutput(state.run.mines, mods.extraMines) *
    BASE_MINE_DUST_PER_S *
    mods.incomeMult *
    turretMult(mods) *
    mods.turretBoost *
    mods.dustBoost *
    collectionMultiplier(state, content)
  );
}

/** Dust per second right now, including an active Volley. */
export function incomePerSecond(state: GameState, content: Content, mods: Mods): number {
  const base = baseIncome(state, content, mods);
  return volleyActive(state, mods) && mods.volley ? base * mods.volley.mult : base;
}

export function tapDust(state: GameState, content: Content, mods: Mods): number {
  const income = baseIncome(state, content, mods);
  const seconds = Math.max(mods.tapSeconds, mods.minTapSeconds);
  return Math.max(BASE_TAP_DUST, seconds * income) * mods.tapMult;
}

/** Price of the mine that would bring the run to `mines + 1` Dust-bought mines. */
export const mineCostAt = (mines: number): number =>
  Math.ceil(ECONOMY.mineBaseCost * ECONOMY.mineCostGrowth ** (mines - 1));

export const mineCost = (state: GameState): number => mineCostAt(state.run.mines);

/** Total price of the next `count` mines. */
export function mineCostFor(mines: number, count: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) total += mineCostAt(mines + i);
  return total;
}

/** Tiers sold from the shared pack supply: every Dust tier but the Elemental one. */
export const isSupplyTier = (pack: PackTierDef): boolean =>
  pack.price.currency === 'dust' && pack.id !== 'elemental';

/**
 * Pack supply (the volume cut): the Dust tiers share one supply that refills by one
 * pack every PACK_SUPPLY.refillS seconds of the run and holds at most PACK_SUPPLY.bank.
 * A pack from the supply costs its base price; each pack bought past it climbs the
 * price steps, steeply (packPriceSteps). So a run buys about one pack a minute however
 * large its income is, and a pack is worth looking at.
 *
 * `run.packHeat` is the supply position after the last purchase, in packs; undefined
 * at run start means -PACK_SUPPLY.start (that many packs ready). Returns how far the
 * next pack is past the supply: -1 or less while a pack is ready.
 */
export function packSupplyDebt(state: Readonly<GameState>): number {
  const refilled = state.run.elapsedS / PACK_SUPPLY.refillS;
  const heat = state.run.packHeat ?? -PACK_SUPPLY.start;
  return Math.max(heat, refilled - PACK_SUPPLY.bank) - refilled;
}

/** Packs ready in the supply right now (0 when buying ahead), and seconds to the next one. */
export function packSupply(state: Readonly<GameState>): { ready: number; nextInS: number } {
  const debt = packSupplyDebt(state);
  const ready = Math.max(0, Math.floor(-debt + 1e-9));
  const toNext = debt + ready + 1;
  return { ready, nextInS: ready >= PACK_SUPPLY.bank ? 0 : toNext * PACK_SUPPLY.refillS };
}

/**
 * Take one ready pack from the supply for a free drop (a repeat boss, a Geode).
 * False, and nothing changes, when none is ready: the drop then pays no pack.
 */
export function takeSupplyPack(state: GameState): boolean {
  const debt = packSupplyDebt(state);
  if (debt > -1 + 1e-9) return false;
  state.run.packHeat = debt + state.run.elapsedS / PACK_SUPPLY.refillS + 1;
  return true;
}

/** Dust packs of a tier bought this run (opened plus still queued). Drives price growth. */
export function packsBoughtThisRun(state: GameState, tier: PackTier): number {
  let queued = 0;
  // Every queued pack counts, free ones included (X9 decision): boss, Glint and Haul packs
  // also raise the price of the next bought pack, which keeps free drops from snowballing a run.
  for (const q of state.packQueue) if (q.tier === tier) queued++;
  return (state.run.packsOpened[tier] ?? 0) + queued;
}

/**
 * How far past the pack supply the next pack of a tier is: 0 or less while a pack
 * is ready, 1 for the first pack bought ahead. Always 0 for the Elemental and Key tiers.
 */
export const packsAhead = (state: Readonly<GameState>, tier: PackTier): number =>
  tier === 'elemental' || tier === 'relic' ? 0 : packSupplyDebt(state) + 1;

/**
 * Extra price steps of a pack `ahead` places past the supply: x + x^3 / PACK_SUPPLY.curve
 * (0 while the supply has packs). The cube bounds how far ahead any income can buy:
 * six packs ahead cost 366 steps.
 */
export const packPriceSteps = (ahead: number): number => {
  const x = Math.max(0, ahead);
  return x + x ** 3 / PACK_SUPPLY.curve;
};

/**
 * Price of the next pack of a tier. Dust prices grow by PACK_PRICE_GROWTH per pack of
 * that tier this run (reset on Refine) and, for the supply tiers, per price step past
 * the pack supply (`ahead`, packsAhead); Key prices are flat.
 */
export function packPrice(pack: PackTierDef, mods: Mods, bought = 0, ahead = 0): number {
  if (pack.price.currency !== 'dust') return pack.price.amount;
  const realm = pack.id === 'elemental' ? mods.elementalPriceMult : 1;
  const steps = bought + (isSupplyTier(pack) ? packPriceSteps(ahead) : 0);
  return Math.ceil(
    pack.price.amount * mods.priceMult * realm * PACK_PRICE_GROWTH[pack.id] ** steps,
  );
}

/** Total price of `count` packs starting after `bought` already bought this run. */
export function packCost(
  pack: PackTierDef,
  mods: Mods,
  bought: number,
  count: number,
  ahead = 0,
): number {
  let total = 0;
  for (let i = 0; i < count; i++) total += packPrice(pack, mods, bought + i, ahead + i);
  return total;
}

export const upgradeCost = (baseCost: number, growth: number, level: number): number =>
  Math.ceil(baseCost * growth ** level);

export function craftCost(gem: GemDef, mods: Mods): number {
  return Math.ceil(SHATTER_SHARDS[gem.rarity] * CRAFT_COST_MULTIPLIER * mods.craftMult);
}

/**
 * Shards for a duplicate of `gem`. Past the star cap Master Grinder applies.
 */
export function shatterShards(gem: GemDef, pastCap: boolean, mods: Mods): number {
  let shards = SHATTER_SHARDS[gem.rarity] * mods.shardMult;
  if (gem.family && mods.shardX2Families.has(gem.family)) shards *= 2;
  if (pastCap) shards *= mods.starPolishMult;
  return Math.round(shards);
}

/**
 * The booster power of the realms already finished: REALM_TUNING.sigilAbsorb ^
 * Sigils. Realm lode HP and the Elemental pack price carry it, so each realm
 * starts about as hard as the first; boosters formed inside the current realm
 * still speed it up.
 */
export const realmBoostAbsorb = (state: Readonly<GameState>): number =>
  REALM_TUNING.sigilAbsorb ** state.realm.sigils.length;

export const canRefine = (score: number): boolean => score >= REFINE_SCORE_THRESHOLD;

/** Total Prisms a collection score is worth: floor(e ^ ((score - first) / perE) x gain). */
export function prismsForScore(score: number, gainMult = 1): number {
  return Math.floor(Math.exp((score - PRISM_FIRST_SCORE) / PRISM_SCORE_PER_E) * gainMult);
}

/**
 * Elemental Realms: total Prisms a cycle score (score gained since the last
 * Attune) is worth: floor(e ^ ((cycle score - first) / perE) x gain). Cycle score
 * counts the attuned realm's six families (REALM_TUNING notes the curve).
 */
export function cyclePrismsForScore(cycleScore: number, gainMult = 1): number {
  if (!(cycleScore > 0)) return 0;
  return Math.floor(
    Math.exp((cycleScore - REALM_TUNING.cyclePrismFirstScore) / REALM_TUNING.cyclePrismScorePerE) *
      gainMult,
  );
}

/**
 * Prisms a Refine grants now. On the surface: prismsForScore minus Prisms
 * already granted. In a realm (after an Attune): Prisms come from cycle score,
 * minus the cycle Prisms already granted (realm.cyclePrisms).
 */
export function refinePrisms(
  state: GameState,
  score: number,
  mods: Mods,
  content: Content,
): number {
  const r = state.realm;
  if (r.current !== null) {
    const cycle = realmFamilyScore(state, content) - r.cycleScoreBase;
    const total = cyclePrismsForScore(cycle, mods.prismGainMult);
    return Math.max(0, total - r.cyclePrisms);
  }
  return Math.max(0, prismsForScore(score, mods.prismGainMult) - state.prismsEarnedFromScore);
}

/** Rarities with weight > 0, lowest first. */
const available = (weights: Readonly<Record<Rarity, number>>): Rarity[] =>
  RARITIES.filter((r) => weights[r] > 0);

/**
 * Luck moves `luckPoints` percentage points out of Common then Uncommon into
 * the top two available rarities of the tier, split evenly. Mythic points move
 * extra weight into Mythic only where the tier can roll Mythic.
 */
export function effectiveWeights(pack: PackTierDef, mods: Mods): Record<Rarity, number> {
  const w: Record<Rarity, number> = { ...pack.weights };
  const avail = available(pack.weights);
  const take = (points: number): number => {
    let rem = points / 100;
    for (const r of ['common', 'uncommon'] as const) {
      const t = Math.min(w[r], rem);
      w[r] -= t;
      rem -= t;
    }
    return points / 100 - rem;
  };
  const top = avail.slice(-2);
  const luck = mods.luckPoints + (pack.id === REALM_PACK_TIER ? 0 : mods.boosterLuck);
  if (top.length > 0 && luck > 0) {
    const moved = take(luck);
    for (const r of top) w[r] += moved / top.length;
  }
  const mythicPts = mods.mythicPoints[pack.id] ?? 0;
  if (mythicPts > 0 && pack.weights.mythic > 0) w.mythic += take(mythicPts);
  return w;
}

export function guaranteedMinRarity(
  pack: PackTierDef,
  mods: Mods,
  content: Content,
): Rarity | undefined {
  let min = pack.guaranteedMinRarity;
  if (pack.id === 'royal' && hasSetEffect(SET_EFFECTS.rainbowRoyalLegendary, mods, content)) {
    if (!min || RARITY_RANK[min] < RARITY_RANK.legendary) min = 'legendary';
  }
  if (
    pack.id === 'elemental' &&
    hasSetEffect(REALM_TUNING.concordEffect, mods, content) &&
    (!min || RARITY_RANK[min] < RARITY_RANK.legendary)
  )
    min = 'legendary';
  return min;
}

export function pityRule(
  pack: PackTierDef,
  mods: Mods,
  content: Content,
): { rarity: Rarity; packs: number } | undefined {
  if (!pack.pity) return undefined;
  const museum = content.sets.some((s) => s.effect === SET_EFFECTS.museum && mods.sets.has(s.id));
  // Packs are rarer since the volume cut, so pity comes round in fewer of them.
  const scale = (packs: number) => Math.max(1, Math.ceil(packs / ECONOMY.pityDivisor));
  if (museum && pack.pity.rarity === 'mythic')
    return {
      rarity: 'mythic',
      packs: scale(Math.min(pack.pity.packs, MUSEUM_MYTHIC_PITY) * mods.pityMult),
    };
  return { rarity: pack.pity.rarity, packs: scale(pack.pity.packs * mods.pityMult) };
}

export function keyDropChance(tier: PackTier, mods: Mods): number {
  return (KEY_DROP_CHANCE[tier] ?? 0) * mods.keyDropMult;
}

export function isTierUnlocked(state: GameState, tier: PackTier): boolean {
  return state.run.unlockedTiers.includes(tier);
}

/** Tiers whose unlock condition is met right now (including already unlocked ones). */
export function tiersMeetingUnlock(state: GameState, content: Content, mods: Mods): PackTier[] {
  const museum = content.sets.some((s) => s.effect === SET_EFFECTS.museum && mods.sets.has(s.id));
  return content.packs
    .filter((p) => {
      const u = p.unlock;
      switch (u.kind) {
        case 'start':
          return true;
        case 'opened':
          return state.run.packsOpened[u.tier] >= u.count;
        case 'refine':
          return state.refines >= u.count || (museum && p.id === 'relic');
        case 'realmBoss':
          // The realm layer leads the cycle (depths 1 to bossEvery): its first boss win
          // unlocks the tier for good (realm.bossWins); past its boss this run also counts.
          return (
            state.realm.current !== null &&
            (state.realm.bossWins.includes(state.realm.current) ||
              state.run.lode.depth > LODE_TUNING.bossEvery)
          );
      }
    })
    .map((p) => p.id);
}

/** Star cap of every gem: MAX_STARS plus each owned 'starCap' Essence perk (Sixth Star). */
export function starCapOf(state: Readonly<GameState>, content: Content): number {
  let cap = MAX_STARS;
  for (const p of content.essencePerks)
    if (p.effect.kind === 'starCap' && state.realm.perks.includes(p.id)) cap += p.effect.stars;
  return cap;
}

/** Mods.radiantCostMult from state alone (Radiant Lathe levels), for callers without Mods. */
export function radiantCostMultOf(state: Readonly<GameState>, content: Content): number {
  let mult = 1;
  for (const up of content.upgrades) {
    if (up.effect.kind !== 'radiantCost') continue;
    const level = state.run.upgrades[up.id] ?? 0;
    if (level > 0) mult *= (1 - up.effect.perLevel) ** level;
  }
  return mult;
}

export const starsCapped = (stars: number, cap: number = MAX_STARS): boolean => stars >= cap;

/** True when any completed set carries `effect`. */
export function hasSetEffect(effect: string, mods: Mods, content: Content): boolean {
  return content.sets.some((s) => s.effect === effect && mods.sets.has(s.id));
}
