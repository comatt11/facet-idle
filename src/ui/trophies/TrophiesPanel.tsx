/**
 * X3 Trophies: Renown header, claim-all, the three closest trophies pinned,
 * then one card per track with its five medals. Lives on the Goals > Trophies
 * route (replaces the old achievements list).
 */
import type { AchievementDef, TrophyTrack } from '@facet/content';
import { TROPHY_TRACK_NAMES, TROPHY_TRACKS } from '@facet/content';
import type { GameStore } from '@facet/engine';
import { achievementProgress, claimableTrophies, formatNumber, RENOWN_CAP } from '@facet/engine';
import { rewardText } from '../components/Banners';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { pop } from '../fx';
import { trackInScope } from '../realms/scope';
import { useStore } from '../store-context';
import { flyReward } from './fly';
import './trophies.css';

type Status = 'locked' | 'ready' | 'claimed';

const statusOf = (def: AchievementDef, unlocked: Set<string>, paid: Set<string>): Status =>
  paid.has(def.id) ? 'claimed' : unlocked.has(def.id) ? 'ready' : 'locked';

function claim(store: GameStore, def: AchievementDef, el: Element | null): void {
  const ok = dispatch(() => {
    store.actions.claimTrophy(def.id);
    return true;
  });
  if (!ok) return;
  pop(el, 1.4);
  if (def.reward) flyReward(el, def.reward.currency, def.reward.amount);
}

export function TrophiesPanel() {
  const store = useStore();
  const state = store.state.value;
  const { content } = store;
  const unlocked = new Set(state.achievements);
  const paid = new Set(state.trophiesClaimed);
  const trophies = content.achievements.filter(
    (a) => a.track !== undefined && trackInScope(a.track, state),
  );
  const ready = claimableTrophies(state, content);
  const claimedCount = trophies.filter((a) => paid.has(a.id)).length;
  const renown = store.derived.renown.value;

  // The three locked trophies closest to done, at most one per track.
  const closest = TROPHY_TRACKS.map((track) => {
    const next = trophies.find(
      (a) => a.track === track && statusOf(a, unlocked, paid) === 'locked',
    );
    if (!next) return null;
    const p = achievementProgress(next.id, state, content);
    return p ? { def: next, p, frac: p.goal > 0 ? p.value / p.goal : 0 } : null;
  })
    .filter((x) => x !== null)
    .sort((a, b) => b.frac - a.frac)
    .slice(0, 3);

  const claimAll = (e: MouseEvent) => {
    const btn = e.currentTarget as Element;
    for (const id of ready) {
      const def = trophies.find((a) => a.id === id);
      if (def) claim(store, def, document.querySelector(`[data-testid="medal-${id}"]`) ?? btn);
    }
  };

  return (
    <Panel
      title="Trophies"
      testId="trophies"
      aside={
        <span data-testid="trophies-count">
          {claimedCount}/{trophies.length}
        </span>
      }
    >
      <div class="trophies__renown" data-testid="renown">
        <span class="trophies__renown-label">Renown</span>
        <span class="trophies__renown-value">+{Math.round(renown * 100)}% Dust</span>
        <span class="muted">+1% per trophy claimed, up to +{Math.round(RENOWN_CAP * 100)}%</span>
      </div>
      {ready.length > 0 && (
        <button
          type="button"
          class="btn btn--block btn--pulse"
          data-testid="claim-all"
          onClick={claimAll}
        >
          Claim {ready.length} {ready.length === 1 ? 'trophy' : 'trophies'}
        </button>
      )}

      {closest.length > 0 && (
        <div class="trophies__closest" data-testid="trophies-closest">
          <h3 class="trophies__sub">Closest</h3>
          {closest.map(({ def, p, frac }) => (
            <div key={def.id} class="trophy-near" data-testid={`near-${def.id}`}>
              <Medal def={def} status="locked" pinned />
              <div class="trophy-near__main">
                <div class="trophy-near__name">{def.name}</div>
                <div class="trophy-near__desc">{def.description}</div>
                <div class="meter" aria-hidden="true">
                  <div class="meter__fill" style={{ transform: `scaleX(${frac})` }} />
                </div>
              </div>
              <span class="trophy-near__count">
                {formatNumber(p.value)}/{formatNumber(p.goal)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div class="trophies__tracks">
        {/* A track with no trophies yet (Elemental Realms until E1) is not shown. */}
        {TROPHY_TRACKS.filter((t) => trophies.some((a) => a.track === t)).map((track) => (
          <TrackCard
            key={track}
            track={track}
            tiers={trophies.filter((a) => a.track === track)}
            unlocked={unlocked}
            paid={paid}
          />
        ))}
      </div>
    </Panel>
  );
}

function TrackCard({
  track,
  tiers,
  unlocked,
  paid,
}: {
  track: TrophyTrack;
  tiers: AchievementDef[];
  unlocked: Set<string>;
  paid: Set<string>;
}) {
  const store = useStore();
  const state = store.state.value;
  const next = tiers.find((a) => statusOf(a, unlocked, paid) === 'locked');
  const p = next ? achievementProgress(next.id, state, store.content) : null;
  return (
    <div class="trophy-track" data-testid={`track-${track}`}>
      <div class="trophy-track__head">
        <span class="trophy-track__name">{TROPHY_TRACK_NAMES[track]}</span>
        <span class="trophy-track__count">
          {p ? `${formatNumber(p.value)}/${formatNumber(p.goal)}` : 'Complete'}
        </span>
      </div>
      <div class="trophy-track__medals">
        {tiers.map((def) => {
          const status = statusOf(def, unlocked, paid);
          return (
            <Medal
              key={def.id}
              def={def}
              status={status}
              onClaim={status === 'ready' ? (el) => claim(store, def, el) : undefined}
            />
          );
        })}
      </div>
      {next && (
        <div class="trophy-track__next">
          <span>
            Next: <b>{next.name}</b> {next.description}
          </span>
          {next.reward && <span class="muted">{rewardText(next.reward)}</span>}
        </div>
      )}
      {p && (
        <div class="meter" aria-hidden="true">
          <div
            class="meter__fill"
            style={{ transform: `scaleX(${p.goal > 0 ? p.value / p.goal : 0})` }}
          />
        </div>
      )}
    </div>
  );
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

function Medal({
  def,
  status,
  onClaim,
  pinned = false,
}: {
  def: AchievementDef;
  status: Status;
  onClaim?: ((el: Element) => void) | undefined;
  /** A copy in the Closest list: no test id, hidden from screen readers. */
  pinned?: boolean;
}) {
  const tier = def.tier ?? 1;
  const label =
    status === 'ready'
      ? `Claim ${def.name}${def.reward ? `: ${rewardText(def.reward)}` : ''}`
      : `${def.name}: ${def.description}${status === 'claimed' ? ' Claimed.' : ''}`;
  return (
    <button
      type="button"
      class={`medal medal--t${tier} medal--${status} ${status === 'ready' ? 'btn--pulse' : ''}`}
      data-testid={pinned ? undefined : `medal-${def.id}`}
      aria-hidden={pinned ? 'true' : undefined}
      tabIndex={pinned ? -1 : undefined}
      data-status={status}
      aria-label={label}
      title={label}
      disabled={status !== 'ready'}
      onClick={(e) => onClaim?.(e.currentTarget)}
    >
      <span class="medal__face" aria-hidden="true">
        {status === 'claimed' ? '✓' : ROMAN[tier - 1]}
      </span>
      {status === 'ready' && def.reward && (
        <span class="medal__reward" aria-hidden="true">
          {def.reward.currency === 'shards'
            ? `+${formatNumber(def.reward.amount)}`
            : rewardText(def.reward)}
        </span>
      )}
    </button>
  );
}
