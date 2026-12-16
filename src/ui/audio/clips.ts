/**
 * Placeholder clip definitions and the event-to-clip map. Replace a clip here
 * (or point it at a real file later) without touching game code.
 */
import type { GameEventName } from '@facet/engine';
import { EVENT_NAMES } from '@facet/engine';
import type { ClipSpec, Voice } from './synth';
import { echo, impact, note, twinkle } from './voices';
import { PHASE1_CLIPS } from './clips-phase1';
import { PHASE2_CLIPS } from './clips-phase2';
import { TURRET_CLIPS } from './clips-turrets';
import { REALM_CLIPS } from './clips-realms';
import { ULT_CLIPS } from './clips-ults';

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
      ...twinkle(0.12, [3136, 3951], 0.06, 0.18),
    ],
  },
  revealEpic: {
    level: 0.85,
    voices: [
      { wave: 'sine', freq: 110, freqEnd: 38, dur: 0.4, decay: 7, gain: 1 },
      { wave: 'noise', dur: 0.1, attack: 0.001, release: 0.06, tone: 0.5, gain: 0.5 },
      { wave: 'saw', freq: 220, freqEnd: 110, dur: 0.25, decay: 12, gain: 0.35 },
      note(1760, 0.05, 0.3, { decay: 10, gain: 0.25 }),
      ...impact(0, 70, 0.6),
      ...echo(twinkle(0.08, [2349, 2960, 3520, 4699], 0.04, 0.2), 2, 0.1, 0.4),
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
      ...impact(0, 85, 0.8),
      ...echo(twinkle(0.5, [2093, 2637, 3136, 4186, 5274], 0.05, 0.22), 3, 0.12, 0.45),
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
      ...impact(0, 60, 1),
      ...impact(0.9, 50, 0.5),
      ...echo(twinkle(0.4, [1568, 2093, 2637, 3136, 4186, 5274, 6272], 0.06, 0.2), 4, 0.14, 0.5),
    ],
  },
  cardNew: {
    level: 0.5,
    voices: [
      note(1568, 0, 0.12, { decay: 15 }),
      note(2093, 0.08, 0.25, { decay: 10 }),
      ...echo(twinkle(0.14, [2637, 3136, 4186], 0.04, 0.3), 2, 0.09, 0.4),
    ],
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
  // UI-only clips (no engine event): played through audio.playClip.
  mineTap: {
    level: 0.5,
    voices: [
      { wave: 'noise', dur: 0.025, attack: 0.001, release: 0.015, tone: 0.8, gain: 0.6 },
      note(1568, 0, 0.09, { decay: 40, wave: 'triangle' }),
      note(3136, 0, 0.06, { decay: 60, gain: 0.25 }),
      { wave: 'sine', freq: 190, freqEnd: 110, dur: 0.09, decay: 30, gain: 0.7 },
    ],
  },
  collect: {
    level: 0.4,
    voices: [
      note(1760, 0, 0.25, { decay: 14 }),
      note(2637, 0, 0.2, { decay: 20, gain: 0.4 }),
      note(3520, 0.02, 0.15, { decay: 26, gain: 0.15, wave: 'triangle' }),
    ],
  },
  // A card flicks out of the pack: paper snap with a short pitched tick.
  deal: {
    level: 0.4,
    voices: [
      { wave: 'noise', dur: 0.05, attack: 0.001, release: 0.035, tone: 0.5, decay: 30 },
      { wave: 'noise', dur: 0.02, attack: 0.001, release: 0.012, tone: 0.95, gain: 0.5 },
      note(990, 0, 0.06, { decay: 55, gain: 0.35, wave: 'triangle' }),
    ],
  },
  whoosh: {
    level: 0.35,
    voices: [
      { wave: 'noise', dur: 0.3, attack: 0.1, release: 0.15, tone: 0.12 },
      { wave: 'noise', dur: 0.22, at: 0.04, attack: 0.08, release: 0.1, tone: 0.4, gain: 0.3 },
    ],
  },
  charge: {
    level: 0.5,
    voices: [
      { wave: 'sine', freq: 220, freqEnd: 880, dur: 0.75, attack: 0.55, release: 0.12 },
      { wave: 'saw', freq: 110, freqEnd: 440, dur: 0.75, attack: 0.6, release: 0.12, gain: 0.18 },
      { wave: 'noise', dur: 0.75, attack: 0.6, release: 0.1, tone: 0.2, gain: 0.35 },
      {
        wave: 'sine',
        freq: 55,
        dur: 0.75,
        attack: 0.3,
        release: 0.15,
        gain: 0.5,
        vibrato: { cents: 40, rate: 9 },
      },
    ],
  },
  ...PHASE1_CLIPS,
  ...PHASE2_CLIPS,
  ...TURRET_CLIPS,
  ...REALM_CLIPS,
  ...ULT_CLIPS,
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
  // Phase 1 (X8). Payload-aware variants and layers live in EVENT_CLIP_VARIANTS.
  'lode.crack': 'crack2',
  'lode.break': 'lodeBreak',
  'boss.start': 'bossArrive',
  'boss.win': 'bossDefeat',
  'boss.fail': 'bossRetreat',
  'pack.granted': 'packDrop',
  'glint.spawn': 'glintSpawn',
  'glint.catch': 'glintCatch',
  'frenzy.start': 'frenzyStart',
  'frenzy.end': 'frenzyEnd',
  'seal.crack': 'sealBreak',
  'choice.offered': 'choiceOffer',
  'choice.picked': 'choicePick',
  // Boosters (schema 9): the forming overlay plays its own layered moment.
  'booster.fragment': 'collect',
  'booster.offered': 'choiceOffer',
  'booster.formed': 'revealLegendary',
  'trophy.unlocked': 'trophyUnlock',
  'trophy.claimed': 'trophyClaim',
  'milestone.claimed': 'milestone',
  'commission.done': 'commissionDone',
  'crate.ready': 'crateReady',
  'gem.crafted': 'gemCraft',
  'gem.radiant': 'gemRadiant',
  // Phase 2 (Y6). Variants in EVENT_CLIP_VARIANTS; fire sounds in fire.ts.
  'hardpoint.open': 'hardpointOpen',
  // Hardpoint ults (H3): per-type stings in EVENT_CLIP_VARIANTS.
  'ult.ready': 'ultReady',
  'ult.fire': 'ultGatling',
  'ult.end': 'ultEnd',
  'emplacement.placed': 'emplacementPlaced',
  'emplacement.unlocked': 'emplacementUnlocked',
  'fusion.slam': 'fusionSlam',
  'auto.turret': 'autoTurret',
  'auto.pack': 'autoPack',
  'colossus.arrive': 'colossusArrive',
  'colossus.crack': 'colossusCrack',
  'colossus.defeat': 'colossusFall',
  // Turret expansion (T9). Variants in EVENT_CLIP_VARIANTS; the fire bed in fire.ts.
  'socket.open': 'socketOpen',
  'socket.set': 'socketLumen',
  'mark.bought': 'markBoltDown',
  'volley.ready': 'volleyReady',
  'volley.fire': 'volleySlam',
  'volley.end': 'volleyEnd',
  // The only Seam sound: the Mine's buy button and the Foreman both reach it through the event.
  'seam.struck': 'seamRankUp',
  // Elemental Realms (E8). Realm stings layer on in EVENT_CLIP_VARIANTS; rule cues in realm-cues.ts.
  'attune.start': 'attuneStart',
  'attune.done': 'attuneArrive',
  'sigil.earned': 'sigilEarned',
  'seed.planted': 'seedPlant',
  'seed.ripe': 'seedRipe',
  'essence.perk': 'essencePerk',
};

/** Minimum gap between two plays of the same event, ms. Spammy HUD events are throttled. */
export const EVENT_THROTTLE_MS: Partial<Record<GameEventName, number>> = {
  // Idle income ticks every 100 ms; a soft tick every 1.5 s is presence, not noise.
  'hud.dust.tick': 1500,
  'hud.shards.count': 60,
  'pack.hover': 150,
  'card.flip': 30,
  // Late-game damage can break several lodes a second; keep it a rhythm, not a roar.
  'lode.crack': 90,
  'lode.break': 160,
  'pack.granted': 120,
  'trophy.claimed': 80,
  // Automation is background: at most one soft tick per second each.
  'auto.turret': 1000,
  'auto.pack': 1000,
  // A bulk open can chain several fusions; the grid spaces them, this is a floor.
  'fusion.slam': 60,
  // A bulk buy or the Foreman can strike several Seams in one step: one fanfare.
  'seam.struck': 400,
  'mark.bought': 120,
  'socket.set': 60,
  'volley.end': 200,
  // Seeds drop from broken lodes, which late game break several a second.
  'seed.planted': 250,
  'seed.ripe': 200,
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
