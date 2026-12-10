/**
 * Haptics ride the same engine events as audio (WP8). Mount once; respects
 * settings.haptics. Patterns layer by rarity like the sounds do: a tick per
 * flip, a double tap for Rare, a thump for Epic, a pulse train for Legendary
 * and a long rolling rumble for Mythic. A step is [kind, delay ms from the event].
 */
import { useEffect } from 'preact/hooks';
import type { GameEventName, GameEvents, GameStore } from '@facet/engine';
import type { Rarity } from '@facet/content';
import { PACK_TIERS } from '@facet/content';
import type { HapticKind } from '../platform/haptics';
import { haptic } from '../platform/haptics';
import { gemRarity } from '../audio/event-variants';
import { tensionLevel, watchBossTimer } from '../audio/tension';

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
  // Phase 1 (X8) defaults; EVENT_HAPTIC_VARIANTS refines them from the payload.
  'lode.crack': 'light',
  'lode.break': [
    ['heavy', 0],
    ['light', 90],
  ],
  'boss.start': [
    ['heavy', 0],
    ['heavy', 200],
    ['medium', 420],
  ],
  'boss.win': [
    ['heavy', 0],
    ['heavy', 80],
    ['medium', 200],
    ['medium', 320],
    ['success', 480],
  ],
  // No loss on a miss, so no warning buzz: one soft tap.
  'boss.fail': 'light',
  'pack.granted': 'light',
  'glint.spawn': 'light',
  'glint.catch': 'medium',
  'frenzy.start': [
    ['medium', 0],
    ['medium', 110],
    ['heavy', 230],
  ],
  'frenzy.end': 'light',
  'seal.crack': 'medium',
  'choice.offered': 'light',
  'choice.picked': 'medium',
  'trophy.unlocked': 'success',
  'trophy.claimed': 'light',
  'milestone.claimed': [
    ['success', 0],
    ['medium', 220],
  ],
  'commission.done': [
    ['medium', 0],
    ['light', 100],
  ],
  'crate.ready': 'success',
  'gem.crafted': [
    ['heavy', 0],
    ['heavy', 180],
  ],
  'gem.radiant': [
    ['light', 0],
    ['light', 150],
    ['medium', 300],
    ['heavy', 550],
    ['success', 800],
  ],
};

const REVEAL_BY_RARITY: Record<Rarity, GameEventName> = {
  common: 'card.reveal.common',
  uncommon: 'card.reveal.uncommon',
  rare: 'card.reveal.rare',
  epic: 'card.reveal.epic',
  legendary: 'card.reveal.legendary',
  mythic: 'card.reveal.mythic',
};

/** A gem's reveal pattern shifted by `at` ms, so rarity layers like the sounds do. */
const rarityPattern = (r: Rarity | null, at: number): HapticStep[] => {
  if (!r) return [];
  const p = EVENT_HAPTICS[REVEAL_BY_RARITY[r]];
  if (!p) return [];
  return typeof p === 'string' ? [[p, at]] : p.map(([k, d]) => [k, d + at] as const);
};

type HapticResolver<E extends GameEventName> = (p: Partial<GameEvents[E]>) => HapticPattern | null;

/** Payload-aware patterns. null = no haptic for this payload. */
export const EVENT_HAPTIC_VARIANTS: { [E in GameEventName]?: HapticResolver<E> } = {
  // Escalates with HP loss: tap, knock, double knock.
  'lode.crack': ({ stage }) =>
    (stage ?? 1) <= 1
      ? 'light'
      : stage === 2
        ? 'medium'
        : [
            ['medium', 0],
            ['heavy', 60],
          ],
  'lode.break': ({ boss, trait }) =>
    boss
      ? null // boss.win carries it
      : trait === 'armored'
        ? [
            ['heavy', 0],
            ['heavy', 70],
            ['light', 160],
          ]
        : trait === 'geode'
          ? [
              ['heavy', 0],
              ['light', 120],
              ['success', 220],
            ]
          : trait === 'brittle'
            ? 'medium'
            : [
                ['heavy', 0],
                ['light', 90],
              ],
  'pack.granted': ({ packs }) =>
    (packs ?? []).some((p) => PACK_TIERS.indexOf(p.tier) >= PACK_TIERS.indexOf('royal'))
      ? [
          ['medium', 0],
          ['success', 120],
        ]
      : 'light',
  'glint.catch': ({ streak, prize }) =>
    prize === 'strike'
      ? [
          ['heavy', 0],
          ['medium', 80],
        ]
      : (streak ?? 1) >= 5
        ? [
            ['medium', 0],
            ['light', 70],
          ]
        : 'medium',
  'seal.crack': ({ seal }) =>
    seal === 'heavy'
      ? [
          ['heavy', 0],
          ['heavy', 90],
        ]
      : seal === 'twin'
        ? [
            ['medium', 0],
            ['medium', 120],
          ]
        : seal === 'prismatic'
          ? [
              ['medium', 0],
              ['light', 80],
              ['light', 160],
              ['success', 280],
            ]
          : 'medium',
  'choice.picked': ({ gemId }) => {
    const layer = rarityPattern(gemRarity(gemId), 60);
    return layer.length ? [['medium', 0], ...layer] : 'medium';
  },
  'gem.crafted': ({ gemId }) => [
    ['heavy', 0],
    ['heavy', 180],
    ...rarityPattern(gemRarity(gemId), 360),
  ],
};

/** Minimum gap between two haptics of the same event, ms. Fast breaks must not buzz nonstop. */
export const HAPTIC_THROTTLE_MS: Partial<Record<GameEventName, number>> = {
  'lode.crack': 120,
  'lode.break': 250,
  'pack.granted': 200,
  'trophy.claimed': 120,
};

/** Resolve the pattern for an event and payload; null = none. */
export function hapticFor<E extends GameEventName>(
  event: E,
  payload?: GameEvents[E],
): HapticPattern | null {
  const v = EVENT_HAPTIC_VARIANTS[event];
  if (v && payload !== undefined) {
    try {
      return v(payload);
    } catch {
      /* fall through to the default */
    }
  }
  return EVENT_HAPTICS[event] ?? null;
}

/** Boss timer: nothing while calm, a tap per second in the last 5 s, a knock in the last 3. */
export const bossBeatHaptic = (left: number): HapticKind | null => {
  const level = tensionLevel(left);
  return level === 3 ? 'medium' : level === 2 ? 'light' : null;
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

/** Subscribe haptics to the store. Returns an unsubscribe. Exported for tests. */
export function attachHaptics(
  store: GameStore,
  play: (p: HapticPattern) => void = playHaptic,
  now: () => number = () => Date.now(),
): () => void {
  const last = new Map<GameEventName, number>();
  const on = () => store.state.peek().settings.haptics;
  const names = new Set([
    ...(Object.keys(EVENT_HAPTICS) as GameEventName[]),
    ...(Object.keys(EVENT_HAPTIC_VARIANTS) as GameEventName[]),
  ]);
  const offs = [...names].map((name) =>
    store.events.on(name, (payload) => {
      if (!on()) return;
      const gap = HAPTIC_THROTTLE_MS[name];
      if (gap) {
        const t = now();
        if (t - (last.get(name) ?? -Infinity) < gap) return;
        last.set(name, t);
      }
      const p = hapticFor(name, payload);
      if (p) play(p);
    }),
  );
  const stopBeat = watchBossTimer(store, ({ left }) => {
    const k = bossBeatHaptic(left);
    if (k && on()) play(k);
  });
  return () => {
    offs.forEach((off) => off());
    stopBeat();
  };
}

export function useHaptics(store: GameStore): void {
  useEffect(() => attachHaptics(store), [store]);
}
