import { useSignal } from '@preact/signals';
import { createInitialState } from '@facet/engine';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Panel } from '../components/Panel';
import { dispatch, pushToast } from '../dispatch';
import { hapticsSupported, installState, promptInstall } from '../platform';
import { useStore } from '../store-context';

/** Install section: prompt where the browser supports it, instructions on iOS, hidden on native. */
export function InstallPanel() {
  const state = installState();
  if (state === 'native') return null;
  return (
    <Panel title="Install" testId="install-panel">
      {state === 'installed' && <p class="muted">Installed. Launch Facet from your home screen.</p>}
      {state === 'prompt' && (
        <>
          <p class="muted">
            Add Facet to your home screen. It opens full screen, works offline, and the browser will
            not evict your save.
          </p>
          <button
            type="button"
            class="btn btn--block"
            onClick={() => void promptInstall().then((ok) => ok && pushToast('Installed'))}
            data-testid="install-prompt"
          >
            Add to home screen
          </button>
        </>
      )}
      {state === 'ios' && (
        <p class="muted" data-testid="install-ios">
          In Safari, tap Share, then Add to Home Screen. Installed apps keep their save; Safari
          clears site data after 7 days unused.
        </p>
      )}
      {state === 'unsupported' && (
        <p class="muted" data-testid="install-unsupported">
          Open this page on your phone to install it as an app.
        </p>
      )}
    </Panel>
  );
}

export function SettingsScreen() {
  const store = useStore();
  const settings = store.state.value.settings;
  const resetting = useSignal(false);
  const resetText = useSignal('');
  const set = (patch: Parameters<typeof store.actions.updateSettings>[0]) =>
    dispatch(() => store.actions.updateSettings(patch));

  const hardReset = () => {
    resetting.value = false;
    resetText.value = '';
    dispatch(() => store.actions.replaceState(createInitialState({ now: Date.now() })));
    pushToast('Save wiped');
  };

  return (
    <div class="stack" data-testid="screen-settings">
      <Panel title="Audio">
        <label class="toggle">
          <span>Mute</span>
          <input
            type="checkbox"
            checked={settings.audio.muted}
            onChange={(e) => set({ audio: { ...settings.audio, muted: e.currentTarget.checked } })}
            data-testid="setting-muted"
          />
        </label>
        <label class="slider">
          <span>Music</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.audio.music}
            disabled={settings.audio.muted}
            onInput={(e) =>
              set({ audio: { ...settings.audio, music: Number(e.currentTarget.value) } })
            }
          />
        </label>
        <label class="slider">
          <span>Effects</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.audio.effects}
            disabled={settings.audio.muted}
            onInput={(e) =>
              set({ audio: { ...settings.audio, effects: Number(e.currentTarget.value) } })
            }
          />
        </label>
      </Panel>

      <Panel title="Motion and feel">
        <label class="slider">
          <span>Reduced motion</span>
          <select
            value={settings.reducedMotion === null ? 'auto' : settings.reducedMotion ? 'on' : 'off'}
            onChange={(e) => {
              const v = e.currentTarget.value;
              set({ reducedMotion: v === 'auto' ? null : v === 'on' });
            }}
            data-testid="setting-motion"
          >
            <option value="auto">Follow system</option>
            <option value="on">On</option>
            <option value="off">Off</option>
          </select>
        </label>
        <label class="toggle">
          <span>Haptics{hapticsSupported() ? '' : ' (not supported here)'}</span>
          <input
            type="checkbox"
            checked={settings.haptics}
            disabled={!hapticsSupported()}
            onChange={(e) => set({ haptics: e.currentTarget.checked })}
            data-testid="setting-haptics"
          />
        </label>
      </Panel>

      <InstallPanel />

      <Panel title="Save">
        <p class="muted">Export and import arrive with the persistence package.</p>
        <div class="btn-row">
          <button type="button" class="btn btn--ghost" disabled>
            Export
          </button>
          <button type="button" class="btn btn--ghost" disabled>
            Import
          </button>
        </div>
        <button
          type="button"
          class="btn btn--block btn--danger"
          onClick={() => (resetting.value = true)}
          data-testid="hard-reset-open"
        >
          Hard reset
        </button>
      </Panel>

      <p class="muted center">Facet {import.meta.env.DEV ? 'dev' : ''}</p>

      {resetting.value && (
        <ConfirmSheet
          title="Wipe everything?"
          confirmLabel="Reset"
          danger
          confirmDisabled={resetText.value !== 'RESET'}
          onConfirm={hardReset}
          onCancel={() => {
            resetting.value = false;
            resetText.value = '';
          }}
        >
          <p>This deletes the collection, Prisms, Keys and all progress. Type RESET to confirm.</p>
          <input
            class="input"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            placeholder="RESET"
            value={resetText.value}
            onInput={(e) => (resetText.value = e.currentTarget.value)}
            data-testid="hard-reset-input"
          />
        </ConfirmSheet>
      )}
    </div>
  );
}
