import type { AutomationSettings } from '@facet/engine';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { useStore } from '../store-context';

/** Automation perks with an on/off switch: perk id, settings.automation key, label. */
export const AUTOMATION_SWITCHES: readonly {
  perk: string;
  key: keyof AutomationSettings;
  label: string;
}[] = [
  { perk: 'foreman', key: 'foreman', label: 'Foreman buys turrets' },
  { perk: 'quartermaster', key: 'quartermaster', label: 'Quartermaster buys packs' },
  { perk: 'auto-challenge', key: 'autoChallenge', label: 'Auto-Challenge retries bosses' },
];

/** Switches for the automation Prism perks; unowned ones are shown disabled. */
export function AutomationPanel() {
  const store = useStore();
  const state = store.state.value;
  const auto = state.settings.automation;
  const owned = AUTOMATION_SWITCHES.filter((a) => (state.prismPerks[a.perk] ?? 0) > 0);
  return (
    <Panel title="Automation" testId="automation-panel">
      {owned.length === 0 && (
        <p class="muted">Buy Foreman, Quartermaster or Auto-Challenge in Prism perks above.</p>
      )}
      {AUTOMATION_SWITCHES.map((a) => {
        const has = (state.prismPerks[a.perk] ?? 0) > 0;
        return (
          <label key={a.key} class="toggle">
            <span>
              {a.label}
              {has ? '' : ' (not owned)'}
            </span>
            <input
              type="checkbox"
              checked={has && auto[a.key]}
              disabled={!has}
              onChange={(e) =>
                dispatch(() =>
                  store.actions.updateSettings({
                    automation: { ...auto, [a.key]: e.currentTarget.checked },
                  }),
                )
              }
              data-testid={`setting-auto-${a.perk}`}
            />
          </label>
        );
      })}
      {/* Volley (T3): not a Prism perk, so always switchable. Off banks charges for the Mine's Volley button. */}
      <label class="toggle">
        <span>Auto-Volley fires each Volley as it charges</span>
        <input
          type="checkbox"
          checked={auto.volley}
          onChange={(e) =>
            dispatch(() =>
              store.actions.updateSettings({
                automation: { ...auto, volley: e.currentTarget.checked },
              }),
            )
          }
          data-testid="setting-auto-volley"
        />
      </label>
    </Panel>
  );
}
