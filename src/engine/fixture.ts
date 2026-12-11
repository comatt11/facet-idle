/**
 * A generated catalog that satisfies the content schema and the design doc's
 * pack, upgrade, perk and set tables. Used by engine tests and by the
 * simulator CLI when the real catalog (WP1) is empty. Not shipped to the UI.
 */
import type {
  Content,
  Cut,
  SurfaceFamily,
  GemDef,
  PackTierDef,
  PrismPerkDef,
  Rarity,
  SetBonusDef,
  UpgradeNodeDef,
} from '@facet/content';
import {
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
  SURFACE_CUTS,
  SURFACE_FAMILIES,
} from '@facet/content';
import { RELIC_EFFECTS, SET_EFFECTS } from './tuning';

const FAMILY_COLORS: Record<SurfaceFamily, readonly [string, string]> = {
  ember: ['#ff5a3c', '#7a1b0c'],
  tide: ['#3c8cff', '#0c2a7a'],
  verdant: ['#3cff8c', '#0c7a3a'],
  storm: ['#a35cff', '#3a0c7a'],
  umbra: ['#5c5c7a', '#0c0c1a'],
  lumen: ['#f5f5ff', '#8a8aa0'],
};

function gems(): GemDef[] {
  const out: GemDef[] = [];
  let cutIndex = 0;
  for (const family of SURFACE_FAMILIES) {
    for (const rarity of RARITIES) {
      for (let i = 1; i <= GEMS_PER_FAMILY_BY_RARITY[rarity]; i++) {
        const cut: Cut = SURFACE_CUTS[cutIndex++ % SURFACE_CUTS.length]!;
        out.push({
          id: `${family}-${rarity}-${i}`,
          name: `${cap(family)} ${cap(rarity)} ${i}`,
          family,
          rarity,
          cut,
          colors: FAMILY_COLORS[family],
          flavor: `Fixture ${rarity} of the ${family} family.`,
        });
      }
    }
  }
  const relicIds = Object.values(RELIC_EFFECTS);
  relicIds.forEach((effect, i) => {
    out.push({
      id: `relic-${effect}`,
      name: `Relic ${i + 1}`,
      family: null,
      rarity: 'mythic',
      cut: SURFACE_CUTS[i % SURFACE_CUTS.length]!,
      colors: ['#ffffff', '#303040'],
      flavor: 'A rule-changing relic.',
      relicEffect: effect,
    });
  });
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const w = (
  common: number,
  uncommon: number,
  rare: number,
  epic: number,
  legendary: number,
  mythic: number,
): Record<Rarity, number> => ({ common, uncommon, rare, epic, legendary, mythic });

export const FIXTURE_PACKS: PackTierDef[] = [
  {
    id: 'rough',
    name: 'Rough',
    price: { currency: 'dust', amount: 10 },
    gemsPerPack: 3,
    relicSlots: 0,
    unlock: { kind: 'start' },
    weights: w(0.7, 0.25, 0.05, 0, 0, 0),
  },
  {
    id: 'polished',
    name: 'Polished',
    price: { currency: 'dust', amount: 250 },
    gemsPerPack: 4,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'rough', count: 25 },
    weights: w(0.5, 0.32, 0.15, 0.03, 0, 0),
    guaranteedMinRarity: 'rare',
  },
  {
    id: 'brilliant',
    name: 'Brilliant',
    price: { currency: 'dust', amount: 10_000 },
    gemsPerPack: 5,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'polished', count: 50 },
    weights: w(0.3, 0.35, 0.24, 0.09, 0.02, 0),
    guaranteedMinRarity: 'rare',
    pity: { rarity: 'legendary', packs: 60 },
  },
  {
    id: 'royal',
    name: 'Royal',
    price: { currency: 'dust', amount: 1_000_000 },
    gemsPerPack: 6,
    relicSlots: 0,
    unlock: { kind: 'opened', tier: 'brilliant', count: 100 },
    weights: w(0.1, 0.25, 0.35, 0.2, 0.08, 0.02),
    guaranteedMinRarity: 'epic',
    pity: { rarity: 'mythic', packs: 80 },
  },
  {
    id: 'relic',
    name: 'Relic',
    price: { currency: 'keys', amount: 5 },
    gemsPerPack: 3,
    relicSlots: 1,
    unlock: { kind: 'refine', count: 1 },
    weights: w(0, 0, 0.3, 0.4, 0.22, 0.08),
  },
];

export const FIXTURE_UPGRADES: UpgradeNodeDef[] = [
  node('deeper-shafts', 'mining', 'Deeper Shafts', 25, 5, { kind: 'incomeMult', perLevel: 0.25 }),
  node('second-mine', 'mining', 'Second Mine', 5, 50, { kind: 'extraMine', perLevel: 1 }),
  node('steady-hands', 'mining', 'Steady Hands', 10, 10, { kind: 'tapSeconds', perLevel: 1 }),
  node('rich-veins', 'mining', 'Rich Veins', 1, 300, {
    kind: 'richVeins',
    intervalS: 60,
    mult: 10,
    durationS: 5,
  }),
  node('bulk-discount', 'packs', 'Bulk Discount', 10, 8, { kind: 'packDiscount', perLevel: 0.05 }),
  node('extra-slot', 'packs', 'Extra Slot', 2, 400, { kind: 'extraSlot', perLevel: 1 }),
  node('lucky-cut', 'packs', 'Lucky Cut', 10, 25, { kind: 'luckPoints', perLevel: 3 }),
  node('quick-tear', 'packs', 'Quick Tear', 3, 15, { kind: 'revealSpeed', perLevel: 1.5 }),
  node('auto-opener', 'packs', 'Auto-Opener', 1, 1000, { kind: 'autoOpener', intervalS: 10 }),
  node('fine-grinder', 'refinery', 'Fine Grinder', 10, 12, { kind: 'shardMult', perLevel: 0.2 }),
  node('crafting-bench', 'refinery', 'Crafting Bench', 1, 200, { kind: 'unlockCrafting' }),
  node(
    'cheaper-craft',
    'refinery',
    'Cheaper Craft',
    5,
    150,
    { kind: 'craftDiscount', perLevel: 0.1 },
    'crafting-bench',
  ),
  node('star-polish', 'refinery', 'Master Grinder', 1, 800, { kind: 'starPolish', mult: 3 }),
];

function node(
  id: string,
  tree: UpgradeNodeDef['tree'],
  name: string,
  maxLevel: number,
  baseCost: number,
  effect: UpgradeNodeDef['effect'],
  requires?: string,
): UpgradeNodeDef {
  const def: UpgradeNodeDef = {
    id,
    tree,
    name,
    description: name,
    maxLevel,
    baseCost,
    costGrowth: 1.6,
    effect,
  };
  if (requires) def.requires = requires;
  return def;
}

export const FIXTURE_PERKS: PrismPerkDef[] = [
  perk('head-start', 'Head Start', 10, 1, {
    kind: 'headStart',
    dustPerLevel: 100,
    roughPacksPerLevel: 1,
  }),
  perk('prism-light', 'Prism Light', 20, 2, { kind: 'incomeMult', perLevel: 0.5 }),
  perk('long-shift', 'Long Shift', 4, 3, { kind: 'offlineCapHours', perLevel: 4 }),
  perk('night-crew', 'Night Crew', 5, 3, { kind: 'offlineRatePoints', perLevel: 10 }),
  perk('skip-the-rough', 'Skip the Rough', 2, 5, {
    kind: 'startTier',
    tiersByLevel: ['polished', 'brilliant'],
  }),
  perk('clear-cut', 'Clear Cut', 4, 8, { kind: 'mythicPoints', tier: 'royal', perLevel: 0.5 }),
  perk('auto-opener-mk2', 'Auto-Opener Mk II', 1, 15, {
    kind: 'offlineAutoOpener',
    intervalS: 10,
  }),
];

function perk(
  id: string,
  name: string,
  maxLevel: number,
  costPerLevel: number,
  effect: PrismPerkDef['effect'],
): PrismPerkDef {
  return { id, name, description: name, maxLevel, costPerLevel, effect };
}

const FAMILY_PERK: Record<SurfaceFamily, string> = {
  ember: SET_EFFECTS.emberTapX5,
  tide: SET_EFFECTS.tideOfflineCap4h,
  verdant: SET_EFFECTS.verdantShards50,
  storm: SET_EFFECTS.stormLuck5,
  umbra: SET_EFFECTS.umbraDiscount15,
  lumen: SET_EFFECTS.lumenPrisms20,
};

export function fixtureSets(): SetBonusDef[] {
  const sets: SetBonusDef[] = [];
  for (const family of SURFACE_FAMILIES) {
    sets.push({
      id: `${family}-commons`,
      name: `${cap(family)} Commons`,
      description: 'All 6 Commons of the family.',
      condition: { kind: 'familyRarity', family, rarity: 'common' },
      effect: SET_EFFECTS.familyShardsX2,
    });
    sets.push({
      id: `${family}-rares`,
      name: `${cap(family)} Rares`,
      description: 'All 4 Rares of the family.',
      condition: { kind: 'familyRarity', family, rarity: 'rare' },
      effect: SET_EFFECTS.familyBonusSlot,
    });
    sets.push({
      id: `${family}-complete`,
      name: `${cap(family)} Complete`,
      description: 'All 20 gems of the family.',
      condition: { kind: 'family', family },
      effect: FAMILY_PERK[family],
    });
  }
  sets.push({
    id: 'rainbow',
    name: 'Rainbow',
    description: 'One Mythic from every family.',
    condition: { kind: 'rainbow' },
    effect: SET_EFFECTS.rainbowRoyalLegendary,
  });
  sets.push({
    id: 'museum',
    name: 'Museum',
    description: 'All 120 gems.',
    condition: { kind: 'museum' },
    effect: SET_EFFECTS.museum,
  });
  return sets;
}

export function createFixtureContent(): Content {
  return {
    gems: gems(),
    packs: FIXTURE_PACKS,
    upgrades: FIXTURE_UPGRADES,
    prismPerks: FIXTURE_PERKS,
    sets: fixtureSets(),
    relicEffects: Object.values(RELIC_EFFECTS).map((id) => ({
      id,
      name: id,
      description: id,
    })),
    achievements: [],
    lodeTraits: [],
    seals: [],
    commissions: [],
    emplacements: [],
    focusElements: [],
    realms: [],
    essencePerks: [],
  };
}
