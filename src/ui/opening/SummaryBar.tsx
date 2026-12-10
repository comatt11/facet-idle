import { formatNumber } from '@facet/engine';
import type { RevealState } from './revealMachine';
import { summarize } from './revealMachine';

export interface SummaryBarProps {
  state: RevealState;
  onOpenNext?: () => void;
  onOpenTen?: () => void;
  onCollection?: () => void;
  canOpenNext: boolean;
  canOpenTen: boolean;
  /** Show the "tap a card to reroll it" hint. */
  rerollHint?: boolean;
}

export function SummaryBar({
  state,
  onOpenNext,
  onOpenTen,
  onCollection,
  canOpenNext,
  canOpenTen,
  rerollHint,
}: SummaryBarProps) {
  const s = summarize(state);
  return (
    <div class="summary" data-testid="summary">
      <dl class="summary__totals">
        <div>
          <dt>New</dt>
          <dd data-testid="summary-new">{s.newGems}</dd>
        </div>
        <div>
          <dt>Stars</dt>
          <dd data-testid="summary-stars">{s.stars}</dd>
        </div>
        <div>
          <dt>Shards</dt>
          <dd data-testid="summary-shards">{formatNumber(s.shards)}</dd>
        </div>
        {s.keys > 0 && (
          <div>
            <dt>Keys</dt>
            <dd>{s.keys}</dd>
          </div>
        )}
      </dl>
      <div class="summary__actions">
        <button
          type="button"
          class="btn"
          data-testid="open-next"
          disabled={!canOpenNext}
          onClick={onOpenNext}
        >
          Open next
        </button>
        <button
          type="button"
          class="btn btn--ghost"
          data-testid="open-ten"
          disabled={!canOpenTen}
          onClick={onOpenTen}
        >
          Open 10
        </button>
        {onCollection && (
          <button type="button" class="btn btn--ghost" onClick={onCollection}>
            Collection
          </button>
        )}
      </div>
      <p class="summary__hint">
        Swipe up for the next pack{rerollHint ? ' · tap a card to reroll it (1 ⚷)' : ''}
      </p>
    </div>
  );
}
