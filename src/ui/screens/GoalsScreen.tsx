import { formatDuration, formatNumber } from '@facet/engine';
import { CommissionsCard } from '../commissions';
import { Panel } from '../components/Panel';
import { goalsSegment } from '../nav';
import type { GoalsSegment } from '../screens';
import { GOALS_SEGMENTS } from '../screens';
import { useStore } from '../store-context';
import { RealmsPanel, useRealmSource } from '../realms';
import { TrophiesPanel } from '../trophies';
import { RefineScreen } from './RefineScreen';

const SEGMENT_LABELS: Record<GoalsSegment, string> = {
  goals: 'Goals',
  prisms: 'Prisms',
  realms: 'Realms',
};

/**
 * Goals tab: Goals (today's Commissions, Trophies and Renown, lifetime numbers),
 * Prisms (Refine, Prism perks, automation) and Realms (Attune; from 15 sets).
 */
export function GoalsScreen() {
  const store = useStore();
  const realm = useRealmSource().view.value;
  // Realms shows from REALMS_SEGMENT_FROM_SETS surface sets (or once unlocked).
  const segments = GOALS_SEGMENTS.filter((id) => id !== 'realms' || realm.segmentVisible);
  const seg = segments.includes(goalsSegment.value) ? goalsSegment.value : 'goals';
  const refineReady = store.derived.canRefine.value && store.derived.refinePreview.value >= 1;
  return (
    <div class="stack" data-testid="screen-goals">
      <div class="segmented" role="tablist" aria-label="Goals">
        {segments.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={seg === id}
            class="segmented__btn"
            onClick={() => (goalsSegment.value = id)}
            data-testid={`goals-seg-${id}`}
          >
            {SEGMENT_LABELS[id]}
            {id === 'prisms' && refineReady && (
              <span
                class="segmented__count segmented__count--dot"
                data-testid="prisms-ready"
                aria-label="Refine ready"
              />
            )}
            {id === 'realms' && realm.unlocked && realm.current === null && (
              <span
                class="segmented__count segmented__count--dot"
                data-testid="realms-ready"
                aria-label="Attune ready"
              />
            )}
          </button>
        ))}
      </div>
      {seg === 'goals' && (
        <>
          <CommissionsCard />
          <TrophiesPanel />
          <LifetimePanel />
        </>
      )}
      {seg === 'prisms' && <RefineScreen />}
      {seg === 'realms' && <RealmsPanel />}
    </div>
  );
}

function LifetimePanel() {
  const store = useStore();
  const { stats, refines, createdAt } = store.state.value;
  const rows: [string, string][] = [
    ['Dust earned', formatNumber(stats.totalDustEarned)],
    ['Shards earned', formatNumber(stats.totalShardsEarned)],
    ['Packs opened', formatNumber(stats.totalPacksOpened)],
    ['Taps', formatNumber(stats.totalTaps)],
    ['Refines', String(refines)],
    ['Play time', formatDuration(stats.playTimeS)],
    ['Started', createdAt ? new Date(createdAt).toLocaleDateString() : '—'],
  ];
  return (
    <Panel title="Lifetime" testId="lifetime-stats">
      <dl class="kv kv--list">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
