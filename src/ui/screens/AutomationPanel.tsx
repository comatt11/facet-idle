import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { useStore } from '../store-context';

/** Automation perks with an on/off switch: perk id, settings.automation key, label. */
export const AUTOMATION_SWITCHES: readonly {
  perk: string;
  key: 'foreman' | 'quartermaster' | 'autoChallenge';
  label: string;
}[] = [
  { perk: 'foreman', key: 'foreman', label: 'Foreman buys turrets' },
  { perk: 'quartermaster', key: 'quartermaster', label: 'Quartermaster buys packs' },
  { perk: 'auto-challenge', key: 'autoChallenge', label: 'Auto-Challenge retries bosses' },
];

/** Essence perk that runs Auto-Refine (content/realms.ts). */
export const AUTO_REFINE_PERK = 'auto-refine';
/** Prism thresholds the Auto-Refine stepper walks through. */
export const AUTO_REFINE_STEPS: readonly number[] = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50];

/** Auto-Refine (Essence perk): on/off and the Prism gain it waits for. */
function AutoRefineRow(props: {
  on: boolean;
  at: number;
  set: (patch: { autoRefine?: boolean; autoRefineAt?: number }) => void;
}) {
  const i = Math.max(
    0,
    AUTO_REFINE_STEPS.findIndex((x) => x >= props.at),
  );
  const step = (d: number) => {
    const j = Math.min(AUTO_REFINE_STEPS.length - 1, Math.max(0, i + d));
    props.set({ autoRefineAt: AUTO_REFINE_STEPS[j]! });
  };
  return (
    <>
      <label class="toggle">
        <span>Auto-Refine at {props.at} ◇ Prisms or more</span>
        <input
          type="checkbox"
          checked={props.on}
          onChange={(e) => props.set({ autoRefine: e.currentTarget.checked })}
          data-testid="setting-auto-refine"
        />
      </label>
      <div class="auto-refine-step" role="group" aria-label="Auto-Refine Prism threshold">
        <button
          type="button"
          class="btn"
          aria-label="Fewer Prisms"
          disabled={i <= 0}
          onClick={() => step(-1)}
          data-testid="auto-refine-less"
        >
          −
        </button>
        <span data-testid="auto-refine-at">{props.at} ◇</span>
        <button
          type="button"
          class="btn"
          aria-label="More Prisms"
          disabled={i >= AUTO_REFINE_STEPS.length - 1}
          onClick={() => step(1)}
          data-testid="auto-refine-more"
        >
          +
        </button>
      </div>
    </>
  );
}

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
      {state.realm.perks.includes(AUTO_REFINE_PERK) && (
        <AutoRefineRow
          on={auto.autoRefine}
          at={auto.autoRefineAt}
          set={(patch) =>
            dispatch(() => store.actions.updateSettings({ automation: { ...auto, ...patch } }))
          }
        />
      )}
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
