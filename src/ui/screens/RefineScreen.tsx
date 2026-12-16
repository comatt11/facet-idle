import { useSignal } from '@preact/signals';
import { PRISM_FIRST_SCORE, PRISM_SCORE_PER_E, REFINE_SCORE_THRESHOLD } from '@facet/content';
import { REALM_TUNING, computeMods, formatNumber, isBossDepth } from '@facet/engine';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Panel } from '../components/Panel';
import { dispatch, pushToast } from '../dispatch';
import { haptic } from '../platform';
import { useStore } from '../store-context';
import { AUTOMATION_SWITCHES, AutomationPanel } from './AutomationPanel';

/** Depth a fresh run starts at with Deep Start (mirrors engine deepStartDepth). */
function deepStartDepth(bestDepth: number, share: number): number {
  let d = Math.floor(bestDepth * share);
  if (isBossDepth(d)) d -= 1;
  return Math.max(1, d);
}

/**
 * Goals > Prisms: Refine (score vs threshold, preview, confirm), permanent Prism
 * perks, and the automation switches those perks unlock.
 */
export function RefineScreen() {
  const store = useStore();
  const confirming = useSignal(false);
  const state = store.state.value;
  const score = store.derived.collectionScore.value;
  const can = store.derived.canRefine.value;
  const preview = store.derived.refinePreview.value;
  // Score at which a Refine would pay one more Prism than it does now. In a
  // realm, Prisms come from cycle score on the realm curve (engine refinePrisms).
  const gain = computeMods(state, store.content).prismGainMult;
  const inRealm = state.realm.current !== null;
  const cycle = store.derived.realm.value.cycleScore;
  const first = inRealm ? REALM_TUNING.cyclePrismFirstScore : PRISM_FIRST_SCORE;
  const perE = inRealm ? REALM_TUNING.cyclePrismScorePerE : PRISM_SCORE_PER_E;
  const curveScore = inRealm ? cycle : score;
  const earned = inRealm ? state.realm.cyclePrisms : state.prismsEarnedFromScore;
  const curveTotal = Math.floor(Math.exp((curveScore - first) / perE) * gain);
  const totalNow = Math.max(inRealm && cycle <= 0 ? 0 : curveTotal, earned);
  const nextPrismScore = Math.ceil(first + perE * Math.log((totalNow + 1) / gain));
  const progress = inRealm
    ? Math.min(1, curveScore / nextPrismScore)
    : Math.min(1, score / Math.max(REFINE_SCORE_THRESHOLD, nextPrismScore));
  // A Refine that pays no Prisms only throws the run away: the button waits for the first one.
  const canPay = can && preview > 0;
  const prisms = state.currencies.prisms;

  const doRefine = () => {
    confirming.value = false;
    const result = dispatch(() => store.actions.refine());
    if (!result) return;
    void haptic('success');
    pushToast(
      `Refined: +${formatNumber(result.prisms)} ${result.prisms === 1 ? 'Prism' : 'Prisms'}, +${result.keys} ${result.keys === 1 ? 'Key' : 'Keys'}`,
    );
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
              {formatNumber(score)}
              {score < REFINE_SCORE_THRESHOLD && ` / ${formatNumber(REFINE_SCORE_THRESHOLD)}`}
            </dd>
          </div>
          {inRealm && (
            <div>
              <dt>Cycle score</dt>
              <dd data-testid="refine-cycle-score">{formatNumber(cycle)}</dd>
            </div>
          )}
          <div>
            <dt>Prisms on Refine</dt>
            <dd data-testid="refine-preview">{formatNumber(preview)}</dd>
          </div>
          <div>
            <dt>
              {totalNow > 0 ? 'Next Prism at' : 'First payout at'}{' '}
              {inRealm ? 'cycle score' : 'score'}
            </dt>
            <dd data-testid="refine-next">{formatNumber(nextPrismScore)}</dd>
          </div>
        </dl>
        <p class="muted">
          Resets Dust, Shards, turrets and the three Shard trees. Keeps the collection, stars, Keys,
          Prisms and pity.{' '}
          {inRealm
            ? `Prisms = floor(e^((cycle score - ${first}) / ${perE})) minus Prisms already earned this cycle, plus 1 Key. Cycle score counts this realm's gems since the Attune.`
            : `Prisms = floor(e^((score - ${first}) / ${perE})) minus Prisms already earned, plus 1 Key.`}
        </p>
        <button
          type="button"
          class={`btn btn--block ${canPay ? '' : 'btn--dim'}`}
          disabled={!canPay}
          onClick={() => (confirming.value = true)}
          data-testid="refine-open"
        >
          {canPay
            ? `Refine for ${formatNumber(preview)} Prism${preview === 1 ? '' : 's'}`
            : can
              ? `Refine at ${formatNumber(nextPrismScore)} ${inRealm ? 'cycle score' : 'score'}`
              : `Refine at ${formatNumber(REFINE_SCORE_THRESHOLD)} score`}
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
          const sw = AUTOMATION_SWITCHES.find((a) => a.perk === perk.id);
          const auto = state.settings.automation;
          const switchOn = sw ? auto[sw.key] : false;
          const e = perk.effect;
          const deep =
            e.kind === 'deepStart' && level > 0
              ? deepStartDepth(
                  state.records.bestDepth,
                  e.depthShareByLevel[Math.min(level, e.depthShareByLevel.length) - 1] ?? 0,
                )
              : 0;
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
                {deep > 1 && (
                  <div class="row__desc" data-testid="deep-start-depth">
                    Next run starts at depth {deep}.
                  </div>
                )}
              </div>
              {sw && maxed ? (
                <button
                  type="button"
                  class={`btn btn--sm ${switchOn ? '' : 'btn--dim'}`}
                  aria-pressed={switchOn}
                  aria-label={`${perk.name} ${switchOn ? 'on' : 'off'}`}
                  onClick={() =>
                    dispatch(() =>
                      store.actions.updateSettings({
                        automation: { ...auto, [sw.key]: !switchOn },
                      }),
                    )
                  }
                  data-testid={`perk-switch-${perk.id}`}
                >
                  {switchOn ? 'ON' : 'OFF'}
                </button>
              ) : (
                <button
                  type="button"
                  class={`btn btn--sm ${affordable && !maxed ? '' : 'btn--dim'}`}
                  disabled={maxed}
                  onClick={() => dispatch(() => store.actions.buyPrismPerk(perk.id))}
                  aria-label={`Buy ${perk.name}`}
                >
                  {maxed ? 'MAX' : `${formatNumber(perk.costPerLevel)} ◇`}
                </button>
              )}
            </div>
          );
        })}
      </Panel>

      <AutomationPanel />

      {confirming.value && (
        <ConfirmSheet
          title="Refine now?"
          confirmLabel={`Refine for ${formatNumber(preview)} ${preview === 1 ? 'Prism' : 'Prisms'}`}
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
