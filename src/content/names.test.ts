import { describe, expect, it } from 'vitest';
import { BOOSTER_EFFECTS } from './boosters';
import { CONTENT } from './index';

/**
 * Player-facing names are one vocabulary (docs/glossary.md). Two rules keep it so:
 * no two content items share a name, and a system word (a currency, a pack tier,
 * a Mine or collection system) appears only in names of the kinds that belong to it.
 */
const KINDS = [
  'gems',
  'packs',
  'upgrades',
  'prismPerks',
  'sets',
  'relicEffects',
  'achievements',
  'lodeTraits',
  'seals',
  'commissions',
  'emplacements',
  'focusElements',
  'realms',
  'essencePerks',
] as const;
/** Booster effects (content/boosters.ts) are not in CONTENT but share the vocabulary. */
type Kind = (typeof KINDS)[number] | 'boosterEffects';

const names: { kind: Kind; name: string }[] = [
  ...KINDS.flatMap((kind) => CONTENT[kind].map((x) => ({ kind, name: x.name }) as const)),
  ...BOOSTER_EFFECTS.map((x) => ({ kind: 'boosterEffects' as const, name: x.name })),
];

/**
 * System word -> content kinds whose names may use it. A name uses a word when one
 * of its words starts with it ("Shardbearing" uses "shard", "Dusk" does not use "dust").
 */
const RESERVED: Readonly<Record<string, readonly Kind[]>> = {
  // Currencies.
  dust: ['achievements'],
  shard: ['lodeTraits'],
  prism: ['prismPerks', 'emplacements'],
  // Pack tiers. Perks and relic effects may name the tier they change.
  rough: ['packs', 'prismPerks'],
  polish: ['packs'],
  brilliant: ['packs'],
  royal: ['packs', 'relicEffects'],
  relic: ['packs'],
  // Systems.
  radiant: [],
  colossus: [],
  seam: [],
  lode: [],
  renown: [],
  refine: ['achievements', 'essencePerks'],
  geode: ['lodeTraits'],
  glint: ['achievements', 'commissions'],
  seal: ['upgrades', 'achievements', 'commissions', 'essencePerks'],
  overclock: ['upgrades'],
  overcharge: ['upgrades'],
  frenzy: [],
  // Turret expansion.
  volley: [],
  socket: [],
  armory: [],
  // Boosters (formed from fragments).
  booster: [],
  // Elemental Realms (second prestige). Essence perks may name the system they change.
  attune: [],
  essence: [],
  sigil: [],
  realm: ['achievements'],
  concord: ['sets'],
  atlas: ['sets'],
  // Schema 8: per-realm sets.
  spectrum: ['sets'],
  treasur: ['sets'],
};

/** Names that use a reserved word on purpose, with the reason. */
const ALLOWED: Readonly<Record<string, string>> = {
  'Tithe Key': 'the relic that pays Keys on Refine',
};

const wordsOf = (name: string): string[] =>
  name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

describe('player-facing names', () => {
  it('no two content items share a name', () => {
    const seen = new Map<string, Kind>();
    const clashes: string[] = [];
    for (const { kind, name } of names) {
      const key = name.toLowerCase();
      const other = seen.get(key);
      if (other) clashes.push(`"${name}" (${other} and ${kind})`);
      seen.set(key, kind);
    }
    expect(clashes).toEqual([]);
  });

  it('system words appear only in names of their own system', () => {
    const misuse: string[] = [];
    for (const { kind, name } of names) {
      if (name in ALLOWED) continue;
      for (const word of wordsOf(name))
        for (const [reserved, kinds] of Object.entries(RESERVED))
          if (word.startsWith(reserved) && !kinds.includes(kind))
            misuse.push(`"${name}" (${kind}) uses "${reserved}"`);
    }
    expect(misuse).toEqual([]);
  });

  it('"key" names a Key source only', () => {
    const keyed = names.filter(({ name }) => wordsOf(name).includes('key')).map((n) => n.name);
    expect(keyed).toEqual(Object.keys(ALLOWED));
  });
});
