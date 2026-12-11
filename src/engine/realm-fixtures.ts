/**
 * Elemental Realms fixtures (E0). UI threads (E4 gem art, E5 Realms UI, E6 Mine
 * realm visuals, E7 Attune sequence) render against these through
 * store.actions.replaceState(...) and their labs until E1 (content) and E2/E3
 * (engine) land. Pure data builders, deterministic, no clock.
 *
 * fixtureRealmContent adds 120 placeholder elemental gems (6/5/4/3/1/1 per
 * family, the elemental cuts mixed in) and the 20 elemental sets to a content
 * object, so the UI can draw realm families before E1's catalog exists. Names
 * are placeholders ("Blaze Rare 2"), never shipped: CONTENT is unchanged.
 */
import type { Content, Cut, ElementalFamily, GemDef, RealmId, SetBonusDef } from '@facet/content';
import {
  ELEMENTAL_FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
  REALM_FAMILY,
  REALMS,
  SURFACE_CUTS,
  isElementalFamily,
} from '@facet/content';
import { realmFamilyScore } from './economy';
import { turretFixtureState } from './turret-fixtures';
import type { GameState, SeedState } from './types';

/** Body / highlight placeholder colours per elemental family (E4 sets the real palettes). */
export const FIXTURE_ELEMENT_COLORS: Readonly<Record<ElementalFamily, readonly [string, string]>> =
  {
    blaze: ['#ff5a1f', '#ffd27a'],
    torrent: ['#1fa3ff', '#9be7ff'],
    rime: ['#9fe8ff', '#f0fbff'],
    bloom: ['#4fc25a', '#f2d14a'],
    mirage: ['#d9a45a', '#f5dfb0'],
    alloy: ['#a7b1bd', '#e2b36b'],
  };

const ELEMENTAL_CUTS: readonly Cut[] = ['droplet', 'spire', 'ingot'];
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** 20 placeholder gems for one elemental family; ids `${family}-${rarity}-${n}`. */
export function fixtureElementalGems(family: ElementalFamily): GemDef[] {
  const out: GemDef[] = [];
  let k = 0;
  for (const rarity of RARITIES)
    for (let i = 1; i <= GEMS_PER_FAMILY_BY_RARITY[rarity]; i++, k++) {
      // Every third gem takes an elemental cut, the rest cycle the surface cuts.
      const cut =
        k % 3 === 0
          ? ELEMENTAL_CUTS[(k / 3) % ELEMENTAL_CUTS.length]!
          : SURFACE_CUTS[k % SURFACE_CUTS.length]!;
      out.push({
        id: `${family}-${rarity}-${i}`,
        name: `${cap(family)} ${cap(rarity)} ${i}`,
        family,
        rarity,
        cut,
        colors: FIXTURE_ELEMENT_COLORS[family],
        flavor: 'A placeholder elemental gem.',
      });
    }
  return out;
}

/** The 20 elemental sets: Commons, Rares, Complete per family, then Concord and Atlas. */
export function fixtureElementalSets(): SetBonusDef[] {
  const sets: SetBonusDef[] = [];
  for (const family of ELEMENTAL_FAMILIES) {
    const n = cap(family);
    sets.push(
      {
        id: `${family}-commons`,
        name: `${n} Commons`,
        description: `All 6 ${n} Commons.`,
        condition: { kind: 'familyRarity', family, rarity: 'common' },
        effect: 'family-shards-x2',
      },
      {
        id: `${family}-rares`,
        name: `${n} Rares`,
        description: `All 4 ${n} Rares.`,
        condition: { kind: 'familyRarity', family, rarity: 'rare' },
        effect: 'next-tier-bonus-gem-once',
      },
      {
        id: `${family}-complete`,
        name: `${n} Complete`,
        description: `All 20 ${n} gems. The ${n} Sigil.`,
        condition: { kind: 'family', family },
        effect: `${family}-sigil`,
      },
    );
  }
  sets.push(
    {
      id: 'concord',
      name: 'Concord',
      description: 'One Mythic from every elemental family.',
      condition: { kind: 'concord' },
      effect: 'concord',
    },
    {
      id: 'atlas',
      name: 'Atlas',
      description: 'All 120 elemental gems.',
      condition: { kind: 'atlas' },
      effect: 'atlas',
    },
  );
  return sets;
}

/**
 * `base` plus the placeholder elemental gems and sets. Skips families the base
 * already has gems for, so it stays correct once E1 lands real ones.
 */
export function fixtureRealmContent(base: Content): Content {
  const have = new Set(base.gems.map((g) => g.family).filter(isElementalFamily));
  const gems = ELEMENTAL_FAMILIES.filter((f) => !have.has(f)).flatMap(fixtureElementalGems);
  const setIds = new Set(base.sets.map((s) => s.id));
  const sets = fixtureElementalSets().filter((s) => !setIds.has(s.id));
  return { ...base, gems: [...base.gems, ...gems], sets: [...base.sets, ...sets] };
}

/**
 * locked: about half the surface collection (Realms segment hidden).
 * near: every surface gem but one Mythic (19 or fewer sets; segment visible).
 * ready: every surface gem (all 20 sets), Attune unlocked, never attuned.
 * A RealmId: attuned there after one Attune, some of its family owned.
 */
export const REALM_FIXTURE_STATES = ['locked', 'near', 'ready', ...REALMS] as const;
export type RealmFixtureState = (typeof REALM_FIXTURE_STATES)[number];

export interface RealmFixtureOptions {
  state?: RealmFixtureState;
  /** Sigils earned (their realms count as visited). */
  sigils?: RealmId[];
  essence?: number;
  /** Essence perk ids owned. */
  perks?: string[];
  /** Seeds: ripensInS per seed (0 = ripe). */
  seeds?: number[];
  /** Share (0..1) of the attuned realm's family owned. Default 0.4. */
  realmOwned?: number;
}

export const fixtureSeeds = (ripensInS: readonly number[]): SeedState[] =>
  ripensInS.map((s) => ({ ripensInS: Math.max(0, s) }));

const own = (s: GameState, id: string, i: number): void => {
  s.collection[id] = {
    stars: i % 6,
    overflow: 0,
    firstFound: s.createdAt + i * 60_000,
    seen: true,
    radiant: false,
  };
};

/**
 * A late-game save for realm labs. Pass content from fixtureRealmContent (or the
 * real catalog once E1 lands) so realm gems exist to own.
 */
export function realmFixtureState(content: Content, o: RealmFixtureOptions = {}): GameState {
  const state = o.state ?? 'ready';
  const surface: Content = {
    ...content,
    gems: content.gems.filter((g) => !isElementalFamily(g.family)),
  };
  const s = turretFixtureState(surface, { preset: 'maxed' });
  const family = surface.gems.filter((g) => g.family !== null);
  s.collection = {};
  if (state === 'locked') family.forEach((g, i) => i % 2 === 0 && own(s, g.id, i));
  else {
    family.forEach((g, i) => own(s, g.id, i));
    if (state === 'near') {
      const mythic = family.find((g) => g.rarity === 'mythic');
      if (mythic) delete s.collection[mythic.id];
    }
  }
  s.refines = state === 'locked' ? 4 : 14;
  s.currencies = { ...s.currencies, prisms: state === 'locked' ? 12 : 60 };
  const sigils = o.sigils ?? [];
  const attuned = (REALMS as readonly string[]).includes(state) ? (state as RealmId) : null;
  s.realm = {
    ...s.realm,
    unlocked: state !== 'locked' && state !== 'near',
    essence: o.essence ?? (attuned ? 2 : 0),
    essenceEarned: o.essence ?? (attuned ? 2 : 0),
    perks: o.perks ?? [],
    sigils,
    sigilsPaid: sigils,
    visited: [...new Set([...sigils, ...(attuned ? [attuned] : [])])],
    seeds: fixtureSeeds(o.seeds ?? []),
  };
  if (attuned) {
    s.realm.current = attuned;
    s.realm.attunes = Math.max(1, s.realm.visited.length);
    s.realm.cycleScoreBase = realmFamilyScore(s, content);
    s.realm.cycleRefines = 1;
    s.realm.cyclePrisms = 3;
    s.currencies.prisms = 3;
    s.prismPerks = {};
    const realmGems = content.gems.filter((g) => g.family === REALM_FAMILY[attuned]);
    const n = Math.round(realmGems.length * (o.realmOwned ?? 0.4));
    realmGems.slice(0, n).forEach((g, i) => own(s, g.id, i));
  }
  for (const r of sigils)
    for (const [i, g] of content.gems.filter((x) => x.family === REALM_FAMILY[r]).entries())
      own(s, g.id, i);
  return s;
}
