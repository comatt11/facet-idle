/**
 * Opening hook: the scripted first Elemental pack of an Attune (source
 * 'attune') opens under the realm's colours with a "First Fire pack" ribbon.
 * PackOpening renders this once; it draws nothing for any other pack.
 */
import type { Content, RealmId } from '@facet/content';
import { realmOfFamily } from '@facet/content';
import type { OpenResult } from '@facet/engine';
import { useOptionalStore } from '../store-context';
import { realmDef, realmVars } from './look';
import { RealmGlyph } from './RealmGlyph';

/** The realm an opened pack belongs to, when it is an Attune pack. */
export function attunePackRealm(
  content: Content,
  result: OpenResult | null | undefined,
  current: RealmId | null,
): RealmId | null {
  if (result?.source !== 'attune') return null;
  for (const c of result.cards) {
    const r = realmOfFamily(content.gems.find((g) => g.id === c.gemId)?.family);
    if (r) return r;
  }
  return current;
}

export function AttunePackBanner({
  result,
  active,
}: {
  result: OpenResult | null | undefined;
  /** A pack is opening or its summary shows. */
  active: boolean;
}) {
  const store = useOptionalStore();
  // Any other pack: render nothing and read no state (no re-render per tick).
  if (!active || !store || result?.source !== 'attune') return null;
  const realm = attunePackRealm(store.content, result, store.state.value.realm.current);
  if (!realm) return null;
  const def = realmDef(store.content, realm);
  return (
    <>
      <div class="attune-pack-glow" style={realmVars(realm)} aria-hidden="true" />
      <div class="attune-pack-banner" style={realmVars(realm)} data-testid="attune-pack-banner">
        <RealmGlyph realm={realm} size={18} />
        First {def.name} pack
      </div>
    </>
  );
}
