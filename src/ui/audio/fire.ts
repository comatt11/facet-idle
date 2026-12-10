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
 *
 * The basic battery (T9) has no per-shot callback: hundreds of turrets would
 * be a wall of noise. It plays a fire bed instead (createFireBed below): one
 * soft tick whose density and pitch follow the true fire rate, with a crit
 * ping, a twin double-tap and the Volley riser layered on. The bed and the
 * ring share one 25 ms gate, so together they never exceed 40 sounds a second.
 */
import { useEffect, useMemo, useRef } from 'preact/hooks';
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

/** The 25 ms gate every fire sound passes (ring shots and the battery bed). */
export interface FireGate {
  /** True and records `t` when the gap since the last pass is at least FIRE_GLOBAL_GAP_MS. */
  pass(t: number): boolean;
}

export function createFireGate(): FireGate {
  let last = -Infinity;
  return {
    pass(t) {
      if (t - last < FIRE_GLOBAL_GAP_MS) return false;
      last = t;
      return true;
    },
  };
}

/** The app-wide gate. Tests pass their own. */
export const FIRE_GATE: FireGate = createFireGate();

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
const perfNow = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

export function createFireSound(
  audio: Pick<AudioEngine, 'playClip'> | null,
  now: () => number = perfNow,
  gate: FireGate = createFireGate(),
): FireSound {
  const last = new Map<EmplacementTypeId, number>();
  let counter = 0;
  return {
    shot(type, o = {}) {
      if (!audio) return false;
      const t = now();
      if (t - (last.get(type) ?? -Infinity) < FIRE_GAP_MS[type]) return false;
      if (!gate.pass(t)) return false;
      last.set(type, t);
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
  return useMemo(() => createFireSound(audio, perfNow, FIRE_GATE), [audio]);
}

// Basic battery fire bed (T9) -------------------------------------------------

/** What the bed reads each step. Turrets.tsx fills it from its props and BatteryLook. */
export interface BedInput {
  /** Turrets on screen. */
  turrets: number;
  /** True shots per second per turret, Volley included. */
  shotsPerS: number;
  twin: boolean;
  /** 0..1 chance one bolt crits. */
  critChance: number;
  /** Hot Bolts step: the crit ping climbs a whole step per tier. */
  critTier: number;
  volley: 'none' | 'charging' | 'ready' | 'firing';
  /** 0..1 Volley meter. */
  volleyFill: number;
  /** A still battery (reduced motion, paused): silent. */
  still: boolean;
}

/** Most bed ticks a second. Above this one tick stands for several shots. */
export const BED_MAX_PER_S = 24;
/** Fire rate (shots/s per turret) at which the bed plays as rendered: today's Rapid Fire 0. */
export const BED_BASE_RATE = 1 / 1.4;
/** Minimum gap between two crit pings, ms. */
export const CRIT_GAP_MS = 90;
/** Twin Barrels: the second barrel fires this long after the first, s. */
export const TWIN_DELAY_S = 0.035;
/** The Volley riser starts this long before the meter fills, s (its swell is 0.8 s). */
export const RISER_LEAD_S = 0.8;

export interface BedVoice {
  /** Ticks per second. */
  perS: number;
  /** Shots one tick stands for (>= 1). */
  shotsPerTick: number;
  rate: number;
  gain: number;
}

/**
 * Density, pitch and level of the bed. Pure; exported for tests.
 * Pitch climbs 1.5 semitones per doubling of the per-turret fire rate (up to
 * 6, so 16x today's base), plus 2 while a Volley fires. Level rises gently as
 * one tick stands for more shots, so a big battery sounds bigger, not louder.
 */
export function bedVoice(i: BedInput): BedVoice {
  const turrets = Math.max(0, Math.floor(i.turrets));
  const rate = clamp(i.shotsPerS, 0, 1000);
  const total = turrets * rate;
  if (i.still || total <= 0) return { perS: 0, shotsPerTick: 1, rate: 1, gain: 0 };
  const perS = Math.min(BED_MAX_PER_S, total);
  const shotsPerTick = total / perS;
  const pitch =
    clamp(Math.log2(rate / BED_BASE_RATE), 0, 4) * 1.5 + (i.volley === 'firing' ? 2 : 0);
  const gain = clamp(0.5 + 0.08 * Math.log2(shotsPerTick), 0.5, 0.9);
  return { perS, shotsPerTick, rate: semis(pitch), gain };
}

/** Chance at least one of `shots` bolts crits. */
export const tickCritChance = (chance: number, shots: number): number =>
  1 - Math.pow(1 - clamp(chance, 0, 1), Math.max(1, shots));

export interface FireBed {
  /** Advance the bed by dtMs and play what is due. Returns the ticks played. */
  step(i: BedInput, dtMs: number): number;
  /** Forget the riser and fill history (the Mine remounted). */
  reset(): void;
}

/** The battery's fire bed over an audio engine. Exported for tests. */
export function createFireBed(
  audio: Pick<AudioEngine, 'playClip'> | null,
  now: () => number = perfNow,
  gate: FireGate = FIRE_GATE,
): FireBed {
  let acc = 0;
  let tick = 0;
  let lastCrit = -Infinity;
  let lastFill: { fill: number; t: number } | null = null;
  let rose = false;

  const riser = (i: BedInput, t: number) => {
    if (i.volley !== 'charging') {
      lastFill = null;
      rose = false;
      return;
    }
    const prev = lastFill;
    lastFill = { fill: i.volleyFill, t };
    if (!prev || i.volleyFill < prev.fill) {
      rose = false;
      return;
    }
    const speed = (i.volleyFill - prev.fill) / Math.max(1, t - prev.t); // fill per ms
    if (rose || speed <= 0) return;
    const leftS = (1 - i.volleyFill) / speed / 1000;
    if (leftS <= RISER_LEAD_S) {
      rose = true;
      audio?.playClip('volleyRiser', { gain: 0.8 });
    }
  };

  return {
    step(i, dtMs) {
      if (!audio) return 0;
      const t = now();
      riser(i, t);
      const v = bedVoice(i);
      if (v.perS <= 0) {
        acc = 0;
        return 0;
      }
      // Never build a backlog: a stalled tab resumes at the current rate.
      acc = Math.min(2, acc + (v.perS * Math.max(0, dtMs)) / 1000);
      let played = 0;
      while (acc >= 1) {
        acc -= 1;
        if (!gate.pass(now())) continue;
        const n = tick++;
        const rate = v.rate * semis(fireJitter(n) * 0.5);
        if (!audio.playClip('batteryShot', { rate, gain: v.gain })) continue;
        played++;
        if (i.twin)
          audio.playClip('batteryShot', {
            rate: rate * semis(0.3),
            gain: v.gain * 0.75,
            delay: TWIN_DELAY_S,
          });
        // Deterministic crit pick from the tick index (golden-ratio sequence).
        const u = (n * 0.7548777) % 1;
        if (u < tickCritChance(i.critChance, v.shotsPerTick) && t - lastCrit >= CRIT_GAP_MS) {
          lastCrit = t;
          audio.playClip('critPing', {
            rate: semis(Math.min(3, Math.max(0, Math.floor(i.critTier))) * 2 + fireJitter(n)),
            gain: 0.8,
            delay: 0.012,
          });
        }
      }
      return played;
    },
    reset() {
      acc = 0;
      lastFill = null;
      rose = false;
    },
  };
}

/** Bed step interval, ms. Under 1000 / BED_MAX_PER_S so the bed can reach full density. */
export const BED_STEP_MS = 33;

/**
 * Play the basic battery's fire bed while mounted (the Mine screen). Silent
 * without audio, when muted, when the tab is hidden (the context suspends)
 * and when `still`.
 */
export function useFireBed(input: BedInput): void {
  const audio = useAudio();
  const ref = useRef(input);
  ref.current = input;
  const active = !!audio && !input.still && input.turrets > 0;
  useEffect(() => {
    if (!active) return;
    const bed = createFireBed(audio);
    let last = perfNow();
    const id = setInterval(() => {
      const t = perfNow();
      bed.step(ref.current, t - last);
      last = t;
    }, BED_STEP_MS);
    return () => clearInterval(id);
  }, [audio, active]);
}
