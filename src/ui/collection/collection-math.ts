/**
 * Display maths for the collection screen. Pure, mirrors design doc
 * "Collection and set bonuses". The engine owns the authoritative score
 * (derived.collectionScore); this exists so the screen renders correctly
 * from fixtures before WP2 lands.
 */
import type { Content, GemDef, GemId, SetBonusDef } from '@facet/content';
import {
  ELEMENTAL_FAMILIES,
  REALM_FAMILIES,
  GEM_INCOME_BONUS,
  SCORE_WEIGHT,
  STAR_BONUS_FRACTION,
  SURFACE_FAMILIES,
  isElementalFamily,
  isSurfaceFamily,
} from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import { stableCollection } from './collection-index';

export type Collection = Readonly<Record<GemId, CollectionEntry>>;

export const starMultiplier = (stars: number): number => 1 + stars * STAR_BONUS_FRACTION;

/** Income bonus as a fraction (0.05 = +5%). */
export function gemIncomeBonus(gem: GemDef, stars: number): number {
  return GEM_INCOME_BONUS[gem.rarity] * starMultiplier(stars);
}

/** Radiant counts as a 6th star for score (and for family mastery). */
export function gemScore(gem: GemDef, stars: number, radiant = false): number {
  return SCORE_WEIGHT[gem.rarity] * starMultiplier(stars + (radiant ? 1 : 0));
}

export function collectionScore(content: Content, collection: Collection): number {
  let total = 0;
  for (const gem of content.gems) {
    const e = collection[gem.id];
    if (e) total += gemScore(gem, e.stars, e.radiant);
  }
  return total;
}

export function newCount(collection: Collection): number {
  return Object.values(collection).filter((e) => !e.seen).length;
}

const setIds = new WeakMap<Content, WeakMap<SetBonusDef, GemId[]>>();

/** The gem ids a set condition asks for. Cached per content and set (screens call it per frame). */
export function gemsForSet(content: Content, set: SetBonusDef): GemId[] {
  let bySet = setIds.get(content);
  if (!bySet) setIds.set(content, (bySet = new WeakMap()));
  let ids = bySet.get(set);
  if (!ids) bySet.set(set, (ids = setMemberIds(content, set)));
  return ids;
}

function setMemberIds(content: Content, set: SetBonusDef): GemId[] {
  const c = set.condition;
  switch (c.kind) {
    case 'familyRarity':
      return content.gems
        .filter((g) => g.family === c.family && g.rarity === c.rarity)
        .map((g) => g.id);
    case 'family':
      return content.gems.filter((g) => g.family === c.family).map((g) => g.id);
    case 'rainbow':
      return SURFACE_FAMILIES.flatMap((f) =>
        content.gems.filter((g) => g.family === f && g.rarity === 'mythic').map((g) => g.id),
      );
    case 'museum':
      return content.gems.filter((g) => isSurfaceFamily(g.family)).map((g) => g.id);
    case 'concord':
      return ELEMENTAL_FAMILIES.flatMap((f) =>
        content.gems.filter((g) => g.family === f && g.rarity === 'mythic').map((g) => g.id),
      );
    case 'atlas':
      return content.gems.filter((g) => isElementalFamily(g.family)).map((g) => g.id);
    case 'realmSpectrum': {
      const fams: readonly (string | null)[] = REALM_FAMILIES[c.realm];
      return content.gems
        .filter((g) => fams.includes(g.family) && g.rarity === 'mythic')
        .map((g) => g.id);
    }
    case 'realmTreasury': {
      const fams: readonly (string | null)[] = REALM_FAMILIES[c.realm];
      return content.gems.filter((g) => fams.includes(g.family)).map((g) => g.id);
    }
  }
}

export interface SetProgress {
  set: SetBonusDef;
  owned: number;
  total: number;
  complete: boolean;
}

export function setProgress(
  content: Content,
  collection: Collection,
  set: SetBonusDef,
): SetProgress {
  const ids = gemsForSet(content, set);
  const owned = ids.filter((id) => id in collection).length;
  return { set, owned, total: ids.length, complete: ids.length > 0 && owned === ids.length };
}

const progressMemo = new WeakMap<Content, WeakMap<Collection, SetProgress[]>>();

/** Every set's progress. Memoised per content and collection (screens call it on every tick). */
export function allSetProgress(content: Content, collection: Collection): SetProgress[] {
  const c = stableCollection(collection);
  let byCol = progressMemo.get(content);
  if (!byCol) progressMemo.set(content, (byCol = new WeakMap()));
  let out = byCol.get(c);
  if (!out) byCol.set(c, (out = content.sets.map((s) => setProgress(content, c, s))));
  return out;
}

export const formatPercent = (fraction: number): string => {
  const pct = fraction * 100;
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`;
};

export const formatDate = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
