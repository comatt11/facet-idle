/**
 * WP4 fixtures. A full 132-gem catalog shaped like WP1's, plus GameState
 * collections at three fill levels. UI-only: WP9 replaces these with CONTENT.
 */
import type {
  Content,
  Cut,
  SurfaceFamily,
  GemDef,
  GemId,
  Rarity,
  RelicEffectDef,
  SetBonusDef,
} from '@facet/content';
import {
  SURFACE_CUTS,
  SURFACE_FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  MAX_STARS,
  RARITIES,
} from '@facet/content';
import type { CollectionEntry, GameState } from '@facet/engine';
import { createInitialState } from '@facet/engine';

const FAMILY_WORDS: Record<SurfaceFamily, { prefix: string; colors: [string, string] }> = {
  ember: { prefix: 'Cinder', colors: ['#ff7a3d', '#ffd166'] },
  tide: { prefix: 'Brine', colors: ['#2ec4b6', '#6fd3ff'] },
  verdant: { prefix: 'Moss', colors: ['#4ade80', '#a3e635'] },
  storm: { prefix: 'Gale', colors: ['#8b9cff', '#dbe4ff'] },
  umbra: { prefix: 'Dusk', colors: ['#6b21a8', '#312e81'] },
  lumen: { prefix: 'Dawn', colors: ['#fff1a8', '#ffffff'] },
};

const RARITY_WORDS: Record<Rarity, string[]> = {
  common: ['Chip', 'Pebble', 'Grain', 'Fleck', 'Bead', 'Shale'],
  uncommon: ['Sliver', 'Shard', 'Spark', 'Drop', 'Seed'],
  rare: ['Facet', 'Prism', 'Lens', 'Tear'],
  epic: ['Crown', 'Heart', 'Eye'],
  legendary: ['Star'],
  mythic: ['Core'],
};

const RELICS: { name: string; effect: string; cut: Cut; colors: [string, string] }[] = [
  {
    name: 'Hourglass Sand',
    effect: 'offline-full-rate',
    cut: 'marquise',
    colors: ['#f59e0b', '#fde68a'],
  },
  {
    name: 'Twin Stone',
    effect: 'tenth-pack-doubled',
    cut: 'emerald',
    colors: ['#c084fc', '#f0abfc'],
  },
  { name: "Miner's Lantern", effect: 'tap-is-income', cut: 'oval', colors: ['#fbbf24', '#fef3c7'] },
  {
    name: "Philosopher's Stone",
    effect: 'commons-to-dust',
    cut: 'round',
    colors: ['#34d399', '#a7f3d0'],
  },
  { name: 'Cracked Monocle', effect: 'luck-plus', cut: 'round', colors: ['#60a5fa', '#bfdbfe'] },
  {
    name: 'Sealed Vault',
    effect: 'offline-cap-plus',
    cut: 'cushion',
    colors: ['#9ca3af', '#e5e7eb'],
  },
  {
    name: 'Ever-Burning Coal',
    effect: 'vein-always',
    cut: 'trillion',
    colors: ['#ef4444', '#fca5a5'],
  },
  { name: 'Mirror Flake', effect: 'duplicate-star', cut: 'pear', colors: ['#e0e7ff', '#ffffff'] },
  { name: 'Salt Idol', effect: 'cheaper-packs', cut: 'heart', colors: ['#fda4af', '#ffe4e6'] },
  { name: 'Deep Anchor', effect: 'extra-mine', cut: 'emerald', colors: ['#0ea5e9', '#7dd3fc'] },
  { name: 'Quiet Bell', effect: 'pity-faster', cut: 'oval', colors: ['#a78bfa', '#ddd6fe'] },
  { name: 'Last Ember', effect: 'refine-key', cut: 'marquise', colors: ['#fb923c', '#fed7aa'] },
];

function buildGems(): GemDef[] {
  const gems: GemDef[] = [];
  let cutIndex = 0;
  for (const family of SURFACE_FAMILIES) {
    const words = FAMILY_WORDS[family];
    for (const rarity of RARITIES) {
      const n = GEMS_PER_FAMILY_BY_RARITY[rarity];
      for (let i = 0; i < n; i++) {
        const cut = SURFACE_CUTS[cutIndex++ % SURFACE_CUTS.length] as Cut;
        gems.push({
          id: `${family}-${rarity}-${i + 1}`,
          name: `${words.prefix} ${RARITY_WORDS[rarity][i] ?? rarity}`,
          family,
          rarity,
          cut,
          colors: words.colors,
          flavor: `A ${rarity} ${family} stone, cut ${cut}.`,
        });
      }
    }
  }
  RELICS.forEach((r, i) => {
    gems.push({
      id: `relic-${i + 1}`,
      name: r.name,
      family: null,
      rarity: 'mythic',
      cut: r.cut,
      colors: r.colors,
      flavor: 'A relic. It bends the rules.',
      relicEffect: r.effect,
    });
  });
  return gems;
}

const FAMILY_PERK: Record<SurfaceFamily, string> = {
  ember: 'Tap bursts x5',
  tide: 'Offline cap +4 h',
  verdant: 'Shard yield +50%',
  storm: 'Luck +5 points',
  umbra: 'Pack prices -15%',
  lumen: 'Prism gain +20%',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function buildSets(): SetBonusDef[] {
  const sets: SetBonusDef[] = [];
  for (const family of SURFACE_FAMILIES) {
    sets.push({
      id: `${family}-commons`,
      name: `${cap(family)} Commons`,
      description: `Shards from ${cap(family)} duplicates x2`,
      condition: { kind: 'familyRarity', family, rarity: 'common' },
      effect: `family-shards-x2:${family}`,
    });
    sets.push({
      id: `${family}-rares`,
      name: `${cap(family)} Rares`,
      description: '+1 gem per pack from the next tier up, once per run',
      condition: { kind: 'familyRarity', family, rarity: 'rare' },
      effect: `bonus-slot:${family}`,
    });
    sets.push({
      id: `${family}-complete`,
      name: `${cap(family)} Complete`,
      description: `1 Key. ${FAMILY_PERK[family]}`,
      condition: { kind: 'family', family },
      effect: `family-perk:${family}`,
    });
  }
  sets.push({
    id: 'rainbow',
    name: 'Rainbow',
    description: 'Royal packs guarantee a Legendary',
    condition: { kind: 'rainbow' },
    effect: 'royal-guarantee-legendary',
  });
  sets.push({
    id: 'museum',
    name: 'Museum',
    description: 'Relic packs unlock without a Refine. Mythic pity drops to 40',
    condition: { kind: 'museum' },
    effect: 'museum',
  });
  return sets;
}

const relicEffects: RelicEffectDef[] = RELICS.map((r) => ({
  id: r.effect,
  name: r.name,
  description: `${r.name} effect`,
}));

export const FIXTURE_CONTENT: Content = {
  gems: buildGems(),
  packs: [],
  upgrades: [],
  prismPerks: [],
  sets: buildSets(),
  relicEffects,
  achievements: [],
  lodeTraits: [],
  seals: [],
  commissions: [],
  emplacements: [],
  focusElements: [],
  realms: [],
  essencePerks: [],
};

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);

function entry(i: number, seen: boolean, stars: number): CollectionEntry {
  return {
    stars: Math.min(MAX_STARS, Math.max(0, stars)),
    overflow: stars > MAX_STARS ? stars - MAX_STARS : 0,
    firstFound: T0 + i * DAY,
    seen,
    radiant: false,
  };
}

/** No gems at all. */
export function emptyCollectionState(): GameState {
  return createInitialState({ now: T0 });
}

/** Every gem owned, stars spread 0..5, every third gem unseen. */
export function fullCollectionState(): GameState {
  const collection: Record<GemId, CollectionEntry> = {};
  FIXTURE_CONTENT.gems.forEach((g, i) => {
    collection[g.id] = entry(i, i % 3 !== 0, (i * 5) % (MAX_STARS + 3));
  });
  return { ...createInitialState({ now: T0 }), collection };
}

/** About a third owned, Commons mostly, one family close to complete. */
export function partialCollectionState(): GameState {
  const collection: Record<GemId, CollectionEntry> = {};
  FIXTURE_CONTENT.gems.forEach((g, i) => {
    const own =
      (g.rarity === 'common' && i % 2 === 0) ||
      (g.family === 'ember' && g.rarity !== 'mythic') ||
      (g.rarity === 'uncommon' && i % 4 === 0) ||
      g.id === 'relic-1';
    if (own) collection[g.id] = entry(i, i % 5 !== 0, i % 3);
  });
  return { ...createInitialState({ now: T0 }), collection };
}
