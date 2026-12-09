import { useSignal } from '@preact/signals';
import { formatDuration, formatNumber } from '@facet/engine';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { haptic } from '../platform';
import { useStore } from '../store-context';

interface Burst {
  id: number;
  x: number;
  y: number;
  text: string;
}

let burstId = 1;

/**
 * Mine screen. The whole upper panel is the tap target (the design wants the
 * primary action in the thumb zone, so the mine fills the lower half too).
 */
export function MineScreen() {
  const store = useStore();
  const state = store.state.value;
  const bursts = useSignal<Burst[]>([]);
  const income = store.derived.incomePerSecond.value;
  const vein = state.run.vein;

  const onTap = (e: PointerEvent) => {
    const before = state.currencies.dust;
    const ok = dispatch(() => {
      store.actions.tap();
      return true;
    });
    if (!ok) return;
    if (store.state.peek().settings.haptics) void haptic('light');
    const gained = store.state.value.currencies.dust - before;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const b: Burst = {
      id: burstId++,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      text: gained > 0 ? `+${formatNumber(gained)}` : '+',
    };
    bursts.value = [...bursts.value.slice(-11), b];
    setTimeout(() => (bursts.value = bursts.value.filter((x) => x.id !== b.id)), 700);
  };

  return (
    <div class="stack" data-testid="screen-mine">
      <button
        type="button"
        class="mine"
        onPointerDown={onTap}
        aria-label="Tap the mine for Dust"
        data-testid="mine-tap"
      >
        <span class="mine__gem" aria-hidden="true" />
        <span class="mine__label">Tap to mine</span>
        {bursts.value.map((b) => (
          <span key={b.id} class="burst" style={{ left: b.x, top: b.y }} aria-hidden="true">
            {b.text}
          </span>
        ))}
      </button>

      <Panel title="Output">
        <dl class="kv">
          <div>
            <dt>Dust / s</dt>
            <dd data-testid="mine-income">{formatNumber(income)}</dd>
          </div>
          <div>
            <dt>Mines</dt>
            <dd data-testid="mine-count">{state.run.mines}</dd>
          </div>
          <div>
            <dt>Rich vein</dt>
            <dd>
              {vein.activeForS > 0
                ? `active ${formatDuration(vein.activeForS)}`
                : `in ${formatDuration(vein.nextInS)}`}
            </dd>
          </div>
          <div>
            <dt>Run time</dt>
            <dd>{formatDuration(state.run.elapsedS)}</dd>
          </div>
        </dl>
      </Panel>

      <button
        type="button"
        class="btn btn--block"
        onClick={() => dispatch(() => store.actions.buyMine())}
        data-testid="buy-mine"
      >
        Buy mine
      </button>
    </div>
  );
}
