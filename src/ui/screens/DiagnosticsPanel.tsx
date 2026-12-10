/**
 * Settings > Diagnostics: the error and odd-input log (src/ui/diagnostics.ts),
 * so a bug seen on a phone can be copied and sent. Empty in normal play.
 */
import { pushToast } from '../dispatch';
import { Panel } from '../components/Panel';
import { clearDiag, diagLog, diagText } from '../diagnostics';

const SHOWN = 8;

export function DiagnosticsPanel() {
  const log = diagLog.value;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(diagText(log));
      pushToast('Diagnostics copied');
    } catch {
      pushToast('Copy failed: long-press the log to select it', 'error');
    }
  };
  return (
    <Panel title="Diagnostics" testId="diag-panel">
      {log.length === 0 ? (
        <p class="muted" data-testid="diag-empty">
          No problems recorded.
        </p>
      ) : (
        <>
          <p class="muted">
            <span data-testid="diag-count">{log.length}</span> recorded. Copy and send them if
            something stops working.
          </p>
          <pre class="diag-log" data-testid="diag-log">
            {log
              .slice(-SHOWN)
              .map((d) => `${new Date(d.t).toLocaleTimeString()} ${d.kind} ${d.text}`)
              .join('\n')}
          </pre>
          <div class="buy-row">
            <button type="button" class="btn" onClick={() => void copy()} data-testid="diag-copy">
              Copy diagnostics
            </button>
            <button
              type="button"
              class="btn btn--ghost"
              onClick={clearDiag}
              data-testid="diag-clear"
            >
              Clear
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
