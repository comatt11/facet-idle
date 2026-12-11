/**
 * HUD realm badge (E5): the attuned realm and Essence, on the income line.
 * Hidden until the first Attune or the first Essence.
 */
import { formatNumber } from '@facet/engine';
import { RealmEmblem } from './RealmEmblem';
import { ESSENCE_GLYPH, realmName } from './realm-text';
import { useOptionalRealmSource } from './source';
import './realms.css';

export function RealmHudBadge() {
  const src = useOptionalRealmSource();
  if (!src) return null;
  const r = src.state.value.realm;
  if (r.current === null && r.essenceEarned <= 0 && r.essence <= 0) return null;
  return (
    <span class="hud-realm" data-testid="hud-realm" data-realm={r.current ?? 'surface'}>
      {r.current && (
        <span class="hud-realm__name">
          <RealmEmblem realm={r.current} size={12} />
          {realmName(src.content, r.current)}
        </span>
      )}
      <span class="hud-realm__essence" data-testid="hud-essence" data-fx-target="essence">
        {ESSENCE_GLYPH} {formatNumber(r.essence)}
      </span>
    </span>
  );
}
