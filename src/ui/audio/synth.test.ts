import { describe, expect, it } from 'vitest';
import { CLIPS, EVENT_CLIPS, MUSIC_LOOP } from './clips';
import { clipDuration, renderClip } from './synth';
import { EVENT_NAMES } from '@facet/engine';

const SR = 22050;

describe('synth', () => {
  it('renders every clip as bounded, non-silent PCM', () => {
    for (const [id, spec] of Object.entries(CLIPS)) {
      const pcm = renderClip(spec, SR);
      expect(pcm.length, id).toBe(Math.ceil(clipDuration(spec) * SR));
      // One expect per clip, not per sample: per-sample expects cost seconds on CI.
      let peak = 0;
      let finite = true;
      for (const s of pcm) {
        if (!Number.isFinite(s)) finite = false;
        else peak = Math.max(peak, Math.abs(s));
      }
      expect(finite, id).toBe(true);
      expect(peak, id).toBeGreaterThan(0.1);
      expect(peak, id).toBeLessThanOrEqual(1);
    }
  }, 20_000); // Renders every clip: the 5 s default times out on CI runners (main 1b1fcd4).

  it('is deterministic', () => {
    const a = renderClip(CLIPS.tear, SR);
    const b = renderClip(CLIPS.tear, SR);
    expect(Array.from(a.slice(0, 200))).toEqual(Array.from(b.slice(0, 200)));
  });

  it('keeps clips short enough for a reveal and the loop at 8 s', () => {
    for (const [id, spec] of Object.entries(CLIPS))
      expect(clipDuration(spec), id).toBeLessThanOrEqual(2);
    expect(clipDuration(MUSIC_LOOP)).toBe(8);
  });

  it('maps every engine event to a defined clip', () => {
    for (const e of EVENT_NAMES) expect(CLIPS[EVENT_CLIPS[e]], e).toBeDefined();
    expect(Object.keys(EVENT_CLIPS).sort()).toEqual([...EVENT_NAMES].sort());
  });
});
