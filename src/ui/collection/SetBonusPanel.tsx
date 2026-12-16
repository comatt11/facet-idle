import { SET_FRAGMENTS } from '@facet/content';
import '../boosters/boosters.css';
import type { SetProgress } from './collection-math';

export function SetBonusPanel({ sets }: { sets: SetProgress[] }) {
  const done = sets.filter((s) => s.complete).length;
  return (
    <section class="set-panel" aria-labelledby="set-panel-title" data-testid="set-panel">
      <h2 id="set-panel-title" class="section-title">
        Set bonuses{' '}
        <span class="muted">
          {done}/{sets.length}
        </span>
      </h2>
      {sets.length === 0 && <p class="muted">No sets defined.</p>}
      <ul class="set-list">
        {sets.map(({ set, owned, total, complete }) => (
          <li
            key={set.id}
            class={`set-row${complete ? ' set-row--complete' : ''}`}
            data-set-id={set.id}
            data-complete={complete ? 'true' : 'false'}
          >
            <div class="set-row__text">
              <span class="set-row__name">
                {complete && <span aria-hidden="true">✓ </span>}
                {set.name}
              </span>
              <span class="set-row__desc">{set.description}</span>
              <span class="set-row__booster" data-testid="set-booster">
                {complete ? '✓ ' : ''}+{SET_FRAGMENTS[set.condition.kind]} booster{' '}
                {SET_FRAGMENTS[set.condition.kind] === 1 ? 'fragment' : 'fragments'}
              </span>
            </div>
            <div class="set-row__progress">
              <span class="set-row__count">
                {owned}/{total}
              </span>
              <progress value={owned} max={total} aria-label={`${set.name} progress`} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
