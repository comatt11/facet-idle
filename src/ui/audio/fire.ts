/**
 * Per-type turret fire sounds (Y6) for the emplacement ring (Y2).
 *
 * Shots are not engine events: the ring renders bolts from time, so it plays
 * these itself. Use the hook:
 *
 *   const fire = useFireSound();
 *   fire.shot('gatling', { ramp: 0.6 });   // on each drawn shot
 *   fire.impact('mortar');                  // when a mortar shell lands
 *
 * Shots are throttled per type and in total, so a full ring at max fire rate
 * stays a rhythm and never a wall of noise. Each shot gets a small
 * deterministic pitch jitter so repeats do not sound machine-made.
 */
import { useMemo } from 'preact/hooks';
import type { EmplacementTypeId } from '@facet/content';
import type { ClipId } from './clips';
import type { ClipPlay } from './event-variants';
import type { AudioEngine } from './audio';
import { useAudio } from './audio-context';

export const FIRE_CLIPS: Record<EmplacementTypeId, ClipId> = {
  lancer: 'fireLancer',
  gatling: 'fireGatling',
  mortar: 'fireMortar',
  prospector: 'fireProspector',
  resonator: 'fireResonator',
  'prism-lance': 'firePrismLance',
};

/** Landing sounds for types whose shot travels. */
export const IMPACT_CLIPS: Partial<Record<EmplacementTypeId, ClipId>> = {
  mortar: 'mortarImpact',
};

/** Minimum gap between two shots of one type, ms. Slow, long clips get longer gaps. */
export const FIRE_GAP_MS: Record<EmplacementTypeId, number> = {
  lancer: 70,
  gatling: 45,
  mortar: 140,
  prospector: 260,
  resonator: 320,
  'prism-lance': 80,
};

/** Minimum gap between any two fire sounds, ms: at most 40 shots a second overall. */
export const FIRE_GLOBAL_GAP_MS = 25;

export interface FireOptions {
  /** Shot counter; picks the jitter. Omit to use an internal counter. */
  shot?: number;
  /** Gatling spin-up 0..1 (its damage ramp): pitch climbs up to 4 semitones. */
  ramp?: number;
  /** Prism Lance crit stacks 0..25: a semitone per 5 stacks. */
  stacks?: number;
  /** Shooting a boss or the Colossus: Lancer hits lower and heavier (its x3). */
  boss?: boolean;
  /** 0..1 level for this shot (e.g. lower for the 3rd copy of a type). */
  gain?: number;
}

const semis = (n: number) => Math.pow(2, n / 12);
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** Deterministic jitter in semitones, within +-0.4, from the shot index. */
export const fireJitter = (shot: number): number => {
  const u = (Math.abs(Math.floor(shot)) * 0.618034) % 1;
  return (u - 0.5) * 0.8;
};

/** The clip and options for one shot of this type. Pure; exported for tests and the debug panel. */
export function firePlay(type: EmplacementTypeId, o: FireOptions = {}): ClipPlay {
  let pitch = fireJitter(o.shot ?? 0);
  let gain = o.gain ?? 1;
  if (type === 'gatling') pitch += 4 * clamp(o.ramp ?? 0, 0, 1);
  if (type === 'prism-lance') pitch += Math.floor(clamp(o.stacks ?? 0, 0, 25) / 5);
  if (type === 'lancer' && o.boss) {
    pitch -= 3;
    gain = Math.min(1, gain * 1.25);
  }
  return { clip: FIRE_CLIPS[type], rate: semis(pitch), gain };
}

export interface FireSound {
  /** Play one shot. Returns false when throttled, muted or locked. */
  shot(type: EmplacementTypeId, o?: FireOptions): boolean;
  /** Play the landing for a travelling shot (Mortar). False if the type has none. */
  impact(type: EmplacementTypeId, o?: Pick<FireOptions, 'gain'>): boolean;
}

/** Throttled fire player over an audio engine. Exported for tests. */
export function createFireSound(
  audio: Pick<AudioEngine, 'playClip'> | null,
  now: () => number = () => (typeof performance === 'undefined' ? Date.now() : performance.now()),
): FireSound {
  const last = new Map<EmplacementTypeId, number>();
  let lastAny = -Infinity;
  let counter = 0;
  return {
    shot(type, o = {}) {
      if (!audio) return false;
      const t = now();
      if (t - lastAny < FIRE_GLOBAL_GAP_MS) return false;
      if (t - (last.get(type) ?? -Infinity) < FIRE_GAP_MS[type]) return false;
      last.set(type, t);
      lastAny = t;
      const p = firePlay(type, { ...o, shot: o.shot ?? counter++ });
      return audio.playClip(p.clip, p);
    },
    impact(type, o = {}) {
      const clip = IMPACT_CLIPS[type];
      if (!audio || !clip) return false;
      const rate = semis(fireJitter(counter++));
      return audio.playClip(clip, o.gain === undefined ? { rate } : { rate, gain: o.gain });
    },
  };
}

/** Fire sounds for components under the AudioProvider. Silent without audio. */
export function useFireSound(): FireSound {
  const audio = useAudio();
  return useMemo(() => createFireSound(audio), [audio]);
}
