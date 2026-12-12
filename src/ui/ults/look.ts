/**
 * Ult look and timing (H3). Pure: no DOM. Colours are chunky, saturated gem
 * colours; timings line up the screen moments with the stings
 * (src/ui/audio/clips-ults.ts) and haptics (ULT_FIRE_HAPTICS).
 */
import type { EmplacementTypeId } from '@facet/content';

export interface UltLook {
  /** Main colour: ring, button glow, beam. */
  color: string;
  /** Hot core (near white). */
  hot: string;
  /** Deep shade for tints and shadows. */
  deep: string;
}

export const ULT_LOOK: Readonly<Record<EmplacementTypeId, UltLook>> = {
  gatling: { color: '#ff7a2f', hot: '#fff3c4', deep: '#7a1f08' },
  railgun: { color: '#4fc3ff', hot: '#f2fbff', deep: '#0b2f6b' },
  orbital: { color: '#ffc83d', hot: '#fffbe0', deep: '#5a3300' },
  smelter: { color: '#ffb02e', hot: '#fff1b8', deep: '#6b2a00' },
  beacon: { color: '#3ff0d8', hot: '#eafffb', deep: '#0b4a52' },
  tesla: { color: '#a66bff', hot: '#f3e8ff', deep: '#2b0f5c' },
};

/** Every moment opens with this wind-up at the slot (s). */
export const WINDUP_S = 0.4;
/** Gap between two queued moments (s). */
export const QUEUE_GAP_S = 0.5;
/** When the big hit lands, from the fire (s). Audio and haptics use the same times. */
export const ULT_HIT_S: Readonly<Record<EmplacementTypeId, number>> = {
  gatling: WINDUP_S,
  railgun: WINDUP_S + 0.6,
  orbital: WINDUP_S + 0.9,
  smelter: WINDUP_S,
  beacon: WINDUP_S,
  tesla: WINDUP_S,
};

/** Seconds between Piercer's chained lode shatters. */
export const PIERCE_STEP_S = 0.08;
/** At most this many chained shatters are drawn. */
export const PIERCE_MAX = 12;

/**
 * How long the one-shot moment holds the queue (s). Timed ults keep their
 * sustain (tracers, lightning, gold edge) for durationS through activeUlts,
 * but the next moment may start once the opening beat is over.
 */
export function momentLength(type: EmplacementTypeId, lodes = 0): number {
  const hit = ULT_HIT_S[type];
  switch (type) {
    case 'gatling':
      return hit + 1.4;
    case 'railgun':
      return hit + 0.5 + Math.min(PIERCE_MAX, Math.max(1, lodes)) * PIERCE_STEP_S + 0.5;
    case 'orbital':
      return hit + 1.5;
    case 'smelter':
      return hit + 1.2;
    case 'beacon':
      return hit + 1.4;
    case 'tesla':
      return hit + 1.4;
  }
}

/** Compact "4m" / "35s" for a charging button. */
export function shortTime(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  if (t >= 3600) return `${Math.floor(t / 3600)}h`;
  if (t >= 60) return `${Math.ceil(t / 60)}m`;
  return `${t}s`;
}

/** A queue of moments: one at a time, QUEUE_GAP_S apart. Pure; the stage drives it with time. */
export interface MomentQueue<T> {
  push(item: T, length: number): void;
  /** The moment playing at `now` (s) and its local time, or null. Starts the next when due. */
  at(now: number): { item: T; t: number; length: number } | null;
  readonly size: number;
}

export function createMomentQueue<T>(): MomentQueue<T> {
  const waiting: { item: T; length: number }[] = [];
  let cur: { item: T; start: number; length: number } | null = null;
  let freeAt = -Infinity;
  return {
    push(item, length) {
      waiting.push({ item, length });
    },
    at(now) {
      if (cur && now - cur.start >= cur.length) {
        freeAt = cur.start + cur.length + QUEUE_GAP_S;
        cur = null;
      }
      if (!cur && waiting.length && now >= freeAt) {
        const next = waiting.shift()!;
        cur = { ...next, start: now };
      }
      return cur ? { item: cur.item, t: now - cur.start, length: cur.length } : null;
    },
    get size() {
      return waiting.length + (cur ? 1 : 0);
    },
  };
}
