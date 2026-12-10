/**
 * Haptics ride the same engine events as audio (WP8). Mount once; respects
 * settings.haptics. Patterns layer by rarity like the sounds do: a tick per
 * flip, a double tap for Rare, a thump for Epic, a pulse train for Legendary
 * and a long rolling rumble for Mythic. A step is [kind, delay ms from the event].
 */
import { useEffect } from 'preact/hooks';
import type { GameEventName, GameStore } from '@facet/engine';
import type { HapticKind } from '../platform/haptics';
import { haptic } from '../platform/haptics';

export type HapticStep = readonly [HapticKind, number];
export type HapticPattern = HapticKind | readonly HapticStep[];

export const EVENT_HAPTICS: Partial<Record<GameEventName, HapticPattern>> = {
  'pack.tell.rare': 'light',
  'pack.tell.epic': [
    ['light', 0],
    ['light', 140],
    ['medium', 280],
  ],
  'pack.tear': 'medium',
  'card.flip': 'light',
  'card.reveal.uncommon': 'light',
  'card.reveal.rare': [
    ['light', 0],
    ['light', 80],
  ],
  'card.reveal.epic': [
    ['medium', 0],
    ['heavy', 90],
  ],
  'card.reveal.legendary': [
    ['heavy', 0],
    ['medium', 110],
    ['medium', 220],
    ['success', 380],
  ],
  'card.reveal.mythic': [
    ['heavy', 0],
    ['heavy', 90],
    ['heavy', 180],
    ['medium', 300],
    ['heavy', 450],
    ['success', 750],
  ],
  // Timed with the shard burst, which starts ~380 ms after the card lands.
  'card.shatter': [['warning', 380]],
  'set.complete': 'success',
  'tier.unlocked': 'success',
  'key.dropped': 'medium',
  'achievement.unlocked': 'success',
  'upgrade.buy': 'medium',
  'pack.bought': 'light',
};

/** Play a pattern. Delayed steps use timers; haptics are fire-and-forget. */
export function playHaptic(pattern: HapticPattern): void {
  if (typeof pattern === 'string') {
    void haptic(pattern);
    return;
  }
  for (const [kind, at] of pattern) {
    if (at <= 0) void haptic(kind);
    else setTimeout(() => void haptic(kind), at);
  }
}

export function useHaptics(store: GameStore): void {
  useEffect(() => {
    const offs = (Object.keys(EVENT_HAPTICS) as GameEventName[]).map((name) =>
      store.events.on(name, () => {
        if (store.state.peek().settings.haptics) playHaptic(EVENT_HAPTICS[name]!);
      }),
    );
    return () => offs.forEach((off) => off());
  }, [store]);
}
