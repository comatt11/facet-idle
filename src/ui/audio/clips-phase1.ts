/**
 * Phase 1 clips (X8): the breakable gem, bosses, seals, Jeweler's Choice,
 * Glints, Trophies, Commissions and the Workshop. Same synth as the WP8 set.
 *
 * Layering rules:
 * - Cracks escalate with HP loss: stage 1 is a tick, stage 3 a groan.
 * - A break is a shatter plus a depth-advance swell; deeper lodes play lower
 *   (bigger gem), the swell climbs toward the next boss (see events.ts resolver).
 * - Rarity layers (sparkleRare/Epic/Legendary) stack on top of choice, craft
 *   and Radiant clips, the way reveal clips stack twinkles and impacts.
 */
import type { ClipSpec, Voice } from './synth';
import { burst, echo, fragments, impact, note, strike, twinkle } from './voices';

/** Chord helper: sustained sines with a soft attack. */
const chord = (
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

export const PHASE1_CLIPS = {
  // Breakable gem ---------------------------------------------------------
  crack1: {
    level: 0.4,
    voices: [
      burst(0, 0.03, 0.85, 0.7),
      ...strike(0, 1900, 0.6, false, 0.4),
      { wave: 'sine', freq: 160, freqEnd: 110, dur: 0.08, decay: 30, gain: 0.5 },
    ],
  },
  crack2: {
    level: 0.55,
    voices: [
      burst(0, 0.05, 0.8, 0.8),
      burst(0.035, 0.04, 0.6, 0.5),
      ...strike(0, 1500, 0.7, false, 0.6),
      ...fragments(0.02, 4, 0.12, 2400, 4800, 0.25),
      { wave: 'sine', freq: 130, freqEnd: 70, dur: 0.16, decay: 18, gain: 0.8 },
    ],
  },
  crack3: {
    level: 0.7,
    voices: [
      burst(0, 0.07, 0.75, 1),
      burst(0.05, 0.06, 0.55, 0.6),
      burst(0.11, 0.05, 0.7, 0.4),
      ...strike(0, 1100, 0.8, false, 0.9),
      ...fragments(0.02, 7, 0.22, 1800, 5200, 0.3),
      // The groan: the gem is about to go.
      {
        wave: 'saw',
        freq: 140,
        freqEnd: 90,
        at: 0.04,
        dur: 0.35,
        attack: 0.03,
        release: 0.15,
        decay: 4,
        gain: 0.18,
      },
      { wave: 'sine', freq: 110, freqEnd: 50, dur: 0.3, decay: 10, gain: 1 },
    ],
  },
  lodeBreak: {
    level: 0.75,
    voices: [
      burst(0, 0.1, 0.95, 0.8),
      burst(0, 0.45, 0.3, 0.4, 6),
      ...impact(0, 80, 0.8),
      ...strike(0, 900, 0.6, false, 0.8),
      ...fragments(0.01, 12, 0.4, 2000, 6200, 0.4),
    ],
  },
  lodeBreakArmored: {
    level: 0.8,
    voices: [
      burst(0, 0.08, 0.7, 0.8),
      ...strike(0, 420, 0.9, true, 1.4),
      ...impact(0, 65, 1),
      ...fragments(0.03, 9, 0.35, 1400, 4200, 0.35),
    ],
  },
  lodeBreakGeode: {
    level: 0.8,
    voices: [
      // Hollow pop, then the crystals inside ring out.
      { wave: 'sine', freq: 260, freqEnd: 90, dur: 0.12, decay: 18, gain: 1 },
      burst(0, 0.08, 0.6, 0.7),
      ...fragments(0.04, 10, 0.3, 2200, 5600, 0.35),
      ...echo(twinkle(0.18, [2093, 2637, 3136, 3951], 0.05, 0.3), 2, 0.1, 0.4),
    ],
  },
  depthAdvance: {
    level: 0.4,
    voices: [
      { wave: 'noise', dur: 0.35, attack: 0.15, release: 0.15, tone: 0.1, gain: 0.6 },
      { wave: 'sine', freq: 220, freqEnd: 440, dur: 0.35, attack: 0.08, release: 0.15, gain: 0.6 },
      note(880, 0.28, 0.25, { decay: 12, wave: 'triangle', gain: 0.5 }),
    ],
  },
  // Boss -------------------------------------------------------------------
  bossArrive: {
    level: 0.85,
    voices: [
      ...impact(0, 55, 1),
      {
        wave: 'saw',
        freq: 55,
        dur: 1.6,
        attack: 0.25,
        release: 0.6,
        gain: 0.35,
        vibrato: { cents: 15, rate: 4 },
      },
      {
        wave: 'saw',
        freq: 77.8,
        dur: 1.6,
        attack: 0.35,
        release: 0.6,
        gain: 0.22,
        vibrato: { cents: 12, rate: 3 },
      },
      { wave: 'sine', freq: 41, dur: 1.6, attack: 0.1, release: 0.7, gain: 0.9 },
      { wave: 'noise', dur: 1.6, attack: 0.4, release: 0.8, tone: 0.06, gain: 0.7 },
      ...strike(0.05, 330, 0.5, true, 2),
    ],
  },
  /** Heartbeat while the boss timer runs. Rate rises as time runs out. */
  bossTick: {
    level: 0.45,
    voices: [
      { wave: 'sine', freq: 70, freqEnd: 45, dur: 0.12, decay: 20, gain: 1 },
      { wave: 'sine', freq: 62, freqEnd: 40, at: 0.16, dur: 0.12, decay: 24, gain: 0.7 },
    ],
  },
  bossTickUrgent: {
    level: 0.55,
    voices: [
      { wave: 'sine', freq: 80, freqEnd: 45, dur: 0.12, decay: 18, gain: 1 },
      { wave: 'sine', freq: 70, freqEnd: 42, at: 0.14, dur: 0.12, decay: 22, gain: 0.8 },
      note(1760, 0, 0.05, { decay: 60, wave: 'square', gain: 0.12 }),
      burst(0, 0.015, 0.9, 0.4),
    ],
  },
  bossDefeat: {
    level: 0.9,
    voices: [
      burst(0, 0.12, 0.95, 0.9),
      ...impact(0, 60, 1),
      ...impact(0.08, 45, 0.6),
      ...fragments(0.01, 16, 0.5, 1600, 6400, 0.4),
      ...[392, 523, 659, 784].map((f, i) =>
        note(f, 0.3 + i * 0.09, 0.35, { decay: 5, wave: 'triangle' }),
      ),
      ...chord([262, 392, 523, 659, 1047], 0.66, 1.2, 0.35),
      ...echo(twinkle(0.7, [2093, 2637, 3136, 4186, 5274], 0.05, 0.22), 3, 0.12, 0.45),
    ],
  },
  /** Not a loss: the boss slips away. Soft, falling, no sting. */
  bossRetreat: {
    level: 0.45,
    voices: [
      { wave: 'noise', dur: 0.5, attack: 0.05, release: 0.35, tone: 0.12, gain: 0.5 },
      note(587, 0, 0.3, { decay: 5, wave: 'triangle' }),
      note(440, 0.18, 0.5, { decay: 4, wave: 'triangle' }),
      { wave: 'sine', freq: 110, freqEnd: 70, dur: 0.6, attack: 0.05, release: 0.3, gain: 0.5 },
    ],
  },
  // Packs and seals --------------------------------------------------------
  packDrop: {
    level: 0.5,
    voices: [
      { wave: 'sine', freq: 180, freqEnd: 90, dur: 0.1, decay: 20, gain: 0.9 },
      burst(0, 0.04, 0.5, 0.5),
      note(1319, 0.06, 0.2, { decay: 12, wave: 'triangle', gain: 0.5 }),
      note(1976, 0.12, 0.25, { decay: 10, gain: 0.4 }),
    ],
  },
  packDropRare: {
    level: 0.6,
    voices: [
      { wave: 'sine', freq: 160, freqEnd: 70, dur: 0.14, decay: 16, gain: 1 },
      burst(0, 0.05, 0.5, 0.5),
      note(1319, 0.06, 0.25, { decay: 10, wave: 'triangle', gain: 0.5 }),
      note(1976, 0.12, 0.3, { decay: 8, gain: 0.45 }),
      ...echo(twinkle(0.18, [2637, 3136, 3951], 0.045, 0.25), 2, 0.09, 0.4),
    ],
  },
  sealBreak: {
    level: 0.6,
    voices: [
      // Wax snap, stone crumble, a chime as the pack is freed.
      burst(0, 0.03, 0.9, 1),
      burst(0.03, 0.18, 0.35, 0.6, 10),
      { wave: 'sine', freq: 200, freqEnd: 100, dur: 0.1, decay: 20, gain: 0.7 },
      note(1568, 0.1, 0.3, { decay: 8, wave: 'triangle', gain: 0.5 }),
      note(2349, 0.16, 0.3, { decay: 10, gain: 0.3 }),
    ],
  },
  sealGilded: {
    level: 0.65,
    voices: [
      burst(0, 0.03, 0.9, 0.9),
      ...strike(0, 1200, 0.6, true, 0.8),
      note(1319, 0.08, 0.1, { decay: 10, wave: 'square', gain: 0.2 }),
      note(1760, 0.15, 0.35, { decay: 6, wave: 'square', gain: 0.2 }),
      ...echo(twinkle(0.2, [2637, 3520, 4186], 0.04, 0.25), 2, 0.09, 0.4),
    ],
  },
  sealPrismatic: {
    level: 0.75,
    voices: [
      burst(0, 0.04, 0.95, 0.9),
      ...strike(0, 1400, 0.6, false, 0.8),
      ...[1047, 1175, 1319, 1568, 1760, 2093, 2349].map((f, i) =>
        note(f, 0.08 + i * 0.045, 0.3, { decay: 8, wave: i % 2 ? 'triangle' : 'sine', gain: 0.4 }),
      ),
      {
        wave: 'sine',
        freq: 1047,
        freqEnd: 4186,
        at: 0.1,
        dur: 0.6,
        attack: 0.1,
        release: 0.3,
        gain: 0.15,
      },
      ...echo(twinkle(0.45, [3136, 3951, 4699, 5274], 0.04, 0.2), 2, 0.1, 0.4),
    ],
  },
  // Jeweler's Choice --------------------------------------------------------
  choiceOffer: {
    level: 0.45,
    voices: [0, 0.09, 0.18].flatMap<Voice>((at, i) => [
      { wave: 'noise', at, dur: 0.1, attack: 0.03, release: 0.05, tone: 0.35, gain: 0.4 },
      note([784, 988, 1175][i]!, at + 0.04, 0.3, { decay: 9, wave: 'triangle', gain: 0.5 }),
    ]),
  },
  choicePick: {
    level: 0.55,
    voices: [
      burst(0, 0.02, 0.8, 0.5),
      note(1175, 0, 0.15, { decay: 12, wave: 'triangle' }),
      note(1568, 0.07, 0.4, { decay: 6 }),
      note(2349, 0.07, 0.3, { decay: 10, gain: 0.3 }),
    ],
  },
  // Glints -------------------------------------------------------------------
  glintSpawn: {
    level: 0.35,
    voices: [
      {
        wave: 'sine',
        freq: 2637,
        dur: 0.6,
        attack: 0.08,
        release: 0.35,
        gain: 0.5,
        vibrato: { cents: 25, rate: 11 },
      },
      {
        wave: 'sine',
        freq: 3951,
        at: 0.05,
        dur: 0.5,
        attack: 0.08,
        release: 0.3,
        gain: 0.25,
        vibrato: { cents: 25, rate: 13 },
      },
      ...twinkle(0.12, [4186, 5274], 0.08, 0.2),
    ],
  },
  glintCatch: {
    level: 0.55,
    voices: [
      burst(0, 0.02, 0.9, 0.6),
      note(1760, 0, 0.12, { decay: 14, wave: 'triangle' }),
      note(2637, 0.05, 0.3, { decay: 8 }),
      {
        wave: 'sine',
        freq: 1760,
        freqEnd: 5274,
        at: 0.02,
        dur: 0.25,
        attack: 0.02,
        release: 0.1,
        gain: 0.2,
      },
      ...echo(twinkle(0.12, [3520, 4186, 5274], 0.035, 0.22), 2, 0.08, 0.4),
    ],
  },
  /** Strike prize: the glint hits the gem. Layered under glintCatch. */
  glintStrike: { level: 0.6, voices: [...impact(0, 75, 1), burst(0, 0.08, 0.9, 0.6)] },
  frenzyStart: {
    level: 0.7,
    voices: [
      { wave: 'saw', freq: 110, freqEnd: 440, dur: 0.5, attack: 0.05, release: 0.1, gain: 0.25 },
      { wave: 'sine', freq: 220, freqEnd: 880, dur: 0.5, attack: 0.05, release: 0.1, gain: 0.6 },
      { wave: 'noise', dur: 0.5, attack: 0.3, release: 0.1, tone: 0.25, gain: 0.4 },
      ...chord([523, 659, 784, 1047], 0.48, 0.6, 0.4, { wave: 'triangle' }),
      ...impact(0.48, 70, 0.6),
    ],
  },
  frenzyEnd: {
    level: 0.4,
    voices: [
      { wave: 'sine', freq: 880, freqEnd: 330, dur: 0.45, attack: 0.02, release: 0.2, gain: 0.5 },
      { wave: 'noise', dur: 0.4, attack: 0.05, release: 0.3, tone: 0.12, gain: 0.4 },
    ],
  },
  // Rarity layers: stacked on choice, craft and Radiant -----------------------
  sparkleRare: { level: 0.35, voices: twinkle(0, [3136, 3951, 4699], 0.05, 0.3) },
  sparkleEpic: {
    level: 0.5,
    voices: [
      ...impact(0, 80, 0.5),
      ...echo(twinkle(0.03, [2349, 2960, 3520, 4699], 0.04, 0.25), 2, 0.1, 0.4),
    ],
  },
  sparkleLegendary: {
    level: 0.6,
    voices: [
      ...impact(0, 65, 0.8),
      ...chord([523, 784, 1047], 0.02, 0.9, 0.3),
      ...echo(twinkle(0.06, [2093, 2637, 3136, 4186, 5274], 0.05, 0.25), 3, 0.12, 0.45),
    ],
  },
  // Trophies, milestones, Commissions -----------------------------------------
  trophyUnlock: {
    level: 0.7,
    voices: [
      ...strike(0, 1047, 0.7, true, 1.2),
      note(784, 0.1, 0.15, { decay: 8, wave: 'triangle' }),
      note(1047, 0.2, 0.15, { decay: 8, wave: 'triangle' }),
      note(1568, 0.3, 0.6, { decay: 3, wave: 'triangle' }),
      ...chord([523, 784], 0.3, 0.6, 0.3),
      ...echo(twinkle(0.35, [3136, 4186], 0.05, 0.2), 2, 0.1, 0.4),
    ],
  },
  trophyClaim: {
    level: 0.5,
    voices: [
      note(1319, 0, 0.08, { decay: 10, wave: 'square', gain: 0.3 }),
      note(1976, 0.07, 0.3, { decay: 6, wave: 'square', gain: 0.3 }),
      ...twinkle(0.1, [3136, 3951], 0.04, 0.2),
    ],
  },
  milestone: {
    level: 0.8,
    voices: [
      ...impact(0, 70, 0.7),
      ...[392, 523, 659, 784, 1047].map((f, i) =>
        note(f, i * 0.08, 0.3, { decay: 5, wave: 'triangle' }),
      ),
      ...chord([262, 523, 659, 784], 0.42, 1.0, 0.4),
      ...echo(twinkle(0.5, [2093, 2637, 3136, 4186], 0.05, 0.22), 3, 0.12, 0.45),
    ],
  },
  commissionDone: {
    level: 0.6,
    voices: [
      // Stamp, then a two-note "done".
      { wave: 'sine', freq: 150, freqEnd: 70, dur: 0.1, decay: 22, gain: 1 },
      burst(0, 0.05, 0.4, 0.7),
      note(880, 0.1, 0.15, { decay: 10, wave: 'triangle' }),
      note(1319, 0.2, 0.4, { decay: 6, wave: 'triangle' }),
    ],
  },
  crateReady: {
    level: 0.7,
    voices: [
      // Latch clack, lid creak up, chord.
      ...strike(0, 600, 0.6, true, 0.6),
      burst(0, 0.03, 0.8, 0.8),
      {
        wave: 'saw',
        freq: 180,
        freqEnd: 360,
        at: 0.05,
        dur: 0.25,
        attack: 0.05,
        release: 0.1,
        gain: 0.12,
      },
      ...[523, 659, 784, 1047].map((f, i) =>
        note(f, 0.2 + i * 0.07, 0.3, { decay: 6, wave: 'triangle' }),
      ),
      ...chord([523, 659, 784], 0.48, 0.7, 0.3),
    ],
  },
  // Workshop -----------------------------------------------------------------
  gemCraft: {
    level: 0.7,
    voices: [
      // Two hammer strikes on the anvil, then the gem rings.
      ...strike(0, 520, 0.9, true, 0.8),
      burst(0, 0.03, 0.9, 0.8),
      ...strike(0.18, 560, 1, true, 1),
      burst(0.18, 0.03, 0.9, 0.9),
      { wave: 'sine', freq: 120, freqEnd: 60, at: 0.18, dur: 0.15, decay: 18, gain: 0.8 },
      note(1568, 0.36, 0.5, { decay: 4 }),
      note(2349, 0.36, 0.4, { decay: 6, gain: 0.35 }),
    ],
  },
  gemRadiant: {
    level: 0.85,
    voices: [
      // Swelling shimmer, a bright bloom, then a long ring.
      ...[523, 659, 784, 988, 1175].map<Voice>((f, i) => ({
        wave: i % 2 ? 'triangle' : 'sine',
        freq: f,
        dur: 1.7,
        attack: 0.5,
        release: 0.9,
        gain: 0.45,
        vibrato: { cents: 10, rate: 6 },
      })),
      { wave: 'sine', freq: 1047, freqEnd: 4186, dur: 0.6, attack: 0.4, release: 0.15, gain: 0.25 },
      { wave: 'noise', dur: 0.6, attack: 0.5, release: 0.1, tone: 0.3, gain: 0.3 },
      ...impact(0.55, 60, 0.7),
      ...echo(twinkle(0.6, [2093, 2637, 3136, 3951, 4699, 5274], 0.05, 0.22), 4, 0.13, 0.5),
    ],
  },
} as const satisfies Record<string, ClipSpec>;

export type Phase1ClipId = keyof typeof PHASE1_CLIPS;
