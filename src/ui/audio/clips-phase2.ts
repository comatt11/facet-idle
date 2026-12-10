/**
 * Phase 2 clips (Y6): hardpoints and emplacements, per-type fire sounds,
 * the Fusion Press, automation and the Colossus. Same synth as X8.
 *
 * Sound families:
 * - Hardpoints are machinery: bolts, servos and clamps (square/saw partials,
 *   dark noise), finished by a crystal chime so they still belong to the gem.
 * - Fire sounds are short and quiet: dozens play per second late game. Each
 *   type has one identity a player can pick out of the mix (Lancer zap,
 *   Gatling tick, Mortar thump, Prospector ping, Resonator hum, Prism Lance
 *   glass beam). Variation comes from rate jitter in fire.ts, not more clips.
 * - Fusion is three hits converging into one slam; the chain link sets pitch.
 * - Colossus is the boss set an octave down and slower: footfalls, a horn,
 *   cracks that groan deeper as HP falls, a long collapse.
 * - Automation is background: soft, short, never louder than a coin.
 */
import type { ClipSpec, Voice } from './synth';
import { burst, chord, echo, fragments, impact, note, strike, twinkle } from './voices';

/** A mechanical clunk: square body thud plus a dark click. */
const clunk = (at: number, freq = 120, gain = 1): Voice[] => [
  { wave: 'square', freq, freqEnd: freq * 0.6, at, dur: 0.07, decay: 40, gain: 0.35 * gain },
  { wave: 'sine', freq: freq * 0.75, freqEnd: freq * 0.4, at, dur: 0.12, decay: 22, gain },
  burst(at, 0.025, 0.55, 0.7 * gain),
];

/** A servo whine gliding between two pitches. */
const servo = (at: number, from: number, to: number, dur: number, gain = 0.2): Voice => ({
  wave: 'saw',
  freq: from,
  freqEnd: to,
  at,
  dur,
  attack: 0.02,
  release: dur * 0.4,
  gain,
  vibrato: { cents: 8, rate: 30 },
});

/** One heavy footfall: sub thud and a dark rumble tail. */
const footfall = (at: number, gain = 1): Voice[] => [
  { wave: 'sine', freq: 48, freqEnd: 28, at, dur: 0.5, decay: 6, gain },
  burst(at, 0.4, 0.08, 0.6 * gain, 5),
];

export const PHASE2_CLIPS = {
  // Hardpoints and emplacements ---------------------------------------------
  /** A hardpoint bolt releases and the plate slides open. */
  hardpointOpen: {
    level: 0.65,
    voices: [
      ...clunk(0, 140),
      servo(0.06, 220, 520, 0.32, 0.16),
      burst(0.06, 0.32, 0.3, 0.35),
      ...clunk(0.4, 180, 0.8),
      ...strike(0.42, 1568, 0.55, false, 0.9),
      ...twinkle(0.5, [2637, 3136], 0.06, 0.2),
    ],
  },
  /** A turret is clamped onto its hardpoint. */
  emplacementPlaced: {
    level: 0.6,
    voices: [
      ...clunk(0, 110),
      ...clunk(0.09, 150, 0.7),
      servo(0.12, 300, 180, 0.14, 0.12),
      ...strike(0.14, 880, 0.35, true, 0.5),
    ],
  },
  /** A turret is unbolted (slot cleared). Softer and falling. */
  emplacementCleared: {
    level: 0.45,
    voices: [servo(0, 260, 140, 0.18, 0.12), ...clunk(0.16, 100, 0.7)],
  },
  /** A new turret type is available: a blueprint fanfare in brass and crystal. */
  emplacementUnlocked: {
    level: 0.75,
    voices: [
      ...clunk(0, 130, 0.8),
      ...[392, 523, 659].map((f, i) =>
        note(f, 0.08 + i * 0.1, 0.3, { decay: 5, wave: 'square', gain: 0.18 }),
      ),
      ...strike(0.38, 1047, 0.6, true, 1.2),
      ...chord([523, 659, 784, 1047], 0.38, 0.9, 0.3),
      ...echo(twinkle(0.45, [2093, 2637, 3136, 4186], 0.05, 0.2), 2, 0.1, 0.4),
    ],
  },
  // Fire, one per type (Y2 plays these per shot; see fire.ts) ----------------
  /** Lancer: a tight piercing zap. */
  fireLancer: {
    level: 0.4,
    voices: [
      { wave: 'saw', freq: 2400, freqEnd: 900, dur: 0.07, decay: 30, gain: 0.35 },
      { wave: 'square', freq: 1200, freqEnd: 600, dur: 0.05, decay: 45, gain: 0.15 },
      burst(0, 0.012, 1, 0.35),
    ],
  },
  /** Gatling: a dry tick, short enough to repeat many times a second. */
  fireGatling: {
    level: 0.3,
    voices: [
      burst(0, 0.018, 0.85, 0.8),
      { wave: 'square', freq: 520, freqEnd: 300, dur: 0.03, decay: 80, gain: 0.25 },
    ],
  },
  /** Mortar launch: a hollow tube thump. The landing is mortarImpact. */
  fireMortar: {
    level: 0.5,
    voices: [
      { wave: 'sine', freq: 180, freqEnd: 70, dur: 0.16, decay: 16, gain: 1 },
      burst(0, 0.1, 0.25, 0.6, 18),
      { wave: 'noise', at: 0.03, dur: 0.18, attack: 0.04, release: 0.1, tone: 0.5, gain: 0.2 },
    ],
  },
  /** Mortar shell landing on the lode. */
  mortarImpact: {
    level: 0.55,
    voices: [...impact(0, 70, 0.8), ...fragments(0.02, 5, 0.12, 900, 2600, 0.25)],
  },
  /** Prospector: a sonar ping. It deals no damage, so it sounds like a scan. */
  fireProspector: {
    level: 0.3,
    voices: [
      note(1976, 0, 0.3, { decay: 10, gain: 0.6 }),
      note(1976, 0.12, 0.2, { decay: 14, gain: 0.2 }),
      note(2960, 0, 0.12, { decay: 25, wave: 'triangle', gain: 0.15 }),
    ],
  },
  /** Resonator: a soft beating hum that swells into its neighbours. */
  fireResonator: {
    level: 0.3,
    voices: [
      { wave: 'sine', freq: 330, dur: 0.35, attack: 0.06, release: 0.2, gain: 0.6 },
      { wave: 'sine', freq: 334, dur: 0.35, attack: 0.06, release: 0.2, gain: 0.5 },
      {
        wave: 'triangle',
        freq: 660,
        dur: 0.3,
        attack: 0.05,
        release: 0.2,
        gain: 0.15,
        vibrato: { cents: 20, rate: 7 },
      },
    ],
  },
  /** Prism Lance: a glass beam, bright and sustained, with a rising sheen. */
  firePrismLance: {
    level: 0.4,
    voices: [
      { wave: 'triangle', freq: 1568, dur: 0.18, attack: 0.005, release: 0.1, gain: 0.4 },
      { wave: 'triangle', freq: 2349, dur: 0.18, attack: 0.005, release: 0.1, gain: 0.25 },
      {
        wave: 'sine',
        freq: 3136,
        freqEnd: 4699,
        dur: 0.16,
        attack: 0.01,
        release: 0.08,
        gain: 0.2,
      },
      burst(0, 0.015, 1, 0.25),
    ],
  },
  // Fusion Press -------------------------------------------------------------
  /** Three gems slam together and come out as one. Rate climbs per chain link. */
  fusionSlam: {
    level: 0.75,
    voices: [
      ...strike(0, 1319, 0.3, false, 0.4),
      ...strike(0.06, 1568, 0.3, false, 0.4),
      ...strike(0.12, 1760, 0.3, false, 0.4),
      { wave: 'sine', freq: 440, freqEnd: 1320, at: 0.02, dur: 0.16, attack: 0.08, gain: 0.25 },
      burst(0.18, 0.05, 0.9, 0.9),
      ...impact(0.18, 85, 0.85),
      ...strike(0.18, 1047, 0.7, false, 1),
      ...chord([1047, 1319, 1568], 0.24, 0.5, 0.25),
      ...twinkle(0.28, [2637, 3136, 3951], 0.04, 0.2),
    ],
  },
  // Automation ---------------------------------------------------------------
  /** Foreman bought turrets: a quiet ratchet. */
  autoTurret: {
    level: 0.3,
    voices: [
      burst(0, 0.012, 0.8, 0.5),
      burst(0.04, 0.012, 0.8, 0.4),
      note(1319, 0.05, 0.12, { decay: 20, wave: 'triangle', gain: 0.4 }),
    ],
  },
  /** Quartermaster bought packs: a soft stamp and a paper slide. */
  autoPack: {
    level: 0.3,
    voices: [
      { wave: 'sine', freq: 200, freqEnd: 120, dur: 0.06, decay: 30, gain: 0.7 },
      { wave: 'noise', at: 0.03, dur: 0.12, attack: 0.03, release: 0.06, tone: 0.45, gain: 0.3 },
      note(1760, 0.08, 0.14, { decay: 16, wave: 'triangle', gain: 0.35 }),
    ],
  },
  // Colossus -----------------------------------------------------------------
  /** Three footfalls, then a low horn over a drone. Lower and longer than a boss (2 s cap). */
  colossusArrive: {
    level: 0.9,
    voices: [
      ...footfall(0, 0.8),
      ...footfall(0.3, 0.9),
      ...footfall(0.6, 1),
      ...impact(0.6, 40, 1),
      {
        wave: 'saw',
        freq: 41,
        at: 0.6,
        dur: 1.4,
        attack: 0.2,
        release: 0.6,
        gain: 0.35,
        vibrato: { cents: 12, rate: 3 },
      },
      { wave: 'saw', freq: 61.7, at: 0.7, dur: 1.3, attack: 0.3, release: 0.6, gain: 0.22 },
      { wave: 'sine', freq: 31, at: 0.6, dur: 1.4, attack: 0.1, release: 0.6, gain: 0.9 },
      ...strike(0.65, 220, 0.6, true, 2.4),
    ],
  },
  /** One tenth of the Colossus gone: a deep crack. Pitch and layers set by stage. */
  colossusCrack: {
    level: 0.7,
    voices: [
      burst(0, 0.08, 0.6, 1),
      burst(0.06, 0.25, 0.2, 0.6, 8),
      ...strike(0, 620, 0.8, false, 1.1),
      ...fragments(0.02, 6, 0.25, 900, 3200, 0.3),
      { wave: 'sine', freq: 80, freqEnd: 36, dur: 0.45, decay: 7, gain: 1 },
    ],
  },
  /** The Colossus falls: a long collapse, then the victory chord. */
  colossusFall: {
    level: 0.95,
    voices: [
      burst(0, 0.15, 0.9, 1),
      ...impact(0, 45, 1),
      ...impact(0.2, 36, 0.8),
      burst(0.08, 0.9, 0.12, 0.7, 2),
      ...fragments(0.02, 20, 0.7, 1200, 6000, 0.35),
      ...footfall(0.6, 0.7),
      ...[262, 330, 392, 523].map((f, i) =>
        note(f, 0.7 + i * 0.08, 0.4, { decay: 4, wave: 'triangle' }),
      ),
      ...chord([131, 262, 392, 523, 659, 1047], 1.0, 1.0, 0.32),
      ...echo(twinkle(1.05, [2093, 2637, 3136, 4186, 5274], 0.05, 0.2), 3, 0.12, 0.45),
    ],
  },
} as const satisfies Record<string, ClipSpec>;
