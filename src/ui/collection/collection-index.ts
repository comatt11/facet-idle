/**
 * Catalogue index for the Collection and Realms screens (R8). The schema 8
 * catalogue has 853 gems: screens re-render on every store tick, so nothing
 * here may filter content.gems per render. Everything is built once per content
 * object (WeakMap) and, for owned counts, once per collection change.
 */
import type { Content, Family, GemDef, Rarity, RealmId } from '@facet/content';
import { RARITIES, REALM_FAMILIES, isSurfaceFamily, realmOfFamily } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';

type Collection = Readonly<Record<string, CollectionEntry>>;

export interface CatalogIndex {
  byId: ReadonlyMap<string, GemDef>;
  /** Gems per family, content order. */
  byFamily: ReadonlyMap<Family, readonly GemDef[]>;
  /** Gems per family and rarity, content order (empty rarities left out). */
  byFamilyRarity: ReadonlyMap<Family, readonly (readonly [Rarity, readonly GemDef[]])[]>;
  relics: readonly GemDef[];
  /** Surface families' gems plus relics (always in scope). */
  surfaceCount: number;
  /** Gems per realm (its six families). */
  realmCount: Readonly<Record<RealmId, number>>;
}

const EMPTY: readonly GemDef[] = [];
const indexes = new WeakMap<Content, CatalogIndex>();

export function catalogIndex(content: Content): CatalogIndex {
  let ix = indexes.get(content);
  if (ix) return ix;
  const byId = new Map<string, GemDef>();
  const byFamily = new Map<Family, GemDef[]>();
  const relics: GemDef[] = [];
  let surfaceCount = 0;
  const realmCount: Partial<Record<RealmId, number>> = {};
  for (const g of content.gems) {
    byId.set(g.id, g);
    if (g.family === null) {
      relics.push(g);
      surfaceCount += 1;
      continue;
    }
    let list = byFamily.get(g.family);
    if (!list) byFamily.set(g.family, (list = []));
    list.push(g);
    if (isSurfaceFamily(g.family)) surfaceCount += 1;
    const r = realmOfFamily(g.family);
    if (r) realmCount[r] = (realmCount[r] ?? 0) + 1;
  }
  const byFamilyRarity = new Map<Family, (readonly [Rarity, readonly GemDef[]])[]>();
  for (const [f, gems] of byFamily) {
    byFamilyRarity.set(
      f,
      RARITIES.map((r) => [r, gems.filter((g) => g.rarity === r)] as const).filter(
        ([, list]) => list.length > 0,
      ),
    );
  }
  ix = {
    byId,
    byFamily,
    byFamilyRarity,
    relics,
    surfaceCount,
    realmCount: realmCount as Record<RealmId, number>,
  };
  indexes.set(content, ix);
  return ix;
}

export const familyGems = (content: Content, f: Family): readonly GemDef[] =>
  catalogIndex(content).byFamily.get(f) ?? EMPTY;

/** Realms whose six families have any gem in content. */
export const realmHasGems = (content: Content, r: RealmId): boolean =>
  (catalogIndex(content).realmCount[r] ?? 0) > 0;

let lastIn: Collection | null = null;
let lastOut: Collection | null = null;

/**
 * The store copies the collection object on every action (ticks included), but
 * entries keep their identity until they change. Returns the previous object
 * when every entry is the same, so memoised views skip a tick that changed
 * nothing in the collection.
 */
export function stableCollection(c: Collection): Collection {
  if (c === lastIn || c === lastOut) return lastOut ?? c;
  if (lastOut && sameEntries(lastOut, c)) {
    lastIn = c;
    return lastOut;
  }
  lastIn = c;
  lastOut = c;
  return c;
}

function sameEntries(a: Collection, b: Collection): boolean {
  let n = 0;
  for (const k in b) {
    if (a[k] !== b[k]) return false;
    n += 1;
  }
  return n === Object.keys(a).length;
}

export interface FamilyProgress {
  family: Family;
  owned: number;
  total: number;
}

const progressMemo = new WeakMap<Content, WeakMap<Collection, Map<RealmId, FamilyProgress[]>>>();

/** Owned/total per family of a realm, in column order. Memoised per (content, collection). */
export function realmFamilyProgress(
  content: Content,
  collection: Collection,
  realm: RealmId,
): readonly FamilyProgress[] {
  let byCol = progressMemo.get(content);
  if (!byCol) progressMemo.set(content, (byCol = new WeakMap()));
  let byRealm = byCol.get(collection);
  if (!byRealm) byCol.set(collection, (byRealm = new Map<RealmId, FamilyProgress[]>()));
  let rows = byRealm.get(realm);
  if (!rows) {
    rows = REALM_FAMILIES[realm].map((family) => {
      const gems = familyGems(content, family);
      let owned = 0;
      for (const g of gems) if (g.id in collection) owned += 1;
      return { family, owned, total: gems.length };
    });
    byRealm.set(realm, rows);
  }
  return rows;
}

/** Gems in scope (gemInScope): surface families, relics, and every met realm's gems. */
export function scopedGemCount(content: Content, met: readonly RealmId[]): number {
  const ix = catalogIndex(content);
  let n = ix.surfaceCount;
  for (const r of met) n += ix.realmCount[r] ?? 0;
  return n;
}
