import { formatDuration, formatNumber } from '@facet/engine';
import type { Route } from '../components/TabBar';
import { Panel } from '../components/Panel';
import { useStore } from '../store-context';

const LINKS: { route: Route; label: string; blurb: string }[] = [
  { route: 'refine', label: 'Refine', blurb: 'Prestige for Prisms and permanent perks' },
  { route: 'stats', label: 'Stats', blurb: 'Lifetime numbers' },
  { route: 'settings', label: 'Settings', blurb: 'Audio, motion, install, save' },
];

/** The fifth tab: a menu to the screens that do not earn a tab of their own. */
export function MoreScreen({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const store = useStore();
  const refineReady = store.derived.canRefine.value;
  return (
    <div class="stack" data-testid="screen-more">
      {LINKS.map((l) => (
        <button
          key={l.route}
          type="button"
          class="row row--link"
          onClick={() => onNavigate(l.route)}
          data-testid={`more-${l.route}`}
        >
          <div class="row__main">
            <div class="row__title">
              {l.label}
              {l.route === 'refine' && refineReady && <span class="pill">ready</span>}
            </div>
            <div class="row__desc">{l.blurb}</div>
          </div>
          <span class="row__chevron" aria-hidden="true">
            ›
          </span>
        </button>
      ))}
    </div>
  );
}

export function StatsScreen() {
  const { stats, refines, createdAt } = useStore().state.value;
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
    <div class="stack" data-testid="screen-stats">
      <Panel title="Stats">
        <dl class="kv kv--list">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}
