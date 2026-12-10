/**
 * Next-up strip (X6): one line under the HUD naming the best next goal from
 * derived.nextGoals. Tap to jump to its screen. Pulses once when its goal
 * becomes reachable. Shows a Frenzy timer on the right while Frenzy runs.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Goal, GoalKind } from '@facet/engine';
import { useStore } from '../store-context';
import type { Route } from './TabBar';
import './nextup.css';

const ICONS: Record<GoalKind, string> = {
  seam: '⛏',
  tierUnlock: '▣',
  bossReady: '⚔',
  setNearlyDone: '◈',
  wishlistCraft: '⚒',
  trophyClaim: '🏆',
  choicePending: '◆',
  commission: '✎',
  refine: '✦',
  hardpoint: '⌖',
  colossus: '⬢',
  socket: '◎',
  mark: '✚',
};

/** Where a goal's tap lands. Trophies live on Achievements, Commissions on the More screen. */
export const goalRoute = (g: Goal): Route =>
  g.kind === 'trophyClaim' ? 'stats' : g.kind === 'commission' ? 'more' : g.screen;

const goalKey = (g: Goal | undefined): string => (g ? `${g.kind}|${g.reachable}` : '');

export function NextUp({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const store = useStore();
  const top = store.derived.nextGoals.value[0];
  const frenzyS = store.state.value.glint.frenzyLeftS;
  const prev = useRef(goalKey(top));
  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    const key = goalKey(top);
    const was = prev.current;
    prev.current = key;
    if (top?.reachable && key !== was) setPulse((n) => n + 1);
  }, [goalKey(top)]);

  return (
    <div class="nextup" data-testid="nextup">
      {top ? (
        <button
          key={pulse}
          type="button"
          class={`nextup__goal ${top.reachable ? 'nextup__goal--ready' : ''} ${pulse > 0 ? 'nextup__goal--pulse' : ''}`}
          onClick={() => onNavigate(goalRoute(top))}
          data-testid="nextup-goal"
          data-kind={top.kind}
        >
          <span class="nextup__icon" aria-hidden="true">
            {ICONS[top.kind]}
          </span>
          <span class="nextup__label">{top.label}</span>
          {!top.reachable && (
            <span class="nextup__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(top.progress * 100)}%` }} />
            </span>
          )}
          <span class="nextup__go" aria-hidden="true">
            ›
          </span>
        </button>
      ) : (
        <span class="nextup__goal" />
      )}
      {frenzyS > 0 && (
        <span class="nextup__frenzy" data-testid="frenzy-pill">
          Frenzy x3 · {Math.ceil(frenzyS)}s
        </span>
      )}
    </div>
  );
}
