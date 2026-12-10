/**
 * Payload-aware sound choice (X8). EVENT_CLIPS gives every event one default
 * clip; a variant here reads the payload and returns one or more layered plays
 * (repitched, rescaled or delayed). Resolvers must tolerate a partial payload:
 * the debug panel and tests emit `{}`.
 */
import type { GameEventName, GameEvents, QueuedPack } from '@facet/engine';
import type { GemId, PackTier, Rarity } from '@facet/content';
import { GEMS, PACK_TIERS, RELIC_GEMS } from '@facet/content';
import type { ClipId } from './clips';
import { EVENT_CLIPS } from './clips';

export interface ClipPlay {
  clip: ClipId;
  /** Playback rate; < 1 is lower and longer (a bigger gem). */
  rate?: number;
  gain?: number;
  /** Seconds after the event. */
  delay?: number;
}

type Resolver<E extends GameEventName> = (p: Partial<GameEvents[E]>) => ClipPlay[];
type Variants = { [E in GameEventName]?: Resolver<E> };

let rarityById: Map<string, Rarity> | null = null;
/** Rarity of a gem id, or null when unknown (fixtures, partial payloads). */
export function gemRarity(id: GemId | undefined): Rarity | null {
  if (!id) return null;
  rarityById ??= new Map([...GEMS, ...RELIC_GEMS].map((g) => [g.id, g.rarity]));
  return rarityById.get(id) ?? null;
}

/** The sparkle layer a gem of this rarity adds on top of a clip, if any. */
export function rarityLayer(r: Rarity | null, delay = 0): ClipPlay[] {
  switch (r) {
    case 'rare':
      return [{ clip: 'sparkleRare', delay }];
    case 'epic':
      return [{ clip: 'sparkleEpic', delay }];
    case 'legendary':
      return [{ clip: 'sparkleLegendary', delay }];
    case 'mythic':
      return [
        { clip: 'sparkleLegendary', delay },
        { clip: 'sparkleEpic', delay: delay + 0.25, rate: 1.12, gain: 0.7 },
      ];
    default:
      return [];
  }
}

const tierIndex = (t: PackTier | undefined): number => (t ? PACK_TIERS.indexOf(t) : 0);

const bestTier = (packs: readonly QueuedPack[] | undefined): number =>
  (packs ?? []).reduce((m, p) => Math.max(m, tierIndex(p.tier)), 0);

/** Deeper lodes are bigger gems: up to a fourth lower by depth 100. */
export const depthRate = (depth: number | undefined): number =>
  1 - Math.min(0.25, Math.max(0, (depth ?? 1) - 1) * 0.0025);

/** The advance swell climbs a semitone per depth toward the next boss (every 10). */
export const advanceRate = (depth: number | undefined): number =>
  Math.pow(2, (Math.max(1, depth ?? 1) % 10) / 12);

const semis = (n: number) => Math.pow(2, n / 12);

export const EVENT_CLIP_VARIANTS: Variants = {
  'lode.crack': ({ stage, depth }) => {
    const s = Math.min(3, Math.max(1, stage ?? 2));
    const clip: ClipId = s === 1 ? 'crack1' : s === 2 ? 'crack2' : 'crack3';
    return [{ clip, rate: depthRate(depth) }];
  },
  'lode.break': ({ depth, trait, boss }) => {
    // Boss breaks are voiced by boss.win.
    if (boss) return [];
    const rate = depthRate(depth);
    const body: ClipPlay =
      trait === 'armored'
        ? { clip: 'lodeBreakArmored', rate }
        : trait === 'geode'
          ? { clip: 'lodeBreakGeode', rate }
          : trait === 'brittle'
            ? { clip: 'lodeBreak', rate: rate * 1.18, gain: 0.8 }
            : { clip: 'lodeBreak', rate };
    const layers: ClipPlay[] = [
      body,
      { clip: 'depthAdvance', delay: 0.18, rate: advanceRate((depth ?? 0) + 1) },
    ];
    if (trait === 'rich' || trait === 'shardbearing')
      layers.push({
        clip: 'sparkleRare',
        delay: 0.06,
        rate: trait === 'rich' ? 0.9 : 1.1,
        gain: 0.6,
      });
    return layers;
  },
  'boss.win': ({ firstClear, depth }) => [
    { clip: 'bossDefeat', rate: depthRate(depth) * 1.1 },
    ...(firstClear ? [{ clip: 'sparkleLegendary', delay: 0.9, gain: 0.7 } as ClipPlay] : []),
  ],
  'pack.granted': ({ packs }) => {
    const n = packs?.length ?? 1;
    const best = bestTier(packs);
    const clip: ClipId = best >= tierIndex('royal') ? 'packDropRare' : 'packDrop';
    const plays: ClipPlay[] = [{ clip, rate: semis(best * 2) }];
    // A pile of packs: two more soft drops, not one per pack.
    if (n > 1) plays.push({ clip: 'packDrop', delay: 0.08, rate: semis(best * 2 + 3), gain: 0.6 });
    if (n > 3) plays.push({ clip: 'packDrop', delay: 0.16, rate: semis(best * 2 + 7), gain: 0.45 });
    return plays;
  },
  'glint.catch': ({ streak, prize }) => {
    // Up a step per consecutive catch, capped at an octave.
    const step = Math.min(12, Math.max(0, (streak ?? 1) - 1) * 2);
    const plays: ClipPlay[] = [{ clip: 'glintCatch', rate: semis(step) }];
    if (prize === 'strike') plays.push({ clip: 'glintStrike' });
    return plays;
  },
  'seal.crack': ({ seal, tier }) => {
    const rate = semis(-tierIndex(tier as PackTier | undefined));
    switch (seal) {
      case 'heavy':
        return [
          { clip: 'sealBreak', rate: rate * 0.8 },
          { clip: 'crack3', rate: 0.8, gain: 0.6 },
        ];
      case 'gilded':
        return [{ clip: 'sealGilded', rate }];
      case 'twin':
        return [
          { clip: 'sealBreak', rate },
          { clip: 'sealBreak', rate: rate * semis(4), delay: 0.12, gain: 0.8 },
        ];
      case 'prismatic':
        return [{ clip: 'sealPrismatic', rate }];
      default:
        return [{ clip: 'sealBreak', rate }];
    }
  },
  'choice.picked': ({ gemId }) => [{ clip: 'choicePick' }, ...rarityLayer(gemRarity(gemId), 0.06)],
  'gem.crafted': ({ gemId }) => [{ clip: 'gemCraft' }, ...rarityLayer(gemRarity(gemId), 0.36)],
  'gem.radiant': ({ gemId }) => [{ clip: 'gemRadiant' }, ...rarityLayer(gemRarity(gemId), 0.55)],
  'milestone.claimed': ({ step }) => [
    { clip: 'milestone', rate: semis(Math.min(5, ((step ?? 1) - 1) % 6)) },
  ],
  'commission.done': ({ slot }) => [{ clip: 'commissionDone', rate: semis(((slot ?? 0) % 3) * 2) }],
};

/** The plays for an event with this payload. Falls back to the event's default clip. */
export function clipsForEvent<E extends GameEventName>(
  event: E,
  payload?: GameEvents[E],
): ClipPlay[] {
  const v = EVENT_CLIP_VARIANTS[event];
  if (v) {
    try {
      return v(payload ?? {});
    } catch {
      /* A malformed payload must never cost the sound. */
    }
  }
  return [{ clip: EVENT_CLIPS[event] }];
}
