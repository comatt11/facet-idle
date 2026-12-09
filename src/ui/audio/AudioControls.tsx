/**
 * Mute toggle plus effects and music sliders. Drop into the Settings screen
 * (WP5). Writes through store.actions.updateSettings so it saves with the game.
 */
import { useStore } from '../store-context';
import { useAudio } from './audio-context';
import './audio.css';

export function AudioControls() {
  const store = useStore();
  const audio = useAudio();
  const s = store.state.value.settings.audio;
  const set = (patch: Partial<typeof s>) =>
    store.actions.updateSettings({ audio: { ...s, ...patch } });
  const preview = () => {
    void audio?.unlock().then(() => audio.playClip('upgradeBuy'));
  };

  return (
    <section class="audio" aria-label="Audio">
      <label class="audio__row">
        <span>Sound</span>
        <button
          type="button"
          class="audio__toggle"
          role="switch"
          aria-checked={!s.muted}
          onClick={() => {
            set({ muted: !s.muted });
            if (s.muted) preview();
          }}
        >
          {s.muted ? 'Off' : 'On'}
        </button>
      </label>
      <Slider
        label="Effects"
        value={s.effects}
        onInput={(v) => set({ effects: v })}
        onDone={preview}
      />
      <Slider label="Music" value={s.music} onInput={(v) => set({ music: v })} />
      {audio && audio.status() === 'unsupported' && (
        <p class="audio__note">This browser has no Web Audio support.</p>
      )}
    </section>
  );
}

function Slider({
  label,
  value,
  onInput,
  onDone,
}: {
  label: string;
  value: number;
  onInput: (v: number) => void;
  onDone?: () => void;
}) {
  return (
    <label class="audio__row">
      <span>{label}</span>
      <input
        class="audio__slider"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        aria-label={label}
        onInput={(e) => onInput(Number(e.currentTarget.value))}
        onChange={onDone}
      />
      <span class="audio__pct">{Math.round(value * 100)}%</span>
    </label>
  );
}
