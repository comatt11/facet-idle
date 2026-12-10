/**
 * Battery entry (T8): a row on the Mine (under the Power panel's rows) that
 * opens the Battery sheet. On return to the Mine after turret purchases on
 * Upgrades > Turrets it plays the upgrade wave over the battery and names what
 * was bought for a moment.
 */
import { useSignal } from '@preact/signals';
import { formatNumber } from '@facet/engine';
import { useEffect } from 'preact/hooks';
import { useReducedMotion } from '../opening/motion';
import { useStore } from '../store-context';
import { BatterySheet } from './BatterySheet';
import { formatRate } from './node-values';
import './battery.css';
import { startWave, takeWave } from './upgrade-wave';

/** How long the row names the purchases after the wave. */
const UPGRADED_MS = 2600;

export function BatteryEntry() {
  const store = useStore();
  const battery = store.derived.battery.value;
  const still = useReducedMotion(store.state.value.settings.reducedMotion);
  const open = useSignal(false);
  const upgraded = useSignal<string | null>(null);

  useEffect(() => {
    const w = takeWave();
    if (!w) return;
    const names = Object.entries(w.bought).map(([id, n]) => {
      const name = store.content.upgrades.find((u) => u.id === id)?.name ?? id;
      return n > 1 ? `${name} +${n}` : name;
    });
    upgraded.value = names.join(', ');
    const stop = still ? () => {} : startWave(store.derived.battery.peek().turrets);
    const t = setTimeout(() => (upgraded.value = null), UPGRADED_MS);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, []);

  const n = battery.turrets;
  return (
    <>
      <button
        type="button"
        class={`battery-entry${upgraded.value ? ' battery-entry--upgraded' : ''}`}
        onClick={() => (open.value = true)}
        data-testid="battery-entry"
      >
        <span class="battery-entry__text">
          <span class="battery-entry__label">Battery</span>
          {upgraded.value ? (
            <span class="battery-entry__detail" data-testid="battery-wave">
              Upgraded: {upgraded.value}
            </span>
          ) : (
            <span class="battery-entry__detail">
              {formatNumber(n)} {n === 1 ? 'turret' : 'turrets'} · {formatRate(battery.shotsPerS)}{' '}
              shots/s · {battery.boltsPerShot} {battery.boltsPerShot === 1 ? 'bolt' : 'bolts'}
            </span>
          )}
        </span>
        <span class="battery-entry__go" aria-hidden="true">
          ›
        </span>
      </button>
      {open.value && <BatterySheet battery={battery} onClose={() => (open.value = false)} />}
    </>
  );
}
