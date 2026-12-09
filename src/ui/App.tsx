import { useSignal } from '@preact/signals';
import { formatNumber } from '@facet/engine';
import { useStore } from './store-context';
import type { ScreenId } from './screens';
import { SCREENS, SCREEN_LABELS } from './screens';
import { DebugPanel, isDebug } from './debug/DebugPanel';
import { CollectionScreen } from './collection';

export function App() {
  const store = useStore();
  const screen = useSignal<ScreenId>('mine');
  const c = store.state.value.currencies;

  return (
    <>
      <div class="rotate-hint">Rotate to portrait</div>
      <div class="shell" data-testid="shell">
        <header class="hud" data-testid="hud">
          <Hud label="Dust" value={c.dust} />
          <Hud label="Shards" value={c.shards} />
          <Hud label="Prisms" value={c.prisms} />
          <Hud label="Keys" value={c.keys} />
        </header>
        <main class="screen" data-testid={`screen-${screen.value}`}>
          {screen.value === 'collection' ? (
            <CollectionScreen />
          ) : (
            <>
              <h1>{SCREEN_LABELS[screen.value]}</h1>
              <p>Placeholder. WP5 replaces this screen.</p>
            </>
          )}
        </main>
        <nav class="nav" aria-label="Main">
          {SCREENS.map((id) => (
            <button
              key={id}
              class="nav__btn"
              aria-current={screen.value === id ? 'page' : undefined}
              onClick={() => (screen.value = id)}
            >
              {SCREEN_LABELS[id]}
            </button>
          ))}
        </nav>
      </div>
      {isDebug() && <DebugPanel />}
    </>
  );
}

function Hud({ label, value }: { label: string; value: number }) {
  return (
    <div class="hud__item">
      <span class="hud__label">{label}</span>
      <span>{formatNumber(value)}</span>
    </div>
  );
}
