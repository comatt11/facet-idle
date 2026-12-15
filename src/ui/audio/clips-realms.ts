/**
 * Elemental Realms clips (E8): Attune, Sigils, Seeds, Essence perks, the six
 * element voices and the realm rule cues. Same synth as X8, Y6 and T9.
 *
 * Every realm has one element voice, used at three sizes:
 * - hit: a short tail layered on lode cracks and breaks in the realm's layer
 *   (crackle, splash, chime, rustle, hiss, clang; the plan's "realm-layer hit
 *   variants"). Quiet: cracks repeat many times a minute.
 * - sting: layered on a card reveal of that family's gems.
 * - socket: the socket latch with the element tail, like the surface families.
 * The Attune, arrival and Sigil clips are element-neutral; event-variants.ts
 * layers the realm's sting on top so six realms share three big clips.
 */
import type { ElementalFamily } from '@facet/content';
import { withRealmFamilies } from '@facet/content';
import type { ClipSpec, Voice } from './synth';
import { burst, chord, echo, fragments, impact, note, strike, twinkle } from './voices';

/** One element voice at `at`, scaled by `gain`; `size` 0..1 stretches it from hit to sting. */
type ElementVoice = (at: number, gain: number, size: number) => Voice[];

/** One voice per realm, named for its emblem family (clip ids keep those names). */
type VoiceId = 'blaze' | 'torrent' | 'rime' | 'bloom' | 'mirage' | 'alloy';

const ELEMENT: Record<VoiceId, ElementVoice> = {
  // Blaze (Fire): crackle over a warm roar.
  blaze: (at, g, s) => [
    ...[0, 0.025, 0.06, 0.1, 0.13, 0.19, 0.24]
      .slice(0, 3 + Math.round(4 * s))
      .map((d, i) => burst(at + d, 0.014, 0.75, g * (0.55 - i * 0.05))),
    {
      wave: 'noise',
      at,
      dur: 0.18 + 0.4 * s,
      attack: 0.04,
      release: 0.12 + 0.2 * s,
      tone: 0.18,
      gain: 0.45 * g,
    },
    {
      wave: 'saw',
      freq: 110,
      freqEnd: 165,
      at,
      dur: 0.2 + 0.35 * s,
      attack: 0.03,
      decay: 5,
      gain: 0.22 * g,
    },
  ],
  // Torrent (Water): a splash and rising bloops.
  torrent: (at, g, s) => [
    burst(at, 0.09 + 0.1 * s, 0.55, 0.6 * g, 14),
    ...[0, 0.05, 0.11, 0.16].slice(0, 2 + Math.round(2 * s)).map<Voice>((d, i) => ({
      wave: 'sine',
      freq: 320 + i * 90,
      freqEnd: 900 + i * 220,
      at: at + 0.02 + d,
      dur: 0.07,
      attack: 0.004,
      release: 0.03,
      gain: 0.5 * g,
    })),
    {
      wave: 'noise',
      at,
      dur: 0.25 + 0.3 * s,
      attack: 0.02,
      release: 0.2,
      tone: 0.3,
      decay: 4,
      gain: 0.25 * g,
    },
  ],
  // Rime (Ice): a glassy chime and a frost crackle.
  rime: (at, g, s) => [
    ...strike(at, 1760, 0.8 * g, false, 0.6 + s),
    note(3520, at + 0.01, 0.3 + 0.5 * s, { decay: 6, wave: 'triangle', gain: 0.25 * g }),
    note(3536, at + 0.01, 0.3 + 0.5 * s, { decay: 6, gain: 0.2 * g }),
    ...fragments(at + 0.03, 3 + Math.round(4 * s), 0.12 + 0.15 * s, 4000, 7000, 0.18 * g),
  ],
  // Bloom (Nature): a leaf rustle and a wooden knock.
  bloom: (at, g, s) => [
    ...[0, 0.035, 0.08, 0.12, 0.17]
      .slice(0, 3 + Math.round(2 * s))
      .map((d, i) => burst(at + d, 0.04, 0.45 + (i % 2) * 0.15, g * 0.35, 18)),
    note(392, at, 0.18, { decay: 22, gain: 0.55 * g }),
    note(587, at + 0.07, 0.18 + 0.2 * s, { decay: 14, gain: 0.35 * g * (0.5 + s) }),
  ],
  // Mirage (Sand): a falling hiss with a heat shimmer.
  mirage: (at, g, s) => [
    {
      wave: 'noise',
      at,
      dur: 0.25 + 0.45 * s,
      attack: 0.05,
      release: 0.2 + 0.2 * s,
      tone: 0.62,
      decay: 3,
      gain: 0.5 * g,
    },
    {
      wave: 'sine',
      freq: 660,
      freqEnd: 440,
      at,
      dur: 0.25 + 0.45 * s,
      attack: 0.06,
      release: 0.2,
      gain: 0.18 * g,
      vibrato: { cents: 30, rate: 7 },
    },
  ],
  // Alloy (Metal): a bright anvil clang.
  alloy: (at, g, s) => [
    ...strike(at, 523, 0.9 * g, true, 0.7 + 0.9 * s),
    burst(at, 0.015, 0.95, 0.6 * g),
    { wave: 'sine', freq: 131, freqEnd: 98, at, dur: 0.15, decay: 20, gain: 0.5 * g },
  ],
};

const hit = (f: VoiceId): ClipSpec => ({ level: 0.4, voices: ELEMENT[f](0, 1, 0) });
const sting = (f: VoiceId): ClipSpec => ({ level: 0.6, voices: ELEMENT[f](0, 1, 1) });

/** The socket latch from clips-turrets, then the element. */
const latch = (at: number, freq = 1800, gain = 1): Voice[] => [
  burst(at, 0.012, 0.95, 0.7 * gain),
  { wave: 'square', freq, freqEnd: freq * 0.7, at, dur: 0.025, decay: 90, gain: 0.25 * gain },
  { wave: 'sine', freq: freq / 6, freqEnd: freq / 10, at, dur: 0.05, decay: 50, gain: 0.5 * gain },
];
const socket = (f: VoiceId): ClipSpec => ({
  level: 0.6,
  voices: [...latch(0), ...latch(0.05, 2400, 0.6), ...ELEMENT[f](0.06, 0.8, 0.5)],
});

/** A rising resonance: the collection spinning up before the drop. */
const riser = (at: number, dur: number, from: number, to: number, gain = 0.3): Voice[] => [
  { wave: 'sine', freq: from, freqEnd: to, at, dur, attack: dur * 0.7, release: 0.15, gain },
  {
    wave: 'triangle',
    freq: from * 1.5,
    freqEnd: to * 1.5,
    at,
    dur,
    attack: dur * 0.8,
    release: 0.15,
    gain: gain * 0.4,
    vibrato: { cents: 10, rate: 6 },
  },
  { wave: 'noise', at, dur, attack: dur * 0.9, release: 0.1, tone: 0.45, gain: gain * 0.5 },
];

export const REALM_CLIPS = {
  // Attune ------------------------------------------------------------------
  /**
   * Attune confirmed (attune.start): the surface collection spins up into a
   * rising shimmer, then the floor drops away (sub fall at 1.45 s). E7's
   * sequence runs 4 to 6 s; attuneArrive and the realm sting cover the landing.
   */
  attuneStart: {
    level: 0.8,
    voices: [
      ...riser(0, 1.45, 196, 784, 0.35),
      ...echo(twinkle(0.2, [1568, 1976, 2349, 2637, 3136, 3520], 0.16, 0.14), 1, 0.08, 0.5),
      { wave: 'sine', freq: 98, freqEnd: 24, at: 1.45, dur: 0.5, attack: 0.005, decay: 3, gain: 1 },
      burst(1.45, 0.4, 0.2, 0.5, 6),
    ],
  },
  /** The realm takes hold (attune.done): a wide open fifth over a low bloom. */
  attuneArrive: {
    level: 0.85,
    voices: [
      ...impact(0, 70, 0.7),
      ...chord([131, 196, 262, 392, 523], 0.05, 1.6, 0.32, { vibrato: { cents: 4, rate: 4 } }),
      note(784, 0.3, 1.2, { decay: 2, wave: 'triangle', gain: 0.3 }),
      note(1175, 0.45, 1.0, { decay: 3, wave: 'triangle', gain: 0.2 }),
    ],
  },
  /** A realm's Complete set: a seal stamped and a rising four-note crown. */
  sigilEarned: {
    level: 0.85,
    voices: [
      ...strike(0, 330, 0.8, true, 1.4),
      ...impact(0, 80, 0.6),
      ...[523, 659, 784, 1047].map((f, i) =>
        note(f, 0.18 + i * 0.11, 0.9 - i * 0.1, { decay: 3, wave: 'triangle', gain: 0.5 }),
      ),
      ...chord([262, 392, 523], 0.52, 1.1, 0.22),
      ...echo(twinkle(0.6, [2093, 2637, 3136, 4186], 0.05, 0.2), 2, 0.12, 0.45),
    ],
  },
  /** An Essence perk bought: a deep glass resonance, rarer and slower than upgradeBuy. */
  essencePerk: {
    level: 0.7,
    voices: [
      ...strike(0, 220, 0.9, false, 1.6),
      ...chord([220, 330, 440], 0.04, 0.9, 0.25, { vibrato: { cents: 5, rate: 5 } }),
      ...twinkle(0.25, [1760, 2217, 2637], 0.07, 0.18),
    ],
  },
  // Growth ------------------------------------------------------------------
  /** A Seed drops into the soil: soft thump and a sprout tick. */
  seedPlant: {
    level: 0.5,
    voices: [
      { wave: 'sine', freq: 160, freqEnd: 90, dur: 0.12, decay: 25, gain: 0.8 },
      burst(0, 0.05, 0.35, 0.4, 20),
      note(880, 0.09, 0.12, { decay: 30, wave: 'triangle', gain: 0.35 }),
    ],
  },
  /** Ripe Seeds pop open and bloom into packs. */
  seedRipe: {
    level: 0.7,
    voices: [
      ...[0, 0.07, 0.13].map<Voice>((d, i) => ({
        wave: 'sine',
        freq: 300 + i * 60,
        freqEnd: 1100 + i * 200,
        at: d,
        dur: 0.06,
        attack: 0.003,
        release: 0.03,
        gain: 0.6,
      })),
      ...ELEMENT.bloom(0.12, 0.8, 1),
      ...chord([523, 659, 784], 0.2, 0.6, 0.18),
    ],
  },
  // Realm rule cues (realm-cues.ts watches state for these) -----------------
  /** Burn stacks flare past a step. */
  burnFlare: { level: 0.45, voices: ELEMENT.blaze(0, 1, 0.6) },
  /** Flow: overkill damage carries into the next lode. A whoosh that lands. */
  flowCarry: {
    level: 0.45,
    voices: [
      { wave: 'noise', dur: 0.28, attack: 0.18, release: 0.08, tone: 0.4, gain: 0.6 },
      { wave: 'sine', freq: 250, freqEnd: 700, dur: 0.26, attack: 0.15, release: 0.08, gain: 0.3 },
      ...ELEMENT.torrent(0.24, 0.7, 0),
    ],
  },
  /** Freeze: a weak-point tap locks the boss timer in ice. */
  freezeLock: {
    level: 0.6,
    voices: [
      burst(0, 0.02, 0.95, 0.7),
      { wave: 'triangle', freq: 2637, freqEnd: 1319, dur: 0.12, decay: 18, gain: 0.35 },
      ...ELEMENT.rime(0.03, 1, 0.8),
    ],
  },
  /** Freeze: the timer thaws and runs again. A soft drip. */
  freezeThaw: {
    level: 0.35,
    voices: [
      { wave: 'sine', freq: 1200, freqEnd: 500, dur: 0.1, attack: 0.004, release: 0.05, gain: 0.5 },
      burst(0.02, 0.06, 0.5, 0.25, 20),
    ],
  },
  /** Erosion: an Armored boss's plating crumbles away. */
  erosionShed: {
    level: 0.7,
    voices: [
      ...strike(0, 196, 0.6, true, 0.6),
      ...fragments(0.05, 9, 0.5, 180, 900, 0.3),
      ...ELEMENT.mirage(0.05, 1, 1),
      { wave: 'sine', freq: 90, freqEnd: 40, dur: 0.4, decay: 6, gain: 0.6 },
    ],
  },
  /** Temper: a hardpoint earns a chevron in Metal's heat. Hammer, then quench. */
  temperChevron: {
    level: 0.55,
    voices: [
      ...ELEMENT.alloy(0, 1, 0.4),
      {
        wave: 'noise',
        at: 0.16,
        dur: 0.3,
        attack: 0.01,
        release: 0.2,
        tone: 0.75,
        decay: 8,
        gain: 0.35,
      },
      note(1568, 0.18, 0.3, { decay: 8, wave: 'triangle', gain: 0.25 }),
    ],
  },
  // Element voices ----------------------------------------------------------
  hitBlaze: hit('blaze'),
  hitTorrent: hit('torrent'),
  hitRime: hit('rime'),
  hitBloom: hit('bloom'),
  hitMirage: hit('mirage'),
  hitAlloy: hit('alloy'),
  stingBlaze: sting('blaze'),
  stingTorrent: sting('torrent'),
  stingRime: sting('rime'),
  stingBloom: sting('bloom'),
  stingMirage: sting('mirage'),
  stingAlloy: sting('alloy'),
  socketBlaze: socket('blaze'),
  socketTorrent: socket('torrent'),
  socketRime: socket('rime'),
  socketBloom: socket('bloom'),
  socketMirage: socket('mirage'),
  socketAlloy: socket('alloy'),
} satisfies Record<string, ClipSpec>;

export type RealmClipId = keyof typeof REALM_CLIPS;

/** Layer hit per elemental family (lode cracks and breaks in a realm layer). */
export const HIT_CLIPS: Record<ElementalFamily, RealmClipId> = withRealmFamilies({
  fire: 'hitBlaze',
  water: 'hitTorrent',
  ice: 'hitRime',
  nature: 'hitBloom',
  sand: 'hitMirage',
  metal: 'hitAlloy',
});

/** Reveal and Attune sting per elemental family. */
export const STING_CLIPS: Record<ElementalFamily, RealmClipId> = withRealmFamilies({
  fire: 'stingBlaze',
  water: 'stingTorrent',
  ice: 'stingRime',
  nature: 'stingBloom',
  sand: 'stingMirage',
  metal: 'stingAlloy',
});

/** Socket click per elemental family. */
export const ELEMENTAL_SOCKET_CLIPS: Record<ElementalFamily, RealmClipId> = withRealmFamilies({
  fire: 'socketBlaze',
  water: 'socketTorrent',
  ice: 'socketRime',
  nature: 'socketBloom',
  sand: 'socketMirage',
  metal: 'socketAlloy',
});
