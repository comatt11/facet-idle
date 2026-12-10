/** Welcome-back line: what the Colossus took while away (and whether it fell). */
import type { OfflineResult } from '@facet/engine';
import { formatNumber } from '@facet/engine';
import { useStore } from '../store-context';
import './colossus.css';

export function ColossusAway({ result }: { result: OfflineResult }) {
  const store = useStore();
  if (!(result.colossusDamage > 0)) return null;
  const view = store.derived.colossus.value;
  return (
    <p class="welcome-back__colossus" data-testid="welcome-back-colossus">
      {view.active
        ? `Colossus took ${formatNumber(result.colossusDamage)} damage (${Math.round(view.hpFraction * 100)}% left)`
        : `Colossus felled while away: Relic pack queued`}
    </p>
  );
}
