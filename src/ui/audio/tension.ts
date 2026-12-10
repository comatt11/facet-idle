/**
 * Boss timer beats (X8). The engine emits boss.start and boss.win/fail but no
 * per-second event, so audio and haptics watch RunState.lode.boss.timeLeftS and
 * fire once per whole second it crosses. Reading state (not wall-clock timers)
 * keeps the beat in step with the engine through pauses and background time.
 */
import { effect } from '@preact/signals-core';
import type { GameStore } from '@facet/engine';

export interface BossBeat {
  /** Whole seconds left after this beat (ceil of timeLeftS). */
  left: number;
  durationS: number;
}

/** Tension tier: 0 calm heartbeat, 1 last 10 s, 2 last 5 s, 3 last 3 s. */
export const tensionLevel = (left: number): 0 | 1 | 2 | 3 =>
  left <= 3 ? 3 : left <= 5 ? 2 : left <= 10 ? 1 : 0;

/** Call `onBeat` each time the boss timer crosses a whole second. Returns a stop function. */
export function watchBossTimer(store: GameStore, onBeat: (b: BossBeat) => void): () => void {
  let last: number | null = null;
  return effect(() => {
    const boss = store.state.value.run.lode.boss;
    if (!boss) {
      last = null;
      return;
    }
    const left = Math.ceil(Math.max(0, boss.timeLeftS));
    if (last === null) {
      // Fight just started (or watcher just mounted): arm without a beat.
      last = left;
      return;
    }
    if (left < last && left > 0) onBeat({ left, durationS: boss.durationS });
    last = left;
  });
}
