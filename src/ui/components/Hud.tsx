import { formatNumber } from '@facet/engine';
import { useStore } from '../store-context';

const ITEMS = [
  ['dust', 'Dust'],
  ['shards', 'Shards'],
  ['keys', 'Keys'],
  ['prisms', 'Prisms'],
] as const;

/** Top bar: four currencies in one row, income per second under it. */
export function Hud() {
  const store = useStore();
  const c = store.state.value.currencies;
  const income = store.derived.incomePerSecond.value;
  return (
    <header class="hud" data-testid="hud">
      <div class="hud__row">
        {ITEMS.map(([key, label]) => (
          <div key={key} class="hud__item" data-testid={`hud-${key}`}>
            <span class="hud__label">{label}</span>
            <span class="hud__value">{formatNumber(c[key])}</span>
          </div>
        ))}
      </div>
      <div class="hud__income" data-testid="hud-income">
        {formatNumber(income)} Dust/s
      </div>
    </header>
  );
}
