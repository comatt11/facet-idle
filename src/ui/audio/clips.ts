/**
 * Placeholder clip definitions and the event-to-clip map. Replace a clip here
 * (or point it at a real file later) without touching game code.
 */
import type { GameEventName } from '@facet/engine';
import { EVENT_NAMES } from '@facet/engine';
import type { ClipSpec, Voice } from './synth';

const note = (freq: number, at: number, dur: number, extra: Partial<Voice> = {}): Voice => ({
  wave: 'sine',
  freq,
  at,
  dur,
  decay: 6,
  ...extra,
});

export const CLIPS = {
  hover: { level: 0.35, voices: [note(880, 0, 0.06, { decay: 30 })] },
  tellRare: {
    level: 0.5,
    voices: [
      { wave: 'sine', freq: 440, freqEnd: 880, dur: 0.3, attack: 0.03, release: 0.1 },
      {
        wave: 'triangle',
        freq: 880,
        freqEnd: 1760,
        dur: 0.3,
        attack: 0.1,
        release: 0.1,
        gain: 0.3,
      },
    ],
  },
  tellEpic: {
    level: 0.6,
    voices: [
      { wave: 'sine', freq: 330, freqEnd: 990, dur: 0.4, attack: 0.03, release: 0.15 },
      { wave: 'saw', freq: 165, freqEnd: 330, dur: 0.4, attack: 0.1, release: 0.15, gain: 0.25 },
      { wave: 'sine', freq: 55, dur: 0.4, attack: 0.01, release: 0.2, gain: 0.6 },
    ],
  },
  tear: {
    level: 0.7,
    voices: [
      { wave: 'noise', dur: 0.22, attack: 0.005, release: 0.12, tone: 0.35, decay: 8 },
      { wave: 'noise', dur: 0.08, attack: 0.002, release: 0.05, tone: 0.9, gain: 0.5 },
      { wave: 'sine', freq: 120, freqEnd: 50, dur: 0.18, decay: 14, gain: 0.8 },
    ],
  },
  flip: {
    level: 0.5,
    voices: [
      { wave: 'noise', dur: 0.035, attack: 0.001, release: 0.02, tone: 0.6 },
      note(1400, 0, 0.05, { decay: 60, gain: 0.5 }),
    ],
  },
  revealCommon: { level: 0.25, voices: [note(600, 0, 0.05, { decay: 50 })] },
  revealUncommon: {
    level: 0.5,
    voices: [note(1047, 0, 0.35, { decay: 7 }), note(2094, 0, 0.25, { decay: 12, gain: 0.3 })],
  },
  revealRare: {
    level: 0.6,
    voices: [
      { wave: 'sine', freq: 659, freqEnd: 1319, dur: 0.4, attack: 0.01, release: 0.2, decay: 3 },
      {
        wave: 'triangle',
        freq: 1319,
        freqEnd: 2637,
        dur: 0.4,
        attack: 0.05,
        release: 0.2,
        decay: 4,
        gain: 0.3,
      },
      note(2637, 0.3, 0.3, { decay: 8, gain: 0.4 }),
    ],
  },
  revealEpic: {
    level: 0.85,
    voices: [
      { wave: 'sine', freq: 110, freqEnd: 38, dur: 0.4, decay: 7, gain: 1 },
      { wave: 'noise', dur: 0.1, attack: 0.001, release: 0.06, tone: 0.5, gain: 0.5 },
      { wave: 'saw', freq: 220, freqEnd: 110, dur: 0.25, decay: 12, gain: 0.35 },
      note(1760, 0.05, 0.3, { decay: 10, gain: 0.25 }),
    ],
  },
  revealLegendary: {
    level: 0.85,
    voices: [
      note(523, 0, 0.3, { decay: 4, wave: 'triangle' }),
      note(659, 0.12, 0.3, { decay: 4, wave: 'triangle' }),
      note(784, 0.24, 0.5, { decay: 3, wave: 'triangle' }),
      note(1047, 0.36, 0.7, { decay: 2.5 }),
      note(2094, 0.36, 0.7, { decay: 4, gain: 0.3 }),
      { wave: 'sine', freq: 131, at: 0.36, dur: 0.7, attack: 0.02, release: 0.3, gain: 0.6 },
    ],
  },
  revealMythic: {
    level: 0.9,
    voices: [
      ...[262, 330, 392, 494, 587].map<Voice>((f, i) => ({
        wave: i % 2 ? 'triangle' : 'sine',
        freq: f,
        dur: 1.8,
        attack: 0.25,
        release: 0.8,
        gain: 0.6,
        vibrato: { cents: 6, rate: 5 },
      })),
      { wave: 'sine', freq: 65, dur: 1.8, attack: 0.3, release: 0.8, gain: 0.8 },
      {
        wave: 'sine',
        freq: 1175,
        freqEnd: 2349,
        at: 0.3,
        dur: 1.2,
        attack: 0.3,
        release: 0.6,
        gain: 0.25,
      },
    ],
  },
  cardNew: {
    level: 0.5,
    voices: [note(1568, 0, 0.12, { decay: 15 }), note(2093, 0.08, 0.25, { decay: 10 })],
  },
  shatter: {
    level: 0.7,
    voices: [
      { wave: 'noise', dur: 0.12, attack: 0.001, release: 0.08, tone: 0.95, gain: 0.7 },
      ...[3136, 4186, 3520, 4699, 5274].map<Voice>((f, i) => ({
        wave: 'triangle',
        freq: f,
        at: 0.02 + i * 0.045,
        dur: 0.18,
        decay: 18,
        gain: 0.5,
      })),
    ],
  },
  dustTick: { level: 0.15, voices: [note(1760, 0, 0.025, { decay: 80 })] },
  shardsCount: { level: 0.3, voices: [note(2200, 0, 0.04, { decay: 60, wave: 'triangle' })] },
  upgradeBuy: {
    level: 0.55,
    voices: [
      note(392, 0, 0.12, { decay: 10, wave: 'triangle' }),
      note(523, 0.1, 0.3, { decay: 7, wave: 'triangle' }),
    ],
  },
  setComplete: {
    level: 0.75,
    voices: [
      ...[523, 659, 784, 1047].map((f, i) => note(f, i * 0.09, 0.25, { decay: 6 })),
      { wave: 'sine', freq: 523, at: 0.36, dur: 0.8, attack: 0.05, release: 0.4, gain: 0.5 },
      { wave: 'sine', freq: 784, at: 0.36, dur: 0.8, attack: 0.05, release: 0.4, gain: 0.4 },
      { wave: 'sine', freq: 1319, at: 0.36, dur: 0.8, attack: 0.05, release: 0.4, gain: 0.3 },
    ],
  },
  refineStart: {
    level: 0.7,
    voices: [
      { wave: 'noise', dur: 1.0, attack: 0.3, release: 0.4, tone: 0.08 },
      { wave: 'sine', freq: 55, freqEnd: 220, dur: 1.0, attack: 0.2, release: 0.3, gain: 0.8 },
      { wave: 'saw', freq: 110, freqEnd: 440, dur: 1.0, attack: 0.4, release: 0.3, gain: 0.2 },
    ],
  },
  refineDone: {
    level: 0.85,
    voices: [
      ...[131, 196, 262, 330, 392, 523].map<Voice>((f) => ({
        wave: 'sine',
        freq: f,
        dur: 1.6,
        attack: 0.05,
        release: 0.9,
        gain: 0.6,
      })),
      ...[1047, 1319, 1568, 2093].map((f, i) =>
        note(f, 0.1 + i * 0.07, 0.6, { decay: 4, gain: 0.3 }),
      ),
      { wave: 'noise', dur: 0.3, attack: 0.005, release: 0.25, tone: 0.3, gain: 0.3 },
    ],
  },
  packOpened: {
    level: 0.4,
    voices: [note(784, 0, 0.1, { decay: 12 }), note(1047, 0.07, 0.2, { decay: 9 })],
  },
  coin: {
    level: 0.5,
    voices: [
      note(1319, 0, 0.08, { decay: 10, wave: 'square', gain: 0.3 }),
      note(1760, 0.07, 0.3, { decay: 6, wave: 'square', gain: 0.3 }),
    ],
  },
  tierUnlocked: {
    level: 0.75,
    voices: [
      ...[392, 523, 659, 784].map((f, i) => note(f, i * 0.11, 0.3, { decay: 5, wave: 'triangle' })),
      note(1047, 0.44, 0.7, { decay: 3 }),
    ],
  },
  key: {
    level: 0.5,
    voices: [
      note(2637, 0, 0.1, { decay: 12, wave: 'triangle' }),
      note(3520, 0.06, 0.25, { decay: 9, wave: 'triangle' }),
    ],
  },
  achievement: {
    level: 0.6,
    voices: [
      note(659, 0, 0.12, { decay: 8, wave: 'triangle' }),
      note(880, 0.1, 0.12, { decay: 8, wave: 'triangle' }),
      note(1319, 0.2, 0.4, { decay: 5, wave: 'triangle' }),
    ],
  },
} as const satisfies Record<string, ClipSpec>;

export type ClipId = keyof typeof CLIPS;

/** Every engine event maps to a clip, including the non-sound-hook events. */
export const EVENT_CLIPS: Record<GameEventName, ClipId> = {
  'pack.hover': 'hover',
  'pack.tell.rare': 'tellRare',
  'pack.tell.epic': 'tellEpic',
  'pack.tear': 'tear',
  'card.flip': 'flip',
  'card.reveal.common': 'revealCommon',
  'card.reveal.uncommon': 'revealUncommon',
  'card.reveal.rare': 'revealRare',
  'card.reveal.epic': 'revealEpic',
  'card.reveal.legendary': 'revealLegendary',
  'card.reveal.mythic': 'revealMythic',
  'card.new': 'cardNew',
  'card.shatter': 'shatter',
  'hud.dust.tick': 'dustTick',
  'hud.shards.count': 'shardsCount',
  'upgrade.buy': 'upgradeBuy',
  'set.complete': 'setComplete',
  'refine.start': 'refineStart',
  'refine.done': 'refineDone',
  'pack.opened': 'packOpened',
  'pack.bought': 'coin',
  'tier.unlocked': 'tierUnlocked',
  'key.dropped': 'key',
  'achievement.unlocked': 'achievement',
};

/** Minimum gap between two plays of the same event, ms. Spammy HUD events are throttled. */
export const EVENT_THROTTLE_MS: Partial<Record<GameEventName, number>> = {
  'hud.dust.tick': 250,
  'hud.shards.count': 60,
  'pack.hover': 150,
  'card.flip': 30,
};

export const SOUND_EVENTS: readonly GameEventName[] = EVENT_NAMES;

/**
 * Ambient music loop, 8 s. Two soft chords with a slow crossfade; detuned
 * sines so it does not sound like a test tone. Rendered once, looped forever.
 */
const pad = (freqs: number[], at: number, dur: number): Voice[] =>
  freqs.flatMap<Voice>((f) => [
    { wave: 'sine', freq: f, at, dur, attack: 1.2, release: 1.2, gain: 0.5 },
    { wave: 'triangle', freq: f * 1.003, at, dur, attack: 1.5, release: 1.2, gain: 0.12 },
  ]);

export const MUSIC_LOOP: ClipSpec = {
  level: 0.5,
  voices: [
    ...pad([131, 196, 262, 330], 0, 4.4),
    ...pad([110, 165, 262, 392], 3.6, 4.4),
    { wave: 'sine', freq: 65, dur: 8, attack: 1, release: 1, gain: 0.3 },
  ],
};
