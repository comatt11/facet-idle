import { achievementProgress, formatDuration, formatNumber } from '@facet/engine';
import { CommissionsCard } from '../commissions';
import { rewardText } from '../components/Banners';
import type { Route } from '../components/TabBar';
import { Panel } from '../components/Panel';
import { useStore } from '../store-context';
import { useRadiantReady } from '../workshop';

const LINKS: { route: Route; label: string; blurb: string }[] = [
  { route: 'refine', label: 'Refine', blurb: 'Prestige for Prisms and permanent perks' },
  { route: 'workshop', label: 'Workshop', blurb: 'Craft missing gems, make 5★ gems Radiant' },
  { route: 'stats', label: 'Achievements', blurb: 'Goals, rewards and lifetime numbers' },
  { route: 'settings', label: 'Settings', blurb: 'Audio, motion, install, save' },
];

/** The fifth tab: a menu to the screens that do not earn a tab of their own. */
export function MoreScreen({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const store = useStore();
  const refineReady = store.derived.canRefine.value;
  const earned = store.state.value.achievements.length;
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
              {l.route === 'stats' && (
                <span class="row__level" data-testid="more-achievements-count">
                  {earned}/{store.content.achievements.length}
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
  const state = store.state.value;
  const { stats, refines, createdAt } = state;
  const have = new Set(state.achievements);
  // Earned last; among the rest, the closest to done first.
  const list = store.content.achievements
    .map((def) => {
      const p = achievementProgress(def.id, state, store.content) ?? { value: 0, goal: 1 };
      return { def, done: have.has(def.id), frac: p.goal > 0 ? p.value / p.goal : 0, p };
    })
    .sort((a, b) => Number(a.done) - Number(b.done) || b.frac - a.frac);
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
      <Panel
        title="Achievements"
        aside={
          <span data-testid="achievements-count">
            {have.size}/{store.content.achievements.length}
          </span>
        }
      >
        {list.map(({ def, done, frac, p }) => (
          <div
            key={def.id}
            class={`ach ${done ? 'ach--done' : ''}`}
            data-testid={`ach-${def.id}`}
            data-done={done ? 'true' : 'false'}
          >
            <span class="ach__name">{def.name}</span>
            <span class="ach__state">
              {done
                ? '✓ Done'
                : p.goal > 1
                  ? `${formatNumber(p.value)}/${formatNumber(p.goal)}`
                  : ''}
              {def.reward && !done && <div>{rewardText(def.reward)}</div>}
            </span>
            <span class="ach__desc">{def.description}</span>
            {!done && p.goal > 1 && (
              <div class="meter" aria-hidden="true">
                <div class="meter__fill" style={{ transform: `scaleX(${frac})` }} />
              </div>
            )}
          </div>
        ))}
      </Panel>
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
