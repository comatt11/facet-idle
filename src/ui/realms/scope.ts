/**
 * What the player can see of the elemental catalogue. Before an Attune the
 * screens count the surface only (133 gems, 20 sets); each realm (120 gems, 20
 * sets since schema 8) joins once the
 * player has attuned there or owns one of its gems. Concord and Atlas join with
 * the first realm; the Realms and Elemental gems trophy tracks with the unlock.
 */
import type { Content, GemDef, RealmId, SetBonusDef, TrophyTrack } from '@facet/content';
import { REALMS, isSurfaceFamily, realmOfFamily } from '@facet/content';
import type { GameState } from '@facet/engine';
import { isSurfaceSet } from '@facet/engine';
import { catalogIndex } from '../collection/collection-index';

/**
 * Realms the player has met: visited, current, or owning one of its gems.
 * Walks the collection (not the 853-gem catalogue) through the catalogue index.
 */
export function realmsMet(s: Readonly<GameState>, content: Content): RealmId[] {
  const met = new Set<RealmId>(s.realm.visited);
  if (s.realm.current) met.add(s.realm.current);
  if (met.size === REALMS.length) return [...met];
  const gems = catalogIndex(content).byId;
  for (const id in s.collection) {
    const r = realmOfFamily(gems.get(id)?.family);
    if (r) met.add(r);
  }
  return [...met];
}

export function gemInScope(g: GemDef, met: readonly RealmId[]): boolean {
  if (g.family === null || isSurfaceFamily(g.family)) return true;
  const r = realmOfFamily(g.family);
  return r !== null && met.includes(r);
}

export function setInScope(set: SetBonusDef, met: readonly RealmId[]): boolean {
  if (isSurfaceSet(set)) return true;
  const c = set.condition;
  if (c.kind === 'family' || c.kind === 'familyRarity') {
    const r = realmOfFamily(c.family);
    return r !== null && met.includes(r);
  }
  if (c.kind === 'realmSpectrum' || c.kind === 'realmTreasury') return met.includes(c.realm);
  return met.length > 0;
}

const REALM_TRACKS: readonly string[] = ['realms', 'elementalGems'];

export const trackInScope = (track: TrophyTrack, s: Readonly<GameState>): boolean =>
  !REALM_TRACKS.includes(track) || s.realm.unlocked || s.realm.attunes > 0;
