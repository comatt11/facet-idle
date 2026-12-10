/** Voice-building helpers shared by the clip tables. Pure data, no audio. */
import type { Voice } from './synth';

export const note = (freq: number, at: number, dur: number, extra: Partial<Voice> = {}): Voice => ({
  wave: 'sine',
  freq,
  at,
  dur,
  decay: 6,
  ...extra,
});

/** Fake room: repeat voices `taps` times, each later and quieter. */
export const echo = (voices: Voice[], taps = 3, delay = 0.11, feedback = 0.45): Voice[] =>
  voices.flatMap((v) =>
    Array.from({ length: taps + 1 }, (_, k) => ({
      ...v,
      at: (v.at ?? 0) + k * delay,
      gain: (v.gain ?? 1) * Math.pow(feedback, k),
    })),
  );

/** Glassy high twinkles, the shared top layer for Rare and up. */
export const twinkle = (at: number, freqs: number[], step = 0.045, gain = 0.25): Voice[] =>
  freqs.map((f, i) => note(f, at + i * step, 0.22, { decay: 16, gain, wave: 'triangle' }));

/** Low impact: sub drop plus a noise crack. Layered under Epic and up. */
export const impact = (at: number, sub = 90, gain = 1): Voice[] => [
  { wave: 'sine', freq: sub, freqEnd: sub * 0.4, at, dur: 0.45, decay: 6, gain },
  { wave: 'noise', at, dur: 0.06, attack: 0.001, release: 0.04, tone: 0.7, gain: 0.5 * gain },
  {
    wave: 'noise',
    at,
    dur: 0.6,
    attack: 0.002,
    release: 0.4,
    tone: 0.25,
    decay: 5,
    gain: 0.3 * gain,
  },
];

/** Inharmonic partials of a struck bar: crystal and metal, not a musical note. */
const BAR = [1, 2.76, 5.4, 8.93];

/** A struck crystal or metal body. `metal` uses square partials and a longer ring. */
export const strike = (at: number, freq: number, gain = 1, metal = false, ring = 1): Voice[] =>
  BAR.map((r, i) => ({
    wave: metal ? (i === 0 ? 'triangle' : 'square') : i === 0 ? 'sine' : 'triangle',
    freq: freq * r,
    at,
    dur: 0.5 * ring,
    attack: 0.001,
    release: 0.1,
    decay: (metal ? 7 : 12) * (1 + i * 0.6),
    gain: (gain * (metal ? 0.35 : 0.5)) / (1 + i * 0.8),
  }));

/**
 * Glass and stone fragments: `n` short inharmonic pings spread over `spread`
 * seconds, deterministic so renders stay reproducible.
 */
export const fragments = (
  at: number,
  n: number,
  spread: number,
  lo: number,
  hi: number,
  gain = 0.4,
): Voice[] =>
  Array.from({ length: n }, (_, i) => {
    const u = (i * 0.618034) % 1;
    const v = (i * 0.414214 + 0.3) % 1;
    return {
      wave: i % 3 ? 'triangle' : 'sine',
      freq: lo * Math.pow(hi / lo, u),
      at: at + spread * (i / n) * (0.6 + 0.4 * v),
      dur: 0.16,
      attack: 0.001,
      release: 0.05,
      decay: 22 + 10 * v,
      gain: gain * (1 - 0.5 * (i / n)),
    } satisfies Voice;
  });

/** Band-limited noise burst: crack (bright, short) or rumble (dark, long). */
export const burst = (at: number, dur: number, tone: number, gain = 1, decay = 0): Voice => ({
  wave: 'noise',
  at,
  dur,
  attack: 0.001,
  release: Math.min(dur * 0.6, 0.3),
  tone,
  decay,
  gain,
});

/** Chord: sustained sines with a soft attack. */
export const chord = (
  freqs: number[],
  at: number,
  dur: number,
  gain = 0.5,
  extra: Partial<Voice> = {},
): Voice[] =>
  freqs.map((f) => ({
    wave: 'sine',
    freq: f,
    at,
    dur,
    attack: 0.03,
    release: dur * 0.5,
    gain,
    ...extra,
  }));
