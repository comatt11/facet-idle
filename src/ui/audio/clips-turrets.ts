/**
 * Turret expansion clips (T9): the basic battery's fire bed, crits, twin
 * barrels, the Volley, Seam ranks, Gem Sockets and Armory Marks. Same synth
 * as X8 and Y6.
 *
 * Sound families:
 * - The fire bed is one quiet violet "pew" played at a density and pitch that
 *   follow the battery's fire rate (fire.ts). It is the quietest clip in the
 *   game: it plays up to 24 times a second for as long as the Mine is open.
 * - Crits add a glassy ping on top of a bed tick; Hot Bolts raise its pitch.
 * - The Volley is charge machinery: a riser as the meter tops off, a chime
 *   when a charge banks, a slam when it fires, a power-down when it ends.
 * - Seam ranks are a brass-and-crystal fanfare that climbs with the rank.
 * - Sockets are one shared metal click plus an element tail per family, so a
 *   player can tell Ember from Lumen with the screen off.
 * - Marks are bolts torqued down, the plate stamped; Mark III and V add brass.
 */
import type { Family, SurfaceFamily } from '@facet/content';
import type { ClipSpec, Voice } from './synth';
import { burst, chord, echo, impact, note, strike, twinkle } from './voices';

/** A short metal click: the latch of a socket or a bolt head seating. */
const click = (at: number, freq = 1800, gain = 1): Voice[] => [
  burst(at, 0.012, 0.95, 0.7 * gain),
  { wave: 'square', freq, freqEnd: freq * 0.7, at, dur: 0.025, decay: 90, gain: 0.25 * gain },
  { wave: 'sine', freq: freq / 6, freqEnd: freq / 10, at, dur: 0.05, decay: 50, gain: 0.5 * gain },
];

/** A bolt torqued home: ratchet ticks then a seated thunk. */
const bolt = (at: number, freq = 140, gain = 1): Voice[] => [
  ...[0, 0.025, 0.05].map((d) => burst(at + d, 0.01, 0.9, 0.35 * gain)),
  { wave: 'sine', freq, freqEnd: freq * 0.5, at: at + 0.07, dur: 0.14, decay: 20, gain },
  { wave: 'square', freq: freq * 1.5, at: at + 0.07, dur: 0.05, decay: 60, gain: 0.25 * gain },
  burst(at + 0.07, 0.03, 0.5, 0.5 * gain),
];

/** Element tails for a socket click, one per family. Each starts at `at`. */
const ELEMENT: Record<SurfaceFamily, (at: number) => Voice[]> = {
  // Ember: a crackle and a warm swell.
  ember: (at) => [
    ...[0, 0.03, 0.07, 0.12, 0.16].map((d, i) => burst(at + d, 0.015, 0.7, 0.5 - i * 0.06)),
    { wave: 'triangle', freq: 220, freqEnd: 330, at, dur: 0.35, attack: 0.03, decay: 6, gain: 0.5 },
    { wave: 'noise', at, dur: 0.3, attack: 0.05, release: 0.15, tone: 0.15, gain: 0.3 },
  ],
  // Tide: a rising bloop and a low wash.
  tide: (at) => [
    { wave: 'sine', freq: 300, freqEnd: 900, at, dur: 0.12, decay: 14, gain: 0.8 },
    { wave: 'sine', freq: 450, freqEnd: 1200, at: at + 0.09, dur: 0.1, decay: 18, gain: 0.4 },
    { wave: 'noise', at, dur: 0.4, attack: 0.1, release: 0.2, tone: 0.1, gain: 0.35 },
  ],
  // Verdant: a hollow wood knock and a leafy rustle.
  verdant: (at) => [
    note(660, at, 0.12, { decay: 28, wave: 'triangle', gain: 0.8 }),
    note(990, at + 0.07, 0.1, { decay: 30, wave: 'triangle', gain: 0.5 }),
    {
      wave: 'noise',
      at: at + 0.02,
      dur: 0.25,
      attack: 0.04,
      release: 0.15,
      tone: 0.45,
      gain: 0.25,
    },
  ],
  // Storm: an electric zap with a crackle tail.
  storm: (at) => [
    { wave: 'saw', freq: 3000, freqEnd: 700, at, dur: 0.12, decay: 18, gain: 0.4 },
    {
      wave: 'square',
      freq: 90,
      at,
      dur: 0.15,
      decay: 14,
      gain: 0.2,
      vibrato: { cents: 80, rate: 40 },
    },
    ...[0.05, 0.1, 0.17].map((d) => burst(at + d, 0.012, 1, 0.35)),
  ],
  // Umbra: a dark sub swell with a slow wobble.
  umbra: (at) => [
    {
      wave: 'sine',
      freq: 110,
      freqEnd: 82,
      at,
      dur: 0.45,
      attack: 0.08,
      release: 0.2,
      gain: 0.9,
      vibrato: { cents: 30, rate: 6 },
    },
    {
      wave: 'triangle',
      freq: 220,
      freqEnd: 165,
      at,
      dur: 0.35,
      attack: 0.1,
      release: 0.15,
      gain: 0.25,
    },
  ],
  // Lumen: a bright bell and a sparkle.
  lumen: (at) => [
    ...strike(at, 2093, 0.55, false, 0.8),
    ...twinkle(at + 0.06, [3136, 4186, 5274], 0.04, 0.2),
  ],
};

const socket = (family: SurfaceFamily): ClipSpec => ({
  level: 0.6,
  voices: [...click(0), ...click(0.05, 2400, 0.6), ...ELEMENT[family](0.06)],
});

export const TURRET_CLIPS = {
  // Fire bed ----------------------------------------------------------------
  /** One basic battery bolt: a soft violet pew. fire.ts sets rate and density. */
  batteryShot: {
    level: 0.22,
    voices: [
      { wave: 'triangle', freq: 1400, freqEnd: 700, dur: 0.055, decay: 45 },
      { wave: 'sine', freq: 2800, freqEnd: 1600, dur: 0.03, decay: 80, gain: 0.25 },
      burst(0, 0.008, 0.9, 0.3),
    ],
  },
  /** A crit lands: a glassy ping above the bed. */
  critPing: {
    level: 0.4,
    voices: [
      note(3136, 0, 0.16, { decay: 22, wave: 'triangle' }),
      note(4699, 0.01, 0.12, { decay: 30, gain: 0.4 }),
      burst(0, 0.01, 1, 0.3),
    ],
  },
  // Volley ------------------------------------------------------------------
  /** The meter tops off: a swell into the ready chime or the slam. */
  volleyRiser: {
    level: 0.45,
    voices: [
      { wave: 'saw', freq: 110, freqEnd: 440, dur: 0.8, attack: 0.7, release: 0.05, gain: 0.2 },
      { wave: 'sine', freq: 220, freqEnd: 880, dur: 0.8, attack: 0.6, release: 0.05, gain: 0.7 },
      { wave: 'noise', dur: 0.8, attack: 0.7, release: 0.05, tone: 0.3, gain: 0.35 },
    ],
  },
  /** A charge banks (manual Volley). */
  volleyReady: {
    level: 0.55,
    voices: [
      ...click(0, 2000, 0.8),
      note(784, 0.02, 0.25, { decay: 8, wave: 'triangle' }),
      note(1175, 0.1, 0.35, { decay: 6, wave: 'triangle' }),
      { wave: 'sine', freq: 110, at: 0.02, dur: 0.4, attack: 0.05, release: 0.2, gain: 0.4 },
    ],
  },
  /** The Volley fires: a salvo slam with a bright stab. */
  volleySlam: {
    level: 0.85,
    voices: [
      ...impact(0, 75, 1),
      burst(0, 0.18, 0.6, 0.7, 10),
      ...[0, 0.03, 0.06, 0.09, 0.12].map<Voice>((d, i) => ({
        wave: 'saw',
        freq: 1800 - i * 150,
        freqEnd: 600,
        at: d,
        dur: 0.08,
        decay: 30,
        gain: 0.25,
      })),
      ...chord([392, 587, 784], 0.02, 0.5, 0.3),
    ],
  },
  /** The burst ends: the battery spins down. */
  volleyEnd: {
    level: 0.4,
    voices: [
      { wave: 'saw', freq: 600, freqEnd: 140, dur: 0.45, attack: 0.01, release: 0.2, gain: 0.25 },
      { wave: 'sine', freq: 300, freqEnd: 90, dur: 0.45, attack: 0.01, release: 0.2, gain: 0.6 },
      ...click(0.42, 1200, 0.5),
    ],
  },
  // Seam rank-up ------------------------------------------------------------
  /** A Seam struck: the plating steps up a rank. Brass arpeggio into a crystal chord. */
  seamRankUp: {
    level: 0.75,
    voices: [
      ...bolt(0, 160, 0.8),
      ...[392, 523, 659, 784].map((f, i) =>
        note(f, 0.1 + i * 0.09, 0.28, { decay: 5, wave: 'square', gain: 0.18 }),
      ),
      ...strike(0.46, 1047, 0.6, true, 1.1),
      ...chord([523, 659, 784, 1047], 0.46, 0.7, 0.35),
      ...echo(twinkle(0.5, [2093, 2637, 3136], 0.05, 0.2), 2, 0.1, 0.4),
    ],
  },
  // Sockets -----------------------------------------------------------------
  /** A socket opens: a shutter slides back and rings. */
  socketOpen: {
    level: 0.6,
    voices: [
      ...click(0, 1500),
      {
        wave: 'saw',
        freq: 200,
        freqEnd: 600,
        at: 0.04,
        dur: 0.25,
        attack: 0.02,
        release: 0.1,
        gain: 0.15,
      },
      burst(0.04, 0.25, 0.3, 0.3),
      ...click(0.3, 2200, 0.8),
      ...strike(0.32, 1568, 0.5, false, 0.9),
    ],
  },
  socketEmber: socket('ember'),
  socketTide: socket('tide'),
  socketVerdant: socket('verdant'),
  socketStorm: socket('storm'),
  socketUmbra: socket('umbra'),
  socketLumen: socket('lumen'),
  /** A gem lifted out of its socket. */
  socketClear: {
    level: 0.4,
    voices: [
      ...click(0, 1400, 0.7),
      note(880, 0.03, 0.15, { decay: 20, wave: 'triangle', gain: 0.4 }),
    ],
  },
  // Armory ------------------------------------------------------------------
  /** A Mark bought: three bolts torqued down and the plate stamped. */
  markBoltDown: {
    level: 0.7,
    voices: [
      ...bolt(0, 150),
      ...bolt(0.14, 165, 0.9),
      ...bolt(0.28, 180, 0.9),
      { wave: 'sine', freq: 70, freqEnd: 40, at: 0.42, dur: 0.3, decay: 10, gain: 0.9 },
      ...strike(0.43, 880, 0.45, true, 0.8),
    ],
  },
  /** Mark III and V unlock a behaviour: a short brass call over the stamp. */
  markMajor: {
    level: 0.65,
    voices: [
      ...[523, 659, 784].map((f, i) =>
        note(f, i * 0.08, 0.25, { decay: 6, wave: 'square', gain: 0.2 }),
      ),
      ...chord([523, 784, 1047], 0.24, 0.6, 0.35),
      ...twinkle(0.3, [2637, 3136, 4186], 0.05, 0.18),
    ],
  },
} as const satisfies Record<string, ClipSpec>;

export type TurretClipId = keyof typeof TURRET_CLIPS;

/** The socket click for a family. */
export const SOCKET_CLIPS: Record<Family, TurretClipId> = {
  ember: 'socketEmber',
  tide: 'socketTide',
  verdant: 'socketVerdant',
  storm: 'socketStorm',
  umbra: 'socketUmbra',
  lumen: 'socketLumen',
  // Elemental Realms: the paired surface family's click until E8 adds realm clips.
  blaze: 'socketEmber',
  torrent: 'socketTide',
  rime: 'socketLumen',
  bloom: 'socketVerdant',
  mirage: 'socketUmbra',
  alloy: 'socketStorm',
};
