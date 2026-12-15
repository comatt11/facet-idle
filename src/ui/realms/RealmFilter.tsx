/**
 * Collection realm filter (E5, R8): Surface plus one chip per realm the player
 * has met (attuned there, or owns one of its gems). The grid shows the surface
 * families and relics, or one realm's six families.
 */
import { signal } from '@preact/signals';
import type { Content, Family, RealmId } from '@facet/content';
import { REALM_FAMILIES, SURFACE_FAMILIES } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import { realmFamilyProgress, realmHasGems } from '../collection/collection-index';
import { RealmEmblem } from './RealmEmblem';
import { realmName, realmOrder } from './realm-text';
import './realms.css';

export type CollectionRealm = 'surface' | RealmId;

/** The filter's choice. Module signal: survives tab switches, like the segments. */
export const collectionRealm = signal<CollectionRealm>('surface');

/**
 * Realms with a chip: content has its gems, and the player attuned there or owns
 * one. Pass a stable collection (stableCollection): owned counts are memoised on it.
 */
export function filterRealms(
  content: Content,
  collection: Readonly<Record<string, CollectionEntry>>,
  met: readonly RealmId[] = [],
): RealmId[] {
  return realmOrder(content).filter(
    (id) =>
      realmHasGems(content, id) &&
      (met.includes(id) || realmFamilyProgress(content, collection, id).some((f) => f.owned > 0)),
  );
}

/** Families the grid shows for a filter choice (falls back to surface when the chip is gone). */
export function filterFamilies(
  choice: CollectionRealm,
  realms: readonly RealmId[],
): readonly Family[] {
  return choice !== 'surface' && realms.includes(choice)
    ? REALM_FAMILIES[choice]
    : SURFACE_FAMILIES;
}

/** The realm the grid shows now, or null for Surface. */
export function shownRealm(choice: CollectionRealm, realms: readonly RealmId[]): RealmId | null {
  return choice !== 'surface' && realms.includes(choice) ? choice : null;
}

export function RealmFilter({ content, realms }: { content: Content; realms: readonly RealmId[] }) {
  if (realms.length === 0) return null;
  const sel = realms.includes(collectionRealm.value as RealmId) ? collectionRealm.value : 'surface';
  const chip = (id: CollectionRealm, label: string) => (
    <button
      key={id}
      type="button"
      role="tab"
      aria-selected={sel === id}
      class="realm-filter__chip"
      data-realm={id}
      onClick={() => (collectionRealm.value = id)}
      data-testid={`realm-filter-${id}`}
    >
      {id !== 'surface' && <RealmEmblem realm={id} size={14} />}
      {label}
    </button>
  );
  return (
    <div class="realm-filter" role="tablist" aria-label="Realm" data-testid="realm-filter">
      {chip('surface', 'Surface')}
      {realms.map((id) => chip(id, realmName(content, id)))}
    </div>
  );
}
