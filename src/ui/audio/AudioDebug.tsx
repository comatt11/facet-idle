/** Debug panel section: one button per engine event, plus play-all. */
import { useSignal } from '@preact/signals';
import { EVENT_NAMES } from '@facet/engine';
import { ELEMENTAL_FAMILIES, EMPLACEMENT_TYPES } from '@facet/content';
import { CLIPS, EVENT_CLIPS } from './clips';
import { clipDuration } from './synth';
import { useAudio } from './audio-context';
import { AudioControls } from './AudioControls';
import { HIT_CLIPS, STING_CLIPS } from './clips-realms';
import { RULE_CUES, RULE_CUE_CLIPS } from './realm-cues';
import type { ClipId } from './clips';
import { BED_STEP_MS, IMPACT_CLIPS, createFireBed, createFireGate, firePlay } from './fire';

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
  /** Realm voices (E8): rule cues and element hits/stings, which no event plays by default. */
  const clip = (id: ClipId) => {
    void audio.unlock().then(() => {
      const ok = audio.playClip(id);
      last.value = `${id}: ${ok ? 'played' : audio.status()}`;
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
  /** Two seconds of the battery fire bed: 40 twin turrets at 3 shots/s, 30% crits, riser at the end. */
  const bed = () => {
    void audio.unlock().then(() => {
      const b = createFireBed(audio, () => performance.now(), createFireGate());
      const start = performance.now();
      let lastT = start;
      let ticks = 0;
      const id = setInterval(() => {
        const t = performance.now();
        const fill = Math.min(1, 0.6 + (t - start) / 5000);
        ticks += b.step(
          {
            turrets: 40,
            shotsPerS: 3,
            twin: true,
            critChance: 0.3,
            critTier: 1,
            volley: 'charging',
            volleyFill: fill,
            still: false,
          },
          t - lastT,
        );
        lastT = t;
        if (t - start >= 2000) {
          clearInterval(id);
          last.value = `fire bed: ${ticks} ticks`;
        }
      }, BED_STEP_MS);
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
        <button data-fire="bed" onClick={bed}>
          battery bed
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }} data-testid="audio-realm">
        {RULE_CUES.map((c) => (
          <button key={c} data-clip={c} onClick={() => clip(RULE_CUE_CLIPS[c])}>
            {c}
          </button>
        ))}
        {ELEMENTAL_FAMILIES.flatMap((f) => [
          <button key={`h-${f}`} data-clip={HIT_CLIPS[f]} onClick={() => clip(HIT_CLIPS[f])}>
            hit {f}
          </button>,
          <button key={`s-${f}`} data-clip={STING_CLIPS[f]} onClick={() => clip(STING_CLIPS[f])}>
            sting {f}
          </button>,
        ])}
      </div>
      <div data-testid="audio-last">{last.value}</div>
    </details>
  );
}
