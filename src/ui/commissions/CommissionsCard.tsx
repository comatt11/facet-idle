/**
 * Commissions checklist (expansion plan feature 9): three jobs a day, a stamp
 * per finished job, a crate when all three are paid. Days are counted, not
 * streaked, so the footer never threatens a loss.
 */
import { COMMISSION_TUNING } from '@facet/content';
import type { CommissionDef, Content } from '@facet/content';
import type { CommissionsState, GameState } from '@facet/engine';
import { commissionTier } from '@facet/engine';
import { Pack as PackArt } from '../art';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { useStore } from '../store-context';
import './commissions.css';

export interface CommissionRow {
  slot: number;
  def: CommissionDef;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export function commissionRows(c: CommissionsState, content: Content): CommissionRow[] {
  const rows: CommissionRow[] = [];
  c.slots.forEach((x, slot) => {
    const def = content.commissions.find((d) => d.id === x.id);
    if (!def) return;
    rows.push({
      slot,
      def,
      progress: Math.min(x.progress, def.goal),
      done: x.progress >= def.goal,
      claimed: x.claimed,
    });
  });
  return rows;
}

/** Something on the card can be claimed right now (nav badge). */
export function commissionsReady(state: GameState, content: Content): boolean {
  const c = state.commissions;
  if (c.slots.length > 0 && c.slots.every((x) => x.claimed)) return !c.crateClaimed;
  return commissionRows(c, content).some((r) => r.done && !r.claimed);
}

const tierName = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function CommissionsCard() {
  const store = useStore();
  const state = store.state.value;
  const c = state.commissions;
  const rows = commissionRows(c, store.content);
  if (rows.length === 0) return null;
  const tier = tierName(commissionTier(state, store.content));
  const allClaimed = c.slots.every((x) => x.claimed);
  const crateReady = allClaimed && !c.crateClaimed;
  const every = COMMISSION_TUNING.keyEveryDays;
  const toKey = every - (c.daysPlayed % every);

  return (
    <Panel
      title="Commissions"
      aside={<span data-testid="commissions-day">Day {c.daysPlayed}</span>}
      testId="commissions"
    >
      <ul class="commissions">
        {rows.map((r) => (
          <li
            key={r.def.id}
            class={`commission${r.done ? ' is-done' : ''}${r.claimed ? ' is-claimed' : ''}`}
            data-testid={`commission-${r.slot}`}
          >
            <div class="commission__main">
              <div class="commission__name">{r.def.name}</div>
              <div class="commission__desc">{r.def.description}</div>
              <div
                class="commission__bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={r.def.goal}
                aria-valuenow={r.progress}
                aria-label={`${r.def.name} progress`}
              >
                <span style={{ width: `${(100 * r.progress) / r.def.goal}%` }} />
              </div>
            </div>
            {r.claimed ? (
              <span class="commission__stamp" aria-label="Paid">
                PAID
              </span>
            ) : r.done ? (
              <button
                type="button"
                class="btn btn--sm btn--pulse"
                onClick={() => dispatch(() => store.actions.claimCommission(r.slot))}
                data-testid={`commission-claim-${r.slot}`}
              >
                Claim
              </button>
            ) : (
              <span class="commission__count">
                {r.progress}/{r.def.goal}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div class={`commission-crate${crateReady ? ' is-ready' : ''}`}>
        <span class="commission-crate__icon" aria-hidden="true">
          <PackArt
            tier={commissionTier(state, store.content)}
            width={32}
            class="commission-crate__art"
          />
        </span>
        <div class="commission-crate__text">
          {c.crateClaimed
            ? 'Crate opened. New jobs tomorrow.'
            : crateReady
              ? 'Crate ready: a pack and a Jeweler’s Choice.'
              : `Each job pays ${/^[AEIOU]/.test(tier) ? 'an' : 'a'} ${tier} pack. All three open a crate.`}
        </div>
        {crateReady && (
          <button
            type="button"
            class="btn btn--sm btn--pulse"
            onClick={() => dispatch(() => store.actions.claimCommissionCrate())}
            data-testid="commission-crate"
          >
            Open
          </button>
        )}
      </div>
      <p class="commission-foot muted" data-testid="commissions-foot">
        {toKey === every
          ? `Day ${c.daysPlayed} paid a Key.`
          : `Key in ${toKey} more ${toKey === 1 ? 'day' : 'days'} played.`}{' '}
        Skipped days cost nothing.
      </p>
    </Panel>
  );
}
