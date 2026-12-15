/**
 * Power panel rows for realms (E5): the attuned realm's rule, Sigils, and the
 * paired surface family's mastery in realm layers. Rule effects are damage, not
 * Dust/s factors, so these rows sit under the income rows and do not multiply
 * into the total. Nothing renders on the surface without Sigils.
 */
import type { Content } from '@facet/content';
import { PAIRED_MASTERY_DAMAGE, REALM_FAMILY, SIGIL_STRENGTH } from '@facet/content';
import type { GameState } from '@facet/engine';
import { familyMasteryOf } from '@facet/engine';
import type { NavTarget } from '../screens';
import { cap, familyName, realmDef } from './realm-text';
import { useOptionalRealmSource } from './source';

export interface RealmPowerRow {
  id: 'realmRule' | 'sigils' | 'pairedMastery';
  label: string;
  detail: string;
  value: string;
}

/** Rows in display order. Pure for tests. */
export function realmPowerRows(s: GameState, content: Content): RealmPowerRow[] {
  const rows: RealmPowerRow[] = [];
  const r = s.realm;
  const def = r.current ? realmDef(content, r.current) : undefined;
  if (def) {
    rows.push({
      id: 'realmRule',
      label: `Realm rule: ${def.ruleName}`,
      detail: `${def.name} realm, full strength`,
      value: '100%',
    });
    const m = familyMasteryOf(s.collection, content)[def.pairedFamily];
    rows.push({
      id: 'pairedMastery',
      label: 'Paired mastery',
      detail: `${cap(def.pairedFamily)} mastery in ${familyName(REALM_FAMILY[def.id])} layers`,
      value: `+${Math.round(m * PAIRED_MASTERY_DAMAGE * 100)}%`,
    });
  }
  const sigils = r.sigils.filter((id) => id !== r.current);
  if (r.sigils.length > 0) {
    const names = sigils.map((id) => realmDef(content, id)?.ruleName ?? cap(id));
    rows.push({
      id: 'sigils',
      label: 'Sigils',
      detail:
        names.length > 0
          ? `${names.join(', ')} at ${Math.round(SIGIL_STRENGTH * 100)}%`
          : 'This realm is already at full strength',
      value: `${r.sigils.length}/${content.realms.length}`,
    });
  }
  return rows;
}

const ROUTE: NavTarget = { screen: 'goals', segment: 'realms' };

export function RealmPowerRows({ onNavigate }: { onNavigate?: (to: NavTarget) => void }) {
  const src = useOptionalRealmSource();
  if (!src) return null;
  const rows = realmPowerRows(src.state.value, src.content);
  if (rows.length === 0) return null;
  return (
    <ul class="power__rows power__rows--realm" data-testid="power-realm">
      {rows.map((r) => {
        const body = (
          <>
            <span class="power__text">
              <span class="power__label">{r.label}</span>
              <span class="power__detail">{r.detail}</span>
            </span>
            <span class="power__value">{r.value}</span>
            {onNavigate && (
              <span class="power__go" aria-hidden="true">
                ›
              </span>
            )}
          </>
        );
        return (
          <li key={r.id} class="power__row" data-factor={r.id}>
            {onNavigate ? (
              <button
                type="button"
                class="power__line power__line--link"
                onClick={() => onNavigate(ROUTE)}
                data-testid={`power-${r.id}`}
              >
                {body}
              </button>
            ) : (
              <div class="power__line" data-testid={`power-${r.id}`}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
