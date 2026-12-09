/**
 * Settings > Save: export (copy code), import (paste, preview, confirm) and the
 * load-issue notice. Wraps the WP6 SaveManager via the `persistence` signal.
 */
import { useSignal } from '@preact/signals';
import type { GameState } from '@facet/engine';
import { formatDuration } from '@facet/engine';
import { summarizeSave } from '@facet/persistence';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { dispatch, pushToast } from '../dispatch';
import { persistence } from '../persistence';
import { useStore } from '../store-context';

export function SavePanelBody() {
  const store = useStore();
  const p = persistence.value;
  const code = useSignal('');
  const importText = useSignal('');
  const pending = useSignal<GameState | null>(null);
  const issue = p?.loadIssue.value ?? null;

  const doExport = async () => {
    if (!p) return;
    const s = p.manager.exportSave(store.state.value);
    code.value = s;
    try {
      await navigator.clipboard.writeText(s);
      pushToast('Save code copied');
    } catch {
      pushToast('Copy the code below');
    }
  };

  const doImport = () => {
    if (!p) return;
    const r = p.manager.importSave(importText.value);
    if (!r.ok) {
      pushToast(
        r.reason === 'missing' ? 'Paste a save code first' : 'Save code is not valid',
        'error',
      );
      return;
    }
    pending.value = r.state;
  };

  const confirmImport = () => {
    const s = pending.value;
    pending.value = null;
    if (!s || !p) return;
    const ok = dispatch(() => {
      store.actions.replaceState(s);
      return true;
    });
    if (ok) {
      p.manager.flush(store.state.value, store.derived.incomePerSecond.value);
      importText.value = '';
      pushToast('Save imported');
    }
  };

  const summary = pending.value ? summarizeSave(pending.value) : null;

  return (
    <>
      {issue && (
        <p class="notice notice--error" data-testid="load-issue">
          Your previous save could not be read ({issue.reason}). A backup was kept. Import a save
          code to restore it.
        </p>
      )}
      <div class="btn-row">
        <button
          type="button"
          class="btn btn--ghost"
          disabled={!p}
          onClick={() => void doExport()}
          data-testid="export-save"
        >
          Export
        </button>
        <button
          type="button"
          class="btn btn--ghost"
          disabled={!p || importText.value.trim() === ''}
          onClick={doImport}
          data-testid="import-save"
        >
          Import
        </button>
      </div>
      {code.value && (
        <textarea
          class="input save-code"
          readOnly
          rows={3}
          value={code.value}
          onFocus={(e) => e.currentTarget.select()}
          data-testid="export-code"
        />
      )}
      <textarea
        class="input save-code"
        rows={2}
        placeholder="Paste a save code to import"
        value={importText.value}
        onInput={(e) => (importText.value = e.currentTarget.value)}
        data-testid="import-code"
      />
      {summary && (
        <ConfirmSheet
          title="Replace this save?"
          confirmLabel="Import"
          danger
          onConfirm={confirmImport}
          onCancel={() => (pending.value = null)}
        >
          <p data-testid="import-summary">
            {summary.uniqueGems} gems, {summary.totalPacksOpened} packs opened, {summary.refines}{' '}
            Refines, {formatDuration(summary.playTimeS)} played. Your current progress is replaced.
          </p>
        </ConfirmSheet>
      )}
    </>
  );
}
