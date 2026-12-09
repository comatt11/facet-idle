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

/** Envelope floor below which a decaying voice is cut short (about -80 dB). */
const SILENT = 1e-4;

/**
 * Render one voice. Incremental maths per sample (glide and decay are running
 * products, vibrato uses a small-angle 2^x), and decaying voices stop once they
 * fall below -80 dB, so long layered clips stay cheap to pre-render on a phone.
 */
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
  const glide = f1 === f0 ? 1 : Math.pow(f1 / f0, 1 / (v.dur * sr));
  const decayStep = decay > 0 ? Math.exp(-decay / sr) : 1;
  const noise = makeNoise(seed);
  const tone = Math.min(1, Math.max(0.001, v.tone ?? 1));
  const vib = v.vibrato;
  const vibDepth = vib ? (vib.cents / 1200) * Math.LN2 : 0;
  const vibStep = vib ? (2 * Math.PI * vib.rate) / sr : 0;
  const isNoise = v.wave === 'noise';
  let phase = 0;
  let lp = 0;
  let f = f0;
  let dec = 1;
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / attack) * Math.min(1, (n - i) / release) * dec;
    if (decay > 0) {
      dec *= decayStep;
      if (dec < SILENT && i > attack) break;
    }
    let sample: number;
    if (isNoise) {
      lp += tone * (noise() - lp);
      sample = lp;
    } else {
      const fi = vib ? f * (1 + vibDepth * Math.sin(vibStep * i)) : f;
      phase += fi / sr;
      if (phase >= 1) phase -= Math.floor(phase);
      sample = waveform(v.wave, phase);
      f *= glide;
    }
    out[start + i] = (out[start + i] ?? 0) + sample * env * gain;
  }
}

/**
 * Render a clip one voice per step, so background pre-rendering can spread a long
 * layered clip over several idle slices instead of one long main-thread task.
 * The generator's return value is the finished PCM.
 */
export function* renderClipSteps(
  spec: ClipSpec,
  sampleRate: number,
): Generator<void, Float32Array<ArrayBuffer>, void> {
  const len = Math.max(1, Math.ceil(clipDuration(spec) * sampleRate));
  const out = new Float32Array(len);
  for (let i = 0; i < spec.voices.length; i++) {
    renderVoice(spec.voices[i]!, out, sampleRate, 0x9e3779b9 + i * 7919);
    yield;
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i] ?? 0));
  if (peak > 0) {
    const k = (spec.level ?? 0.8) / peak;
    const norm = 1 / Math.tanh(1.2);
    for (let i = 0; i < len; i++) out[i] = Math.tanh((out[i] ?? 0) * k * 1.2) * norm;
  }
  return out;
}

/** Render a clip to mono PCM in [-1, 1]. */
export function renderClip(spec: ClipSpec, sampleRate: number): Float32Array<ArrayBuffer> {
  const it = renderClipSteps(spec, sampleRate);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
