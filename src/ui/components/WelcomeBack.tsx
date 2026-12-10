/**
 * Welcome-back modal: time away, Dust earned, offline-opened packs as a grid
 * sorted by rarity, and one Collect button. The only place offline earnings land.
 */
import type { OfflineResult, RevealedCard } from '@facet/engine';
import { RARITIES } from '@facet/content';
import { formatDuration, formatNumber } from '@facet/engine';
import { ColossusAway } from '../colossus/ColossusAway';
import { HaulCart } from '../commissions/HaulCart';
import { useStore } from '../store-context';

export interface WelcomeBackProps {
  result: OfflineResult;
  onCollect: () => void;
  /** Collect, then go straight into the reveal (shown when the Return Haul has packs). */
  onOpenNow?: () => void;
}

export function WelcomeBack({ result, onCollect, onOpenNow }: WelcomeBackProps) {
  const content = useStore().content;
  const rarityOf = new Map(content.gems.map((g) => [g.id, g.rarity]));
  const nameOf = new Map(content.gems.map((g) => [g.id, g.name]));
  const cards: RevealedCard[] = result.opened
    .flatMap((o) => o.cards)
    .sort(
      (a, b) =>
        RARITIES.indexOf(rarityOf.get(b.gemId) ?? 'common') -
        RARITIES.indexOf(rarityOf.get(a.gemId) ?? 'common'),
    );
  const capped = result.awayS > result.elapsedS + 1;

  return (
    <div class="modal-backdrop" role="presentation">
      <div
        class="modal welcome-back"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-title"
        data-testid="welcome-back"
      >
        <h2 id="wb-title">Welcome back</h2>
        <p class="welcome-back__away">
          Away for <strong>{formatDuration(result.awayS)}</strong>
          {capped && (
            <span class="welcome-back__cap"> (credited {formatDuration(result.elapsedS)})</span>
          )}
        </p>
        <p class="welcome-back__dust">
          <span class="welcome-back__value" data-testid="welcome-back-dust">
            {formatNumber(result.dust)}
          </span>
          <span class="welcome-back__label">Dust</span>
        </p>
        <ColossusAway result={result} />
        <HaulCart packs={result.haul} />
        {cards.length > 0 && (
          <>
            <p class="welcome-back__packs">
              Auto-Opener opened {result.opened.length}{' '}
              {result.opened.length === 1 ? 'pack' : 'packs'}
            </p>
            <ul class="welcome-back__grid" data-testid="welcome-back-grid">
              {cards.map((c, i) => (
                <li
                  key={`${c.gemId}-${i}`}
                  class={`welcome-back__card rarity-${rarityOf.get(c.gemId) ?? 'common'}${c.isNew ? ' is-new' : ''}`}
                  title={nameOf.get(c.gemId) ?? c.gemId}
                >
                  <span class="welcome-back__gem">{nameOf.get(c.gemId) ?? c.gemId}</span>
                  {c.isNew && <span class="welcome-back__badge">NEW</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <div class="welcome-back__actions">
          <button
            class={`btn ${onOpenNow && result.haul.length > 0 ? 'btn--ghost' : 'btn--primary'} welcome-back__collect`}
            onClick={onCollect}
            autofocus
          >
            Collect
          </button>
          {onOpenNow && result.haul.length > 0 && (
            <button
              class="btn btn--primary welcome-back__open"
              onClick={onOpenNow}
              data-testid="welcome-back-open"
            >
              Open now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
