import { formatNumber } from '@facet/engine';
import { useEffect, useRef } from 'preact/hooks';
import { fxReducedMotion, pop } from '../fx';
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

/** Count-up length, ms; each later cell starts a beat after the one before. */
const TALLY_MS = 420;
const TALLY_STAGGER_MS = 70;

/**
 * A total that counts up from zero when the summary arrives and pops as it lands.
 * Renders the final value, so tests and reduced motion see it at once.
 */
function Tally({ value, order, testId }: { value: number; order: number; testId?: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0 || fxReducedMotion() || typeof requestAnimationFrame !== 'function')
      return;
    const write = (n: number) => {
      const t = el.firstChild;
      if (t && t.nodeType === 3) (t as Text).data = formatNumber(n);
    };
    const start = performance.now() + order * TALLY_STAGGER_MS;
    let raf = 0;
    write(0);
    const tick = (now: number) => {
      const u = Math.max(0, Math.min(1, (now - start) / TALLY_MS));
      write(Math.round(value * (1 - Math.pow(1 - u, 3))));
      if (u < 1) raf = requestAnimationFrame(tick);
      else pop(el, 1.1);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      write(value);
    };
  }, [value]);
  return (
    <dd ref={ref} data-testid={testId} data-hit={value > 0 ? '' : undefined}>
      {formatNumber(value)}
    </dd>
  );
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
          <Tally value={s.newGems} order={0} testId="summary-new" />
        </div>
        <div>
          <dt>Stars</dt>
          <Tally value={s.stars} order={1} testId="summary-stars" />
        </div>
        <div>
          <dt>Shards</dt>
          <Tally value={s.shards} order={2} testId="summary-shards" />
        </div>
        {s.keys > 0 && (
          <div>
            <dt>Keys</dt>
            <Tally value={s.keys} order={3} />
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
        Tap or swipe up for the next pack{rerollHint ? ' · tap a card to reroll it (1 ⚷)' : ''}
      </p>
    </div>
  );
}
