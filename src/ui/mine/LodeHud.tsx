/**
 * Lode HUD: depth badge, HP bar (with a trailing damage bar), the current
 * trait, the boss timer, the family layer with its mastery bonus, the
 * next-three preview and the boss panel.
 */
import { useEffect, useRef } from 'preact/hooks';
import type { Content, LodeTraitId } from '@facet/content';
import { LODE_TUNING } from '@facet/content';
import { formatDuration, formatNumber, isBossDepth } from '@facet/engine';
import { pop } from '../fx';
import { formatLong } from '../colossus/look';
import { TRAIT_STYLE, familyLook } from './lode-look';
import type { LodeSource } from './lode-source';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "+124%" for a x2.24 multiplier. */
const bonusPct = (mult: number): string => `+${Math.round((mult - 1) * 100)}%`;

const clock = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export function LodeHud({ source, content }: { source: LodeSource; content: Content }) {
  const lode = source.lode.value;
  const view = source.view.value;
  const depthRef = useRef<HTMLSpanElement>(null);
  const lastDepth = useRef(lode.depth);
  useEffect(() => {
    if (lode.depth !== lastDepth.current) pop(depthRef.current, 1.4);
    lastDepth.current = lode.depth;
  }, [lode.depth]);
  const boss = lode.boss;
  const trait = content.lodeTraits.find((t) => t.id === lode.trait);
  const style = TRAIT_STYLE[lode.trait];
  const f = view.hpFraction;
  // A new lode resets the bars without animating up from empty.
  const key = `${lode.depth}-${boss ? 'b' : lode.farming ? 'f' : 'n'}-${lode.maxHp}`;
  return (
    <span class={`lode-hud${boss ? ' lode-hud--boss' : ''}`} data-testid="lode-hud">
      <span class="lode-hud__depth" ref={depthRef} data-testid="lode-depth">
        <small>{boss ? 'Boss' : 'Depth'}</small>
        <b>{lode.depth}</b>
      </span>
      <span class="lode-hud__main">
        <span
          key={key}
          class="hp"
          data-testid="lode-hp"
          data-frac={f.toFixed(3)}
          role="meter"
          aria-label="Gem HP"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(f * 100)}
        >
          <span class="hp__trail" style={{ transform: `scaleX(${f})` }} />
          <span class="hp__fill" style={{ transform: `scaleX(${f})` }} />
          <span class="hp__text">
            {formatNumber(lode.hp)} / {formatNumber(lode.maxHp)}
          </span>
        </span>
        <span class="lode-hud__meta">
          {boss ? (
            <span
              class={`lode-hud__timer${boss.timeLeftS <= 10 ? ' lode-hud__timer--low' : ''}`}
              data-testid="boss-timer"
            >
              {clock(boss.timeLeftS)}
            </span>
          ) : view.boss ? (
            <span class="trait-chip" style={{ '--trait': '#ff3b5c' }} data-testid="lode-trait">
              <span aria-hidden="true">♛</span> Boss waiting
            </span>
          ) : (
            <span class="trait-chip" style={{ '--trait': style.color }} data-testid="lode-trait">
              <span aria-hidden="true">{style.icon}</span> {trait?.name ?? style.short}
              {lode.farming && <span class="muted"> · farm</span>}
            </span>
          )}
          <span class="muted lode-hud__eta">
            {boss
              ? 'Tap the weak point for big hits'
              : Number.isFinite(view.secondsToBreak)
                ? `breaks in ${formatDuration(Math.ceil(view.secondsToBreak))}`
                : ''}
          </span>
        </span>
        <span
          class="lode-hud__layer"
          style={{ '--fam': familyLook(content, view.family)?.[0] ?? 'currentColor' }}
          data-testid="lode-layer"
          data-family={view.family}
        >
          <span class="lode-hud__layer-dot" aria-hidden="true" />
          <b>{cap(view.family)} layer</b>
          <span class="muted lode-hud__layer-text">
            {view.mastery > 0
              ? `${bonusPct(view.masteryMult)} damage`
              : `${cap(view.family)} gems add damage`}
          </span>
        </span>
      </span>
    </span>
  );
}

/** Next three lodes, nearest first. A boss depth inside the window shows as a boss. */
export function LodePreview({ source }: { source: LodeSource }) {
  const lode = source.lode.value;
  const items: { depth: number; trait: LodeTraitId | 'boss' }[] = [];
  let j = 0;
  for (let k = 1; k <= LODE_TUNING.previewCount; k++) {
    const d = lode.depth + k;
    if (isBossDepth(d)) items.push({ depth: d, trait: 'boss' });
    else items.push({ depth: d, trait: lode.upcoming[j++] ?? 'plain' });
  }
  return (
    <span class="lode-preview" data-testid="lode-preview" aria-label="Next lodes">
      <span class="lode-preview__label">Next</span>
      {items.map((it) =>
        it.trait === 'boss' ? (
          <span key={it.depth} class="trait-chip trait-chip--boss" style={{ '--trait': '#ff3b5c' }}>
            <span aria-hidden="true">♛</span> Boss
          </span>
        ) : (
          <span
            key={it.depth}
            class="trait-chip"
            style={{ '--trait': TRAIT_STYLE[it.trait].color }}
            data-trait={it.trait}
          >
            <span aria-hidden="true">{TRAIT_STYLE[it.trait].icon}</span>{' '}
            {TRAIT_STYLE[it.trait].short}
          </span>
        ),
      )}
    </span>
  );
}

/** At a boss depth with no fight running: challenge it. Nothing is lost on a fail. */
export function BossPanel({
  source,
  onChallenge,
}: {
  source: LodeSource;
  onChallenge: () => void;
}) {
  const view = source.view.value;
  const b = view.boss;
  if (!b || b.fighting) return null;
  const hint = b.projectedWin
    ? 'Idle damage wins now.'
    : Number.isFinite(b.readyInS) && b.readyInS > 0
      ? `Idle damage wins in about ${formatLong(b.readyInS)}. Tap the weak point to win sooner.`
      : 'Tap the weak point during the fight to win it.';
  return (
    <div class="boss-panel" data-testid="boss-panel">
      <div class="boss-panel__text">
        <b>Boss · depth {view.depth}</b>
        <span class="muted">
          {hint} {LODE_TUNING.bossDurationS} s fight, drops a pack of {cap(view.family)} gems.
        </span>
      </div>
      <button
        type="button"
        class="btn boss-panel__go"
        onClick={onChallenge}
        data-testid="boss-challenge"
      >
        Challenge
      </button>
    </div>
  );
}
