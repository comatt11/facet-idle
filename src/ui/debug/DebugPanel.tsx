/**
 * Debug panel shell. Shown when the URL has ?debug. Each WP adds its own
 * section here (time warp, grant currency, force rarity, play sound...).
 */
import { useSignal } from '@preact/signals';
import { useStore } from '../store-context';
import { AudioDebug } from '../audio/AudioDebug';
import { OpeningLab, labRequested } from '../opening/OpeningLab';

export const isDebug = (): boolean =>
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

export function DebugPanel() {
  const store = useStore();
  const open = useSignal(false);
  const lab = useSignal(labRequested());
  const log = useSignal<string[]>([]);
  const run = (label: string, fn: () => void) => {
    try {
      fn();
      log.value = [...log.value.slice(-9), `${label}: ok`];
    } catch (e) {
      log.value = [...log.value.slice(-9), `${label}: ${(e as Error).message}`];
    }
  };
  return (
    <>
      {lab.value && <OpeningLab onClose={() => (lab.value = false)} />}
      <div
        data-testid="debug-panel"
        style={{
          position: 'fixed',
          right: 8,
          top: 'calc(var(--safe-top) + 8px)',
          zIndex: 1000,
          background: '#000c',
          padding: 8,
          borderRadius: 8,
          fontSize: 12,
          maxWidth: 260,
          maxHeight: 'calc(100dvh - var(--safe-top) - 16px)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
        }}
      >
        <button class="btn" style={{ minHeight: 32 }} onClick={() => (open.value = !open.value)}>
          debug
        </button>
        {open.value && (
          <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
            <button onClick={() => run('warp 60s', () => store.actions.debug.warp(60))}>
              Warp 60 s
            </button>
            <button onClick={() => run('grant dust', () => store.actions.debug.grant('dust', 1e6))}>
              +1M Dust
            </button>
            <button onClick={() => run('grant keys', () => store.actions.debug.grant('keys', 5))}>
              +5 Keys
            </button>
            <button onClick={() => run('openPack', () => void store.actions.openPack())}>
              Open pack
            </button>
            <button data-testid="debug-opening-lab" onClick={() => (lab.value = !lab.value)}>
              Pack opening lab (mocked)
            </button>
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{log.value.join('\n')}</pre>
            <AudioDebug />
          </div>
        )}
      </div>
    </>
  );
}
