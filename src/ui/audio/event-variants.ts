/**
 * Payload-aware sound choice (X8). EVENT_CLIPS gives every event one default
 * clip; a variant here reads the payload and returns one or more layered plays
 * (repitched, rescaled or delayed). Resolvers must tolerate a partial payload:
 * the debug panel and tests emit `{}`.
 */
import type { GameEventName, GameEvents, GameStore, QueuedPack } from '@facet/engine';
import type { ElementalFamily, Family, GemId, PackTier, Rarity, RealmId } from '@facet/content';
import {
  CONTENT,
  PACK_TIERS,
  RARITIES,
  REALM_FAMILIES,
  RELIC_GEMS,
  isElementalFamily,
} from '@facet/content';
import type { ClipId } from './clips';
import { EVENT_CLIPS } from './clips';
import { SOCKET_CLIPS } from './clips-turrets';
import { HIT_CLIPS, STING_CLIPS } from './clips-realms';
import { firePlay } from './fire';
import { ULT_READY_SEMIS, ULT_STING } from './clips-ults';

export interface ClipPlay {
  clip: ClipId;
  /** Playback rate; < 1 is lower and longer (a bigger gem). */
  rate?: number;
  gain?: number;
  /** Seconds after the event. */
  delay?: number;
}

/**
 * What the payload does not say but the sound needs (E8). audio.ts fills it
 * from the store; tests and the debug panel pass nothing.
 */
export interface EventContext {
  /** Elemental family of the realm layer the event's lode sits in, else null. */
  layerFamily?: (depth: number | undefined) => ElementalFamily | null;
  /** Family of a gem id (store content, so fixture gems resolve too). */
  gemFamily?: (id: GemId | undefined) => Family | null;
}

/** Depths per Mine layer (LodeView.family changes every 10 depths). */
const LAYER_DEPTHS = 10;
const layerOf = (depth: number) => Math.floor((Math.max(1, depth) - 1) / LAYER_DEPTHS);

/** The live context for a store: realm layer from Derived.lode, gem families from its content. */
export function storeEventContext(store: Pick<GameStore, 'derived' | 'content'>): EventContext {
  let families: Map<string, Family> | null = null;
  return {
    layerFamily(depth) {
      const v = store.derived.lode.peek();
      if (!v.realmLayer || !isElementalFamily(v.family)) return null;
      // A break can already show the next layer's lode: only voice the layer the event's depth is in.
      return depth === undefined || layerOf(depth) === layerOf(v.depth) ? v.family : null;
    },
    gemFamily(id) {
      if (!id) return null;
      families ??= new Map(
        store.content.gems.flatMap((g) => (g.family ? [[g.id, g.family] as const] : [])),
      );
      return families.get(id) ?? gemFamily(id);
    },
  };
}

type Resolver<E extends GameEventName> = (
  p: Partial<GameEvents[E]>,
  ctx: EventContext,
) => ClipPlay[];
type Variants = { [E in GameEventName]?: Resolver<E> };

let rarityById: Map<string, Rarity> | null = null;
/** Rarity of a gem id, or null when unknown (fixtures, partial payloads). */
export function gemRarity(id: GemId | undefined): Rarity | null {
  if (!id) return null;
  rarityById ??= new Map([...CONTENT.gems, ...RELIC_GEMS].map((g) => [g.id, g.rarity]));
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

let familyById: Map<string, Family> | null = null;
/** Family of a gem id in the launch catalog (elemental gems once E1 adds them), or null. */
export function gemFamily(id: GemId | undefined): Family | null {
  if (!id) return null;
  familyById ??= new Map(
    [...CONTENT.gems, ...RELIC_GEMS].flatMap((g) => (g.family ? [[g.id, g.family] as const] : [])),
  );
  return familyById.get(id) ?? null;
}

const realmFamily = (realm: RealmId | null | undefined): ElementalFamily | null =>
  realm ? (REALM_FAMILIES[realm]?.[0] ?? null) : null;

/** The element hit layered on a lode in a realm layer. */
const hitLayer = (f: ElementalFamily | null, rate: number, gain: number): ClipPlay[] =>
  f ? [{ clip: HIT_CLIPS[f], rate, gain }] : [];

/** The element sting on a card reveal of an elemental gem, just after the reveal hit. */
const revealSting =
  (base: ClipId) =>
  ({ card }: Partial<GameEvents['card.reveal.common']>, ctx: EventContext): ClipPlay[] => {
    const f = (ctx.gemFamily ?? gemFamily)(card?.gemId);
    return [
      { clip: base },
      ...(isElementalFamily(f) ? [{ clip: STING_CLIPS[f], delay: 0.05, gain: 0.8 }] : []),
    ];
  };

/** Deeper lodes are bigger gems: up to a fourth lower by depth 100. */
export const depthRate = (depth: number | undefined): number =>
  1 - Math.min(0.25, Math.max(0, (depth ?? 1) - 1) * 0.0025);

/** The advance swell climbs a semitone per depth toward the next boss (every 10). */
export const advanceRate = (depth: number | undefined): number =>
  Math.pow(2, (Math.max(1, depth ?? 1) % 10) / 12);

const semis = (n: number) => Math.pow(2, n / 12);

/** Fusion climbs a semitone per chain link (link 1 = as rendered), capped at an octave. */
export const fusionRate = (chain: number | undefined): number =>
  semis(Math.min(12, Math.max(0, Math.floor(chain ?? 1) - 1)));

/** The rarity a fusion of three `from` gems produces. */
const fusedRarity = (from: Rarity | undefined): Rarity | null => {
  const i = from ? RARITIES.indexOf(from) : -1;
  return i >= 0 ? (RARITIES[Math.min(RARITIES.length - 1, i + 1)] ?? null) : null;
};

/** Colossus cracks groan deeper as HP falls: stage 1..9, down to a fifth lower. */
export const colossusCrackRate = (stage: number | undefined): number =>
  semis(-Math.min(9, Math.max(1, stage ?? 1)) * (7 / 9));

export const EVENT_CLIP_VARIANTS: Variants = {
  'lode.crack': ({ stage, depth }, ctx) => {
    const s = Math.min(3, Math.max(1, stage ?? 2));
    const clip: ClipId = s === 1 ? 'crack1' : s === 2 ? 'crack2' : 'crack3';
    const rate = depthRate(depth);
    return [{ clip, rate }, ...hitLayer(ctx.layerFamily?.(depth) ?? null, rate, 0.4 + s * 0.1)];
  },
  'lode.break': ({ depth, trait, boss }, ctx) => {
    // Boss breaks are voiced by boss.win.
    if (boss) return [];
    const hit = hitLayer(ctx.layerFamily?.(depth) ?? null, depthRate(depth), 0.85);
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
    return [...layers, ...hit];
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
  // Phase 2 (Y6) -------------------------------------------------------------
  // Each hardpoint opens a whole step higher than the last, slot 0..5.
  'hardpoint.open': ({ slot }) => [
    { clip: 'hardpointOpen', rate: semis(Math.min(10, Math.max(0, slot ?? 0) * 2)) },
  ],
  // Clamp on, then one test shot of the placed type.
  'emplacement.placed': ({ type }) =>
    type === null
      ? [{ clip: 'emplacementCleared' }]
      : type
        ? [{ clip: 'emplacementPlaced' }, { ...firePlay(type), delay: 0.28 }]
        : [{ clip: 'emplacementPlaced' }],
  'emplacement.unlocked': ({ id }) => [
    { clip: 'emplacementUnlocked' },
    ...(id ? [{ ...firePlay(id), delay: 0.5, gain: 0.8 }] : []),
  ],
  'fusion.slam': ({ from, chain }) => {
    const rate = fusionRate(chain);
    const plays: ClipPlay[] = [{ clip: 'fusionSlam', rate }];
    // Sparkle for what came out, timed with the slam (0.18 s into the clip).
    for (const l of rarityLayer(fusedRarity(from), 0.18 / rate))
      plays.push({ ...l, rate: (l.rate ?? 1) * rate });
    return plays;
  },
  'auto.turret': ({ count }) => [{ clip: 'autoTurret', gain: (count ?? 1) > 1 ? 1 : 0.8 }],
  'auto.pack': ({ tier }) => [{ clip: 'autoPack', rate: semis(tierIndex(tier) * 2) }],
  // Later Colossi are bigger: down a semitone each, up to a fourth.
  'colossus.arrive': ({ number }) => [
    { clip: 'colossusArrive', rate: semis(-Math.min(5, Math.max(0, (number ?? 1) - 1))) },
  ],
  'colossus.crack': ({ stage }) => {
    const s = Math.min(9, Math.max(1, stage ?? 1));
    const plays: ClipPlay[] = [
      { clip: 'colossusCrack', rate: colossusCrackRate(s), gain: 0.6 + s * 0.045 },
    ];
    // Past half HP the shell starts to give: the lode groan joins.
    if (s >= 5) plays.push({ clip: 'crack3', rate: 0.6, gain: 0.3 + (s - 5) * 0.1, delay: 0.04 });
    return plays;
  },
  'colossus.defeat': ({ number, packs }) => {
    const rate = semis(-Math.min(5, Math.max(0, (number ?? 1) - 1)) / 2);
    const plays: ClipPlay[] = [{ clip: 'colossusFall', rate }];
    if (packs?.length) {
      const best = bestTier(packs);
      plays.push({
        clip: best >= tierIndex('royal') ? 'packDropRare' : 'packDrop',
        delay: 1.4,
        rate: semis(best * 2),
      });
    }
    return plays;
  },
  // Turret expansion (T9) ----------------------------------------------------
  // Each Seam rank climbs a whole step, up to an octave; the fanfare stays bright late.
  'seam.struck': ({ rank }) => [{ clip: 'seamRankUp', rate: seamRate(rank) }],
  // Slots 0..2 open a minor third apart.
  'socket.open': ({ slot }) => [
    { clip: 'socketOpen', rate: semis(Math.min(2, Math.max(0, slot ?? 0)) * 3) },
  ],
  'socket.set': ({ gemId, family, reward }) => {
    if (gemId === null) return [{ clip: 'socketClear' }];
    const plays: ClipPlay[] = [{ clip: family ? SOCKET_CLIPS[family] : 'socketLumen' }];
    plays.push(...rarityLayer(gemRarity(gemId), 0.22));
    if (reward?.length)
      plays.push({ clip: 'packDrop', delay: 0.5, rate: semis(bestTier(reward) * 2) });
    return plays;
  },
  'mark.bought': ({ mark, reward }) => {
    const m = Math.min(5, Math.max(2, mark ?? 2));
    // Mark II..V: two semitones higher each, so a player hears the track climb.
    const plays: ClipPlay[] = [{ clip: 'markBoltDown', rate: semis((m - 2) * 2) }];
    if (m === 3 || m === 5)
      plays.push({ clip: 'markMajor', delay: 0.45, rate: semis(m === 5 ? 5 : 0) });
    if (reward?.packs?.length)
      plays.push({ clip: 'packDrop', delay: 0.9, rate: semis(bestTier(reward.packs) * 2) });
    if (reward?.keys) plays.push({ clip: 'key', delay: 1.0 });
    return plays;
  },
  // A second banked charge chimes a major third higher.
  'volley.ready': ({ charges }) => [
    { clip: 'volleyReady', rate: semis((charges ?? 1) >= 2 ? 4 : 0) },
  ],
  // Auto-Volley fires once a minute on every screen: a touch quieter than a tap.
  'volley.fire': ({ auto, mult }) => [
    {
      clip: 'volleySlam',
      gain: auto ? 0.75 : 1,
      rate: semis(Math.min(4, Math.max(0, (mult ?? 2) - 2))),
    },
  ],
  'volley.end': () => [{ clip: 'volleyEnd', gain: 0.7 }],
  // Hardpoint ults (H3): one sting per type; the ready bell steps up per type.
  'ult.ready': ({ type }) => [{ clip: 'ultReady', rate: semis(type ? ULT_READY_SEMIS[type] : 0) }],
  'ult.fire': ({ type, lodes, bossWon }) => {
    const plays: ClipPlay[] = [{ clip: type ? ULT_STING[type] : 'ultGatling' }];
    // A boss won outright gets the victory chord under the sting.
    if (bossWon) plays.push({ clip: 'ultReady', delay: 1, rate: semis(-5), gain: 0.7 });
    else if ((lodes ?? 0) >= 5)
      plays.push({ clip: 'ultReady', delay: 1.1, rate: semis(7), gain: 0.5 });
    return plays;
  },
  'ult.end': () => [{ clip: 'ultEnd', gain: 0.7 }],
  // Elemental Realms (E8) ----------------------------------------------------
  'card.reveal.common': revealSting('revealCommon'),
  'card.reveal.uncommon': revealSting('revealUncommon'),
  'card.reveal.rare': revealSting('revealRare'),
  'card.reveal.epic': revealSting('revealEpic'),
  'card.reveal.legendary': revealSting('revealLegendary'),
  'card.reveal.mythic': revealSting('revealMythic'),
  // The old realm's element fades low under the riser; the new one rings as the floor drops.
  'attune.start': ({ realm, from }) => {
    const to = realmFamily(realm);
    const was = realmFamily(from);
    return [
      { clip: 'attuneStart' },
      ...(was ? [{ clip: STING_CLIPS[was], rate: semis(-5), gain: 0.5 }] : []),
      ...(to ? [{ clip: STING_CLIPS[to], delay: ATTUNE_DROP_S, rate: semis(-2) }] : []),
    ];
  },
  'attune.done': ({ realm, firstVisit, packs }) => {
    const to = realmFamily(realm);
    const plays: ClipPlay[] = [{ clip: 'attuneArrive' }];
    if (to) plays.push({ clip: STING_CLIPS[to], delay: 0.05 });
    if (firstVisit) plays.push({ clip: 'sparkleLegendary', delay: 0.55, gain: 0.8 });
    if (packs?.length) plays.push({ clip: 'packDropRare', delay: 0.9 });
    return plays;
  },
  'sigil.earned': ({ realm }) => {
    const f = realmFamily(realm);
    return [
      { clip: 'sigilEarned' },
      ...(f ? [{ clip: STING_CLIPS[f], delay: 0.1, gain: 0.8 }] : []),
    ];
  },
  // Each Seed growing at once plants a step higher, up to a fifth.
  'seed.planted': ({ seeds }) => [
    { clip: 'seedPlant', rate: semis(Math.min(7, Math.max(0, (seeds ?? 1) - 1) * 2)) },
  ],
  'seed.ripe': ({ packs }) => {
    const n = packs?.length ?? 1;
    const plays: ClipPlay[] = [{ clip: 'seedRipe' }];
    if (n > 1) plays.push({ clip: 'packDrop', delay: 0.3, rate: semis(4), gain: 0.6 });
    if (n > 3) plays.push({ clip: 'packDrop', delay: 0.38, rate: semis(7), gain: 0.45 });
    return plays;
  },
};

/** Seconds into attuneStart when the floor drops (the sub fall). E7 can time the camera drop to it. */
export const ATTUNE_DROP_S = 1.45;

/** Seam fanfare rate: rank 1 as rendered, a whole step per rank, capped at an octave. */
export const seamRate = (rank: number | undefined): number =>
  semis(Math.min(12, Math.max(0, Math.floor(rank ?? 1) - 1) * 2));

/** The plays for an event with this payload. Falls back to the event's default clip. */
export function clipsForEvent<E extends GameEventName>(
  event: E,
  payload?: GameEvents[E],
  ctx: EventContext = {},
): ClipPlay[] {
  const v = EVENT_CLIP_VARIANTS[event];
  if (v) {
    try {
      return v(payload ?? {}, ctx);
    } catch {
      /* A malformed payload must never cost the sound. */
    }
  }
  return [{ clip: EVENT_CLIPS[event] }];
}
