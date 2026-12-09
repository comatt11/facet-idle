import { useSignal } from '@preact/signals';
import { PRISM_FIRST_SCORE, PRISM_SCORE_PER_E, REFINE_SCORE_THRESHOLD } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Panel } from '../components/Panel';
import { dispatch, pushToast } from '../dispatch';
import { haptic } from '../platform';
import { useStore } from '../store-context';

/** Prestige screen: score vs threshold, preview, confirm, then permanent Prism perks. */
export function RefineScreen() {
  const store = useStore();
  const confirming = useSignal(false);
  const state = store.state.value;
  const score = store.derived.collectionScore.value;
  const can = store.derived.canRefine.value;
  const preview = store.derived.refinePreview.value;
  const progress = Math.min(1, score / REFINE_SCORE_THRESHOLD);
  const prisms = state.currencies.prisms;

  const doRefine = () => {
    confirming.value = false;
    const result = dispatch(() => store.actions.refine());
    if (!result) return;
    void haptic('success');
    pushToast(`Refined: +${formatNumber(result.prisms)} Prisms, +${result.keys} Key`);
  };

  return (
    <div class="stack" data-testid="screen-refine">
      <Panel title="Refine" aside={<span class="muted">{state.refines} done</span>}>
        <div class="meter" aria-hidden="true">
          <div class="meter__fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
        <dl class="kv kv--list">
          <div>
            <dt>Collection score</dt>
            <dd data-testid="refine-score">
              {formatNumber(score)} / {formatNumber(REFINE_SCORE_THRESHOLD)}
            </dd>
          </div>
          <div>
            <dt>Prisms on Refine</dt>
            <dd data-testid="refine-preview">{formatNumber(preview)}</dd>
          </div>
        </dl>
        <p class="muted">
          Resets Dust, Shards, turrets and the three Shard trees. Keeps the collection, stars, Keys,
          Prisms and pity. Prisms = floor(e^((score - {PRISM_FIRST_SCORE}) / {PRISM_SCORE_PER_E}))
          minus Prisms already earned, plus 1 Key.
        </p>
        <button
          type="button"
          class={`btn btn--block ${can ? '' : 'btn--dim'}`}
          disabled={!can}
          onClick={() => (confirming.value = true)}
          data-testid="refine-open"
        >
          {can ? 'Refine' : `Refine at ${formatNumber(REFINE_SCORE_THRESHOLD)} score`}
        </button>
      </Panel>

      <Panel
        title="Prism perks"
        aside={<span data-testid="refine-prisms">{formatNumber(prisms)} ◇</span>}
      >
        {store.content.prismPerks.length === 0 && <p class="muted">No perks in the catalog yet.</p>}
        {store.content.prismPerks.map((perk) => {
          const level = state.prismPerks[perk.id] ?? 0;
          const maxed = level >= perk.maxLevel;
          const affordable = prisms >= perk.costPerLevel;
          return (
            <div key={perk.id} class="row" data-testid={`perk-${perk.id}`}>
              <div class="row__main">
                <div class="row__title">
                  {perk.name}
                  <span class="row__level">
                    {level}/{perk.maxLevel}
                  </span>
                </div>
                <div class="row__desc">{perk.description}</div>
              </div>
              <button
                type="button"
                class={`btn btn--sm ${affordable && !maxed ? '' : 'btn--dim'}`}
                disabled={maxed}
                onClick={() => dispatch(() => store.actions.buyPrismPerk(perk.id))}
                aria-label={`Buy ${perk.name}`}
              >
                {maxed ? 'MAX' : `${formatNumber(perk.costPerLevel)} ◇`}
              </button>
            </div>
          );
        })}
      </Panel>

      {confirming.value && (
        <ConfirmSheet
          title="Refine now?"
          confirmLabel={`Refine for ${formatNumber(preview)} Prisms`}
          onConfirm={doRefine}
          onCancel={() => (confirming.value = false)}
        >
          <p>
            You lose {formatNumber(state.currencies.dust)} Dust,{' '}
            {formatNumber(state.currencies.shards)} Shards, {state.run.mines} turrets and every
            Shard upgrade this run.
          </p>
          <p>You keep all {store.derived.uniqueGems.value} gems, their stars, Keys and Prisms.</p>
        </ConfirmSheet>
      )}
    </div>
  );
}
