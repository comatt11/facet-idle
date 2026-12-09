/** Debug panel section: one button per engine event, plus play-all. */
import { useSignal } from '@preact/signals';
import { EVENT_NAMES } from '@facet/engine';
import { CLIPS, EVENT_CLIPS } from './clips';
import { clipDuration } from './synth';
import { useAudio } from './audio-context';
import { AudioControls } from './AudioControls';

export function AudioDebug() {
  const audio = useAudio();
  const last = useSignal('');
  if (!audio) return <p>audio not installed</p>;
  const play = (e: (typeof EVENT_NAMES)[number]) => {
    void audio.unlock().then(() => {
      const ok = audio.playClip(EVENT_CLIPS[e]);
      last.value = `${e}: ${ok ? 'played' : audio.status()}`;
    });
  };
  const playAll = () => {
    void audio.unlock().then(() => {
      let t = 0;
      for (const e of EVENT_NAMES) {
        setTimeout(() => play(e), t);
        t += clipDuration(CLIPS[EVENT_CLIPS[e]]) * 1000 + 150;
      }
    });
  };
  return (
    <details data-testid="audio-debug">
      <summary>Audio ({audio.status()})</summary>
      <AudioControls />
      <button onClick={playAll}>Play all</button>
      <div style={{ display: 'grid', gap: 2, maxHeight: 240, overflowY: 'auto' }}>
        {EVENT_NAMES.map((e) => (
          <button key={e} data-event={e} onClick={() => play(e)}>
            {e}
          </button>
        ))}
      </div>
      <div data-testid="audio-last">{last.value}</div>
    </details>
  );
}
