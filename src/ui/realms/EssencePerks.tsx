/** Essence perks (E5): one-time buys with Essence, never reset. */
import type { RealmView } from '@facet/engine';
import { Panel } from '../components/Panel';
import { pushToast } from '../dispatch';
import { haptic } from '../platform';
import { ESSENCE_GLYPH } from './realm-text';
import type { RealmSource } from './source';

export function EssencePerks({ src, v }: { src: RealmSource; v: RealmView }) {
  const owned = new Map(v.perks.map((p) => [p.id, p]));
  const buy = (id: string, name: string) => {
    if (!src.buyPerk(id)) return;
    void haptic('success');
    pushToast(`${name} unlocked`);
  };
  return (
    <Panel
      title="Essence perks"
      testId="essence-perks"
      aside={
        <span class="muted">
          {ESSENCE_GLYPH} {v.essence} Essence
        </span>
      }
    >
      <ul class="essence-perks">
        {src.content.essencePerks.map((def) => {
          const p = owned.get(def.id);
          const has = p?.owned ?? false;
          const can = p?.affordable ?? false;
          return (
            <li
              key={def.id}
              class={`essence-perk${has ? ' essence-perk--owned' : ''}`}
              data-testid={`essence-perk-${def.id}`}
            >
              <span class="essence-perk__text">
                <strong>{def.name}</strong>
                <span class="muted">{def.description}</span>
              </span>
              {has ? (
                <span class="essence-perk__owned">Owned</span>
              ) : (
                <button
                  type="button"
                  class={`btn btn--sm${can ? '' : ' btn--dim'}`}
                  disabled={!can}
                  onClick={() => buy(def.id, def.name)}
                  data-testid={`essence-buy-${def.id}`}
                  aria-label={`Buy ${def.name} for ${def.cost} Essence`}
                >
                  {ESSENCE_GLYPH} {def.cost}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
