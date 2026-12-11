/**
 * Hardpoint ult clips (H3): a ready chime, one sting per ult and a spin-down
 * for timed ults. Same synth and voice helpers as the turret clips. Each sting
 * is built to land with its screen moment (ULT_HIT_S in src/ui/ults/look.ts):
 * the hit falls 0.4 s in (the wind-up), Piercer's beam at 1.0 s, Starfall's meteor at 1.3 s.
 */
import type { EmplacementTypeId } from '@facet/content';
import type { ClipSpec, Voice } from './synth';
import { burst, chord, echo, fragments, impact, note, strike, twinkle } from './voices';

/** Rapid gun rattle: `n` short cracks from `at`, `gap` apart. */
const rattle = (at: number, n: number, gap: number, gain: number): Voice[] =>
  Array.from({ length: n }, (_, i) => burst(at + i * gap, 0.025, 0.85, gain * (1 - i / (n * 1.6))));

export const ULT_CLIPS = {
  /** An ult finished charging: a rising two-note bell over a soft swell. */
  ultReady: {
    level: 0.6,
    voices: [
      { wave: 'sine', freq: 220, freqEnd: 440, dur: 0.35, attack: 0.2, release: 0.1, gain: 0.35 },
      ...strike(0.18, 988, 0.6, false, 1.2),
      ...strike(0.3, 1319, 0.7, false, 1.4),
      ...twinkle(0.34, [2637, 3136, 3951], 0.05, 0.18),
    ],
  },
  /** Bullet Storm: barrels whine up, then a roaring rattle and a sub thump. */
  ultGatling: {
    level: 0.85,
    voices: [
      { wave: 'saw', freq: 180, freqEnd: 1400, dur: 0.42, attack: 0.3, release: 0.05, gain: 0.25 },
      { wave: 'square', freq: 90, freqEnd: 700, dur: 0.42, attack: 0.3, release: 0.05, gain: 0.1 },
      ...impact(0.4, 70, 0.9),
      ...rattle(0.4, 22, 0.045, 0.6),
      { wave: 'noise', at: 0.4, dur: 1.1, attack: 0.01, release: 0.5, tone: 0.4, gain: 0.25 },
    ],
  },
  /** Piercer: a coil charge whine, then a cracking beam and a glassy shatter run. */
  ultRailgun: {
    level: 0.9,
    voices: [
      { wave: 'sine', freq: 300, freqEnd: 2400, dur: 1, attack: 0.9, release: 0.02, gain: 0.55 },
      { wave: 'saw', freq: 150, freqEnd: 1200, dur: 1, attack: 0.9, release: 0.02, gain: 0.15 },
      burst(1, 0.12, 1, 0.9, 6),
      ...impact(1, 60, 1),
      { wave: 'saw', freq: 2200, freqEnd: 300, at: 1, dur: 0.5, decay: 5, gain: 0.25 },
      ...fragments(1.1, 14, 0.7, 1800, 6000, 0.35),
    ],
  },
  /** Starfall: a lock-on beep pair, a falling whistle, then a huge slam. */
  ultOrbital: {
    level: 0.95,
    voices: [
      note(1760, 0.4, 0.08, { wave: 'square', decay: 20, gain: 0.25 }),
      note(1760, 0.6, 0.08, { wave: 'square', decay: 20, gain: 0.25 }),
      note(2349, 0.85, 0.12, { wave: 'square', decay: 14, gain: 0.25 }),
      { wave: 'sine', freq: 3000, freqEnd: 400, at: 1, dur: 0.3, attack: 0.02, gain: 0.35 },
      { wave: 'noise', at: 1, dur: 0.3, attack: 0.25, release: 0.02, tone: 0.5, gain: 0.4 },
      ...impact(1.3, 45, 1.2),
      burst(1.3, 0.5, 0.35, 0.9, 4),
      ...chord([196, 294, 392], 1.32, 0.6, 0.3),
    ],
  },
  /** Gold Rush: a furnace whoosh and a cascade of coins. */
  ultSmelter: {
    level: 0.8,
    voices: [
      { wave: 'noise', dur: 0.5, attack: 0.3, release: 0.15, tone: 0.2, gain: 0.5 },
      { wave: 'saw', freq: 80, freqEnd: 160, dur: 0.5, attack: 0.3, release: 0.15, gain: 0.25 },
      ...Array.from({ length: 12 }, (_, i) =>
        strike(0.42 + i * 0.06 + (i % 3) * 0.012, 1568 + (i % 4) * 196, 0.45, true, 0.5),
      ).flat(),
      ...chord([523, 659, 784, 1047], 0.42, 0.8, 0.25, { wave: 'triangle' }),
    ],
  },
  /** Overdrive: a spire flare and light racing around in rising pulses. */
  ultBeacon: {
    level: 0.75,
    voices: [
      ...strike(0.05, 659, 0.6, false, 1.6),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        note(523 * Math.pow(2, i / 6), 0.38 + i * 0.07, 0.2, {
          wave: 'triangle',
          decay: 9,
          gain: 0.35,
        }),
      ),
      ...echo(twinkle(0.8, [2093, 2637, 3136, 4186], 0.04, 0.2), 2, 0.12, 0.45),
      ...chord([523, 784, 1047], 0.8, 0.8, 0.25),
    ],
  },
  /** Storm Cage: crackle build, a thunder clap and humming arcs. */
  ultTesla: {
    level: 0.85,
    voices: [
      ...rattle(0, 8, 0.045, 0.35),
      burst(0.4, 0.08, 1, 0.9),
      ...impact(0.4, 55, 1),
      {
        wave: 'saw',
        freq: 120,
        dur: 1.2,
        at: 0.4,
        attack: 0.05,
        release: 0.5,
        gain: 0.18,
        vibrato: { cents: 60, rate: 13 },
      },
      { wave: 'square', freq: 61, dur: 1.2, at: 0.4, attack: 0.05, release: 0.5, gain: 0.08 },
      ...rattle(0.55, 10, 0.09, 0.3),
    ],
  },
  /** A timed ult runs out: the effect spins down. */
  ultEnd: {
    level: 0.4,
    voices: [
      {
        wave: 'triangle',
        freq: 880,
        freqEnd: 220,
        dur: 0.5,
        attack: 0.01,
        release: 0.25,
        gain: 0.5,
      },
      { wave: 'sine', freq: 330, freqEnd: 110, dur: 0.5, attack: 0.01, release: 0.25, gain: 0.5 },
    ],
  },
} satisfies Record<string, ClipSpec>;

export type UltClipId = keyof typeof ULT_CLIPS;

/** Sting per hardpoint type. */
export const ULT_STING: Readonly<Record<EmplacementTypeId, UltClipId>> = {
  gatling: 'ultGatling',
  railgun: 'ultRailgun',
  orbital: 'ultOrbital',
  smelter: 'ultSmelter',
  beacon: 'ultBeacon',
  tesla: 'ultTesla',
};

/** The ready chime per type: same bell, each type a step higher so slots are told apart. */
export const ULT_READY_SEMIS: Readonly<Record<EmplacementTypeId, number>> = {
  gatling: 0,
  railgun: 2,
  orbital: 4,
  smelter: 5,
  beacon: 7,
  tesla: 9,
};
