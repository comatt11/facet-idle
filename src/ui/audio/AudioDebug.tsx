/** Debug panel section: one button per engine event, plus play-all. */
import { useSignal } from '@preact/signals';
import { EVENT_NAMES } from '@facet/engine';
import { EMPLACEMENT_TYPES } from '@facet/content';
import { CLIPS, EVENT_CLIPS } from './clips';
import { clipDuration } from './synth';
import { useAudio } from './audio-context';
import { AudioControls } from './AudioControls';
import { IMPACT_CLIPS, firePlay } from './fire';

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
  const fire = (t: (typeof EMPLACEMENT_TYPES)[number]) => {
    void audio.unlock().then(() => {
      const p = firePlay(t);
      const ok = audio.playClip(p.clip, p);
      const land = IMPACT_CLIPS[t];
      if (land) audio.playClip(land, { delay: 0.45 });
      last.value = `fire ${t}: ${ok ? 'played' : audio.status()}`;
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        {EMPLACEMENT_TYPES.map((t) => (
          <button key={t} data-fire={t} onClick={() => fire(t)}>
            fire {t}
          </button>
        ))}
      </div>
      <div data-testid="audio-last">{last.value}</div>
    </details>
  );
}
