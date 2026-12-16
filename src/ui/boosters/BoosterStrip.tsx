import { BOOSTER_RARITY_NAMES, boosterEffectDef } from '@facet/content';
import { completedSets, fragmentStatus } from '@facet/engine';
import { useOptionalStore } from '../store-context';
import { BoosterGlyph } from './BoosterCard';
import { boosterGroups, forgeRequested, RARITY_COLOR } from './boosters';
import { FragmentMeter } from './FragmentMeter';
import './boosters.css';

/**
 * Power panel row body: the fragment meter, a Form button while a booster waits,
 * and owned boosters grouped by effect with their combined value.
 */
export function BoosterStrip() {
  const store = useOptionalStore();
  if (!store) return null;
  const s = store.state.value;
  const status = fragmentStatus(s, store.content, completedSets(s, store.content));
  const groups = boosterGroups(s.boosters.owned);
  return (
    <span class="booster-strip" data-testid="booster-strip">
      <span class="booster-strip__top">
        <FragmentMeter status={status} />
        {s.boosters.offer && (
          <button
            type="button"
            class="btn btn--sm btn--pulse booster-strip__form"
            data-testid="booster-form"
            onClick={(e) => {
              e.stopPropagation();
              forgeRequested.value = true;
            }}
          >
            Form booster
          </button>
        )}
      </span>
      {groups.length > 0 && (
        <span class="booster-strip__chips">
          {groups.map((g) => {
            const def = boosterEffectDef(g.effect);
            return (
              <span
                key={g.effect}
                class="booster-chip"
                data-testid="booster-mini"
                data-effect={g.effect}
                style={{ '--booster-color': def.color, '--rarity-color': RARITY_COLOR[g.best] }}
                title={`${def.name} x${g.count} (best ${BOOSTER_RARITY_NAMES[g.best]}): ${g.total}`}
              >
                <BoosterGlyph effect={g.effect} class="booster-chip__glyph" />
                <span class="booster-chip__name">{def.name}</span>
                <span class="booster-chip__total">{g.total}</span>
                {g.count > 1 && <span class="booster-chip__count">{g.count}</span>}
              </span>
            );
          })}
        </span>
      )}
    </span>
  );
}
