/**
 * Pure PCM synthesizer for placeholder clips. No Web Audio here: a ClipSpec
 * renders to a Float32Array so the clips are testable in Node/jsdom and can
 * later be swapped for real OGG/MP3 files without touching the mapping.
 */
export type Wave = 'sine' | 'triangle' | 'square' | 'saw' | 'noise';

export interface Voice {
  wave: Wave;
  /** Hz. Ignored for noise. */
  freq?: number;
  /** Hz at the end of the voice; exponential glide from freq. Defaults to freq. */
  freqEnd?: number;
  /** Seconds after clip start. Default 0. */
  at?: number;
  /** Seconds. */
  dur: number;
  /** Linear attack, seconds. Default 0.004. */
  attack?: number;
  /** Linear release at the end, seconds. Default 0.02. */
  release?: number;
  /** Exponential decay rate, 1/s. 0 = none. Default 0. */
  decay?: number;
  /** Relative level 0..1. Default 1. */
  gain?: number;
  /** Noise one-pole lowpass coefficient 0..1 (1 = white). Default 1. */
  tone?: number;
  /** Vibrato depth in cents and rate in Hz. */
  vibrato?: { cents: number; rate: number };
}

export interface ClipSpec {
  voices: Voice[];
  /** Peak level after normalization, 0..1. Default 0.8. */
  level?: number;
}

export const clipDuration = (spec: ClipSpec): number =>
  spec.voices.reduce((m, v) => Math.max(m, (v.at ?? 0) + v.dur), 0);

/** Deterministic noise so renders are reproducible across runs and tests. */
function makeNoise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 0xffffffff) * 2 - 1;
  };
}

function waveform(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(p * Math.PI * 2);
    case 'triangle':
      return 1 - 4 * Math.abs(p - 0.5);
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'saw':
      return 2 * p - 1;
    case 'noise':
      return 0;
  }
}

function renderVoice(v: Voice, out: Float32Array, sr: number, seed: number): void {
  const start = Math.floor((v.at ?? 0) * sr);
  const n = Math.min(Math.floor(v.dur * sr), out.length - start);
  if (n <= 0) return;
  const attack = Math.max(1, Math.floor((v.attack ?? 0.004) * sr));
  const release = Math.max(1, Math.floor((v.release ?? 0.02) * sr));
  const decay = v.decay ?? 0;
  const gain = v.gain ?? 1;
  const f0 = v.freq ?? 440;
  const f1 = v.freqEnd ?? f0;
  const ratio = f1 / f0;
  const noise = makeNoise(seed);
  const tone = Math.min(1, Math.max(0.001, v.tone ?? 1));
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let env = Math.min(1, i / attack) * Math.min(1, (n - i) / release);
    if (decay > 0) env *= Math.exp(-decay * t);
    let sample: number;
    if (v.wave === 'noise') {
      lp += tone * (noise() - lp);
      sample = lp;
    } else {
      let f = f0 * Math.pow(ratio, t / v.dur);
      if (v.vibrato) {
        f *= Math.pow(2, (v.vibrato.cents / 1200) * Math.sin(2 * Math.PI * v.vibrato.rate * t));
      }
      phase += f / sr;
      sample = waveform(v.wave, phase);
    }
    out[start + i] = (out[start + i] ?? 0) + sample * env * gain;
  }
}

/** Render a clip to mono PCM in [-1, 1]. */
export function renderClip(spec: ClipSpec, sampleRate: number): Float32Array<ArrayBuffer> {
  const len = Math.max(1, Math.ceil(clipDuration(spec) * sampleRate));
  const out = new Float32Array(len);
  spec.voices.forEach((v, i) => renderVoice(v, out, sampleRate, 0x9e3779b9 + i * 7919));
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i] ?? 0));
  if (peak > 0) {
    const k = (spec.level ?? 0.8) / peak;
    for (let i = 0; i < len; i++) out[i] = Math.tanh((out[i] ?? 0) * k * 1.2) / Math.tanh(1.2);
  }
  return out;
}
