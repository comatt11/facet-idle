import { claimableTrophies, formatDuration, formatNumber } from '@facet/engine';
import { CommissionsCard } from '../commissions';
import type { Route } from '../components/TabBar';
import { Panel } from '../components/Panel';
import { useStore } from '../store-context';
import { useRadiantReady } from '../workshop';
import { TrophiesPanel } from '../trophies';

const LINKS: { route: Route; label: string; blurb: string }[] = [
  { route: 'refine', label: 'Refine', blurb: 'Prestige for Prisms and permanent perks' },
  { route: 'workshop', label: 'Workshop', blurb: 'Craft missing gems, make 5★ gems Radiant' },
  { route: 'stats', label: 'Trophies', blurb: 'Trophies, Renown and lifetime numbers' },
  { route: 'settings', label: 'Settings', blurb: 'Audio, motion, install, save' },
];

/** The fifth tab: a menu to the screens that do not earn a tab of their own. */
export function MoreScreen({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const store = useStore();
  const refineReady = store.derived.canRefine.value;
  const toClaim = claimableTrophies(store.state.value, store.content).length;
  const tracked = store.content.achievements.filter((a) => a.track !== undefined);
  const paid = new Set(store.state.value.trophiesClaimed);
  const claimed = tracked.filter((a) => paid.has(a.id)).length;
  const radiantReady = useRadiantReady();
  return (
    <div class="stack" data-testid="screen-more">
      <CommissionsCard />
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
              {l.route === 'workshop' && radiantReady > 0 && (
                <span class="pill" data-testid="more-workshop-ready">
                  {radiantReady} ready
                </span>
              )}
              {l.route === 'stats' && toClaim > 0 && (
                <span class="pill" data-testid="more-trophies-ready">
                  {toClaim} to claim
                </span>
              )}
              {l.route === 'stats' && (
                <span class="row__level" data-testid="more-trophies-count">
                  {claimed}/{tracked.length}
                </span>
              )}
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
    <div class="stack" data-testid="screen-stats">
      <TrophiesPanel />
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
