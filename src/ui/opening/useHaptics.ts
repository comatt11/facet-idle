/**
 * Haptics ride the same engine events as audio (WP8). Mount once; respects
 * settings.haptics. Patterns layer by rarity like the sounds do: a tick per
 * flip, a double tap for Rare, a thump for Epic, a pulse train for Legendary
 * and a long rolling rumble for Mythic. A step is [kind, delay ms from the event].
 */
import { useEffect } from 'preact/hooks';
import type { GameEventName, GameEvents, GameStore } from '@facet/engine';
import type { EmplacementTypeId, Rarity } from '@facet/content';
import { PACK_TIERS } from '@facet/content';
import type { HapticKind } from '../platform/haptics';
import { haptic } from '../platform/haptics';
import { gemRarity } from '../audio/event-variants';
import { tensionLevel, watchBossTimer } from '../audio/tension';
import type { RuleCue } from '../audio/realm-cues';
import { watchRealmCues } from '../audio/realm-cues';

export type HapticStep = readonly [HapticKind, number];
export type HapticPattern = HapticKind | readonly HapticStep[];

export const EVENT_HAPTICS: Partial<Record<GameEventName, HapticPattern>> = {
  'pack.tell.rare': 'light',
  'pack.tell.epic': [
    ['light', 0],
    ['light', 140],
    ['medium', 280],
  ],
  // The strip rips for ~150 ms (two ticks), then the opening bursts.
  'pack.tear': [
    ['light', 0],
    ['light', 70],
    ['medium', 150],
  ],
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
  // Phase 2 (Y6). Timed to the clip hits in audio/clips-phase2.ts. Automation
  // (auto.turret, auto.pack) is background work and gets no haptic on purpose.
  'hardpoint.open': [
    ['heavy', 0],
    ['medium', 400],
  ],
  'emplacement.placed': [
    ['medium', 0],
    ['light', 90],
  ],
  'emplacement.unlocked': [
    ['medium', 0],
    ['success', 380],
  ],
  // Three inputs tap in, the slam lands at 180 ms.
  'fusion.slam': [
    ['light', 0],
    ['light', 60],
    ['light', 120],
    ['heavy', 180],
  ],
  // Footfalls at 0, 300 and 600 ms, then the horn.
  'colossus.arrive': [
    ['heavy', 0],
    ['heavy', 300],
    ['heavy', 600],
    ['medium', 800],
    ['heavy', 1000],
  ],
  'colossus.crack': 'medium',
  'colossus.defeat': [
    ['heavy', 0],
    ['heavy', 80],
    ['heavy', 200],
    ['medium', 400],
    ['heavy', 600],
    ['success', 1000],
  ],
  // Turret expansion (T9). Timed to the clip hits in audio/clips-turrets.ts.
  // Shutter click at 0, the ring at 320 ms.
  'socket.open': [
    ['medium', 0],
    ['success', 320],
  ],
  // Latch, then the element tail.
  'socket.set': [
    ['medium', 0],
    ['light', 60],
  ],
  // Three bolts at 70, 210 and 350 ms, the stamp at 420.
  'mark.bought': [
    ['medium', 70],
    ['medium', 210],
    ['medium', 350],
    ['heavy', 420],
  ],
  'volley.ready': [
    ['light', 0],
    ['light', 100],
  ],
  // One heavy hit as the salvo leaves (plan: "one heavy haptic").
  'volley.fire': 'heavy',
  // Hardpoint ults (H3): a light tap when one is ready, heavy on fire (per type in the variants).
  'ult.ready': 'light',
  'ult.fire': 'heavy',
  // Bolt seats at 70 ms, the crystal chord at 460.
  'seam.struck': [
    ['medium', 70],
    ['light', 190],
    ['light', 280],
    ['success', 460],
  ],
  // Elemental Realms (E8). Timed to audio/clips-realms.ts.
  // The riser builds, then the heavy drop at ATTUNE_DROP_S (1.45 s).
  'attune.start': [
    ['light', 0],
    ['light', 500],
    ['medium', 1000],
    ['heavy', 1450],
  ],
  'attune.done': [
    ['heavy', 0],
    ['success', 350],
  ],
  // Seal stamp, then the crown.
  'sigil.earned': [
    ['heavy', 0],
    ['success', 520],
  ],
  'seed.planted': 'light',
  'seed.ripe': [
    ['light', 0],
    ['light', 70],
    ['medium', 130],
  ],
  'essence.perk': [
    ['medium', 0],
    ['success', 250],
  ],
};

/** Haptics for the realm rule cues (audio/realm-cues.ts). Burn and Flow are sound only. */
export const RULE_CUE_HAPTICS: Partial<Record<RuleCue, HapticPattern>> = {
  freezeLock: 'light',
  erosionShed: [
    ['medium', 0],
    ['light', 120],
  ],
  temperChevron: 'light',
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
  // Unbolting a turret is a soft tap, not a clamp.
  'emplacement.placed': ({ type }) =>
    type === null
      ? 'light'
      : [
          ['medium', 0],
          ['light', 90],
        ],
  'fusion.slam': ({ chain }) => fusionHaptic(chain),
  // Shallow cracks knock, past half HP they double, the last one rolls.
  'colossus.crack': ({ stage }) => {
    const s = stage ?? 1;
    if (s >= 9)
      return [
        ['heavy', 0],
        ['heavy', 80],
        ['medium', 180],
      ];
    return s >= 5
      ? [
          ['medium', 0],
          ['heavy', 60],
        ]
      : 'medium';
  },
  // Lifting a gem out is a soft tap; a first-socket reward adds the pack drop.
  'socket.set': ({ gemId, reward }) =>
    gemId === null
      ? 'light'
      : [['medium', 0], ['light', 60], ...(reward?.length ? [['light', 500] as const] : [])],
  // Mark III and V end in a success pulse with the brass call.
  'mark.bought': ({ mark }) => {
    const base: HapticStep[] = [
      ['medium', 70],
      ['medium', 210],
      ['medium', 350],
      ['heavy', 420],
    ];
    return mark === 3 || mark === 5 ? [...base, ['success', 700]] : base;
  },
  // Auto-Volley fires once a minute on any screen: a knock, not a hit. A tap on the button gets the heavy.
  'volley.fire': ({ auto }) => (auto ? 'medium' : 'heavy'),
  // The heavy lands with the screen moment's hit (0.4 s wind-up; Piercer and Starfall later).
  'ult.fire': ({ type }) => ULT_FIRE_HAPTICS[type ?? 'gatling'],
};

/** Ult fire haptics, timed to each screen moment (src/ui/ults/look.ts timings). */
export const ULT_FIRE_HAPTICS: Readonly<Record<EmplacementTypeId, HapticPattern>> = {
  gatling: [
    ['heavy', 0],
    ['medium', 400],
    ['light', 520],
    ['light', 640],
    ['light', 760],
  ],
  railgun: [
    ['light', 0],
    ['light', 300],
    ['heavy', 1000],
    ['medium', 1150],
  ],
  orbital: [
    ['light', 400],
    ['light', 700],
    ['heavy', 1300],
    ['heavy', 1420],
  ],
  smelter: [
    ['heavy', 0],
    ['light', 450],
    ['light', 560],
  ],
  beacon: [
    ['heavy', 0],
    ['light', 500],
    ['light', 700],
  ],
  tesla: [
    ['heavy', 0],
    ['heavy', 400],
    ['light', 560],
    ['light', 700],
  ],
};

/**
 * Fusion haptic: the slam speeds up with the sound (a semitone per link) and
 * grows a beat per link, up to 3 extra, so a long chain feels like it builds.
 */
export function fusionHaptic(chain: number | undefined): HapticStep[] {
  const link = Math.max(1, Math.floor(chain ?? 1));
  const rate = Math.pow(2, Math.min(12, link - 1) / 12);
  const t = (ms: number) => Math.round(ms / rate);
  const steps: HapticStep[] = [
    ['light', 0],
    ['light', t(60)],
    ['light', t(120)],
    ['heavy', t(180)],
  ];
  for (let i = 1; i < Math.min(4, link); i++) steps.push(['medium', t(180) + i * 70]);
  if (link >= 3) steps.push(['success', t(180) + Math.min(4, link) * 70]);
  return steps;
}

/** Minimum gap between two haptics of the same event, ms. Fast breaks must not buzz nonstop. */
export const HAPTIC_THROTTLE_MS: Partial<Record<GameEventName, number>> = {
  'lode.crack': 120,
  'lode.break': 250,
  'pack.granted': 200,
  'trophy.claimed': 120,
  'fusion.slam': 90,
  'colossus.crack': 150,
  // A bulk buy or the Foreman can strike several Seams at once: one pattern.
  'seam.struck': 600,
  'mark.bought': 200,
  'socket.set': 100,
  'seed.planted': 300,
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
  const stopCues = watchRealmCues(
    store,
    (cue) => {
      const p = RULE_CUE_HAPTICS[cue];
      if (p && on()) play(p);
    },
    now,
  );
  return () => {
    offs.forEach((off) => off());
    stopBeat();
    stopCues();
  };
}

export function useHaptics(store: GameStore): void {
  useEffect(() => attachHaptics(store), [store]);
}
