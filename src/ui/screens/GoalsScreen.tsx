import { formatDuration, formatNumber } from '@facet/engine';
import { CommissionsCard } from '../commissions';
import { Panel } from '../components/Panel';
import { useStore } from '../store-context';
import { TrophiesPanel } from '../trophies';

/** Goals tab: today's Commissions, Trophies and Renown, lifetime numbers. */
export function GoalsScreen() {
  return (
    <div class="stack" data-testid="screen-goals">
      <CommissionsCard />
      <TrophiesPanel />
      <LifetimePanel />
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
