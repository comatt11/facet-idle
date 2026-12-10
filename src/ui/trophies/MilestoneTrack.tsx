/**
 * X3 milestone track: one node per 10 unique gems, shown at the top of the
 * Collection screen. Reached nodes glow and claim on tap (Shards; a Key at
 * 40/80/120; a Jeweler's Choice at 30/60/90).
 */
import type { GameStore } from '@facet/engine';
import {
  claimableMilestones,
  MILESTONE_GEMS_PER_STEP,
  milestoneReward,
  milestoneSteps,
} from '@facet/engine';
import { useEffect, useRef } from 'preact/hooks';
import { dispatch } from '../dispatch';
import { pop } from '../fx';
import { useStore } from '../store-context';
import { flyReward } from './fly';
import './trophies.css';

function claim(store: GameStore, step: number, el: Element): void {
  const ok = dispatch(() => {
    store.actions.claimMilestone(step);
    return true;
  });
  if (!ok) return;
  const r = milestoneReward(step);
  pop(el, 1.4);
  flyReward(el, 'shards', r.shards);
  if (r.keys > 0) flyReward(el, 'keys', r.keys);
}

export function MilestoneTrack() {
  const store = useStore();
  const state = store.state.value;
  const steps = milestoneSteps(store.content);
  const unique = Object.keys(state.collection).length;
  const ready = new Set(claimableMilestones(state, store.content));
  const claimed = new Set(state.milestonesClaimed);
  const scroller = useRef<HTMLOListElement>(null);

  // Keep the next node to act on in view.
  const focus =
    ready.size > 0
      ? Math.min(...ready)
      : Math.min(steps, Math.floor(unique / MILESTONE_GEMS_PER_STEP) + 1);
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-step="${focus}"]`);
    if (el && scroller.current)
      scroller.current.scrollLeft =
        el.offsetLeft - scroller.current.clientWidth / 2 + el.clientWidth / 2;
  }, [focus]);

  if (steps === 0) return null;
  return (
    <section class="milestones" data-testid="milestones" aria-label="Collection milestones">
      <div class="milestones__head">
        <h2 class="section-title">Milestones</h2>
        {ready.size > 0 && (
          <span class="pill" data-testid="milestones-ready">
            {ready.size} to claim
          </span>
        )}
      </div>
      <ol class="milestones__rail" ref={scroller}>
        {Array.from({ length: steps }, (_, i) => {
          const step = i + 1;
          const r = milestoneReward(step);
          const status = claimed.has(step) ? 'claimed' : ready.has(step) ? 'ready' : 'locked';
          const extra = r.choice ? 'Choice' : r.keys > 0 ? `+${r.keys} Key` : null;
          const label =
            status === 'ready'
              ? `Claim ${r.gems} gem milestone: +${r.shards} Shards${extra ? `, ${extra}` : ''}`
              : `${r.gems} gems: +${r.shards} Shards${extra ? `, ${extra}` : ''}${status === 'claimed' ? '. Claimed.' : ''}`;
          return (
            <li key={step} data-step={step}>
              <button
                type="button"
                class={`milestone milestone--${status} ${status === 'ready' ? 'btn--pulse' : ''} ${extra ? 'milestone--big' : ''}`}
                data-testid={`milestone-${step}`}
                data-status={status}
                aria-label={label}
                disabled={status !== 'ready'}
                onClick={(e) => claim(store, step, e.currentTarget)}
              >
                <span class="milestone__gems">{r.gems}</span>
                <span class="milestone__reward">
                  {status === 'claimed' ? '✓' : (extra ?? `+${r.shards}`)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
