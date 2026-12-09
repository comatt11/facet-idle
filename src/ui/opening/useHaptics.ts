/**
 * Haptics ride the same engine events as audio (WP8). Mount once; respects
 * settings.haptics. Patterns per rarity follow the touch section of the design
 * doc: a tick per flip, stronger for Epic, a pulse train for Legendary, a rumble for Mythic.
 */
import { useEffect } from 'preact/hooks';
import type { GameEventName, GameStore } from '@facet/engine';
import type { HapticKind } from '../platform/haptics';
import { haptic } from '../platform/haptics';

export const EVENT_HAPTICS: Partial<Record<GameEventName, HapticKind>> = {
  'pack.tell.epic': 'light',
  'pack.tear': 'medium',
  'card.flip': 'light',
  'card.reveal.uncommon': 'light',
  'card.reveal.rare': 'light',
  'card.reveal.epic': 'medium',
  'card.reveal.legendary': 'success',
  'card.reveal.mythic': 'heavy',
  'card.shatter': 'warning',
  'set.complete': 'success',
  'tier.unlocked': 'success',
  'key.dropped': 'medium',
};

export function useHaptics(store: GameStore): void {
  useEffect(() => {
    const offs = (Object.keys(EVENT_HAPTICS) as GameEventName[]).map((name) =>
      store.events.on(name, () => {
        if (store.state.peek().settings.haptics) void haptic(EVENT_HAPTICS[name]!);
      }),
    );
    return () => offs.forEach((off) => off());
  }, [store]);
}
