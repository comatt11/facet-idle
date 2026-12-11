import { formatNumber } from '@facet/engine';
import { TweenNumber } from '../fx';
import { RealmHudBadge } from '../realms/RealmHudBadge';
import { useStore } from '../store-context';

/** Currency glyphs used on price buttons across the game; the HUD labels teach them. */
export const CURRENCY_GLYPH = { dust: '◆', shards: '✦', keys: '⚷', prisms: '◇' } as const;

const ITEMS = [
  ['dust', 'Dust'],
  ['shards', 'Shards'],
  ['keys', 'Keys'],
  ['prisms', 'Prisms'],
] as const;

/**
 * Top bar: four currencies in one row, income per second under it. Values count
 * up and pop on jumps; each value is a collect-flight target (data-fx-target).
 * The gear on the right opens Settings.
 */
export function Hud({ onSettings }: { onSettings?: () => void } = {}) {
  const store = useStore();
  const c = store.state.value.currencies;
  const income = store.derived.incomePerSecond.value;
  return (
    <header class="hud" data-testid="hud">
      <div class="hud__row">
        {ITEMS.map(([key, label]) => (
          <div key={key} class="hud__item" data-testid={`hud-${key}`}>
            <span class="hud__label">
              <span class="hud__glyph" aria-hidden="true">
                {CURRENCY_GLYPH[key]}
              </span>{' '}
              {label}
            </span>
            <TweenNumber class="hud__value" value={c[key]} target={key} />
          </div>
        ))}
      </div>
      <div class="hud__income" data-testid="hud-income">
        {formatNumber(income)} Dust/s
        <RealmHudBadge />
      </div>
      {onSettings && (
        <button
          type="button"
          class="hud__gear"
          onClick={onSettings}
          aria-label="Settings"
          data-testid="open-settings"
        >
          ⚙
        </button>
      )}
    </header>
  );
}
