/**
 * Phase 1 fixtures (X0). UI threads (X2 Mine, X4 seals/queue, X6 Glints, X7
 * Commissions, X3 trophies, X5 workshop) render against these through
 * store.actions.replaceState(...) until the real systems land. Pure data
 * builders, deterministic, no clock.
 */
import type { CommissionDef, Content, GemId, LodeTraitId, Rarity } from '@facet/content';
import { FAMILIES, LODE_TUNING, RARITIES, SEALS } from '@facet/content';
import { createInitialState, freshLode, queuedPack } from './state';
import { isBossDepth, lodeBaseHp } from './systems/lode';
import type {
  ChoiceOffer,
  CommissionsState,
  GameState,
  GlintPrize,
  GlintState,
  LodeState,
  QueuedPack,
} from './types';

export interface LodeFixtureOptions {
  depth?: number;
  /** 0..1, default 1. */
  hpFraction?: number;
  trait?: LodeTraitId;
  upcoming?: LodeTraitId[];
  skin?: GemId | null;
  /** At a boss depth: 'fighting' starts a fight with `bossTimeLeftS` left; 'waiting' shows it unchallenged. */
  boss?: 'fighting' | 'waiting' | 'farming';
  bossTimeLeftS?: number;
  bossesCleared?: number;
}

/** A lode at any depth. A boss option moves depth to the nearest boss depth at or above it. */
export function fixtureLode(o: LodeFixtureOptions = {}): LodeState {
  let depth = Math.max(1, Math.floor(o.depth ?? 1));
  if (o.boss && !isBossDepth(depth))
    depth = Math.ceil(depth / LODE_TUNING.bossEvery) * LODE_TUNING.bossEvery;
  const boss = isBossDepth(depth) && o.boss !== undefined;
  const fighting = boss && o.boss === 'fighting';
  const farming = boss && o.boss === 'farming';
  // A farm lode is a normal lode of the previous depth.
  const maxHp =
    fighting || (boss && !farming)
      ? lodeBaseHp(depth) * LODE_TUNING.bossHpMult
      : lodeBaseHp(farming ? depth - 1 : depth);
  const frac = Math.min(1, Math.max(0, o.hpFraction ?? 1));
  return {
    ...freshLode(),
    depth,
    hp: maxHp * frac,
    maxHp,
    trait: o.trait ?? 'plain',
    upcoming: o.upcoming ?? ['rich', 'plain', 'geode'],
    skin: o.skin ?? null,
    boss: fighting
      ? {
          timeLeftS: o.bossTimeLeftS ?? 18,
          durationS: LODE_TUNING.bossDurationS,
          weakPointInS: 1.5,
          weakPointLeftS: 0,
        }
      : null,
    farming,
    bossesCleared: o.bossesCleared ?? Math.floor((depth - 1) / LODE_TUNING.bossEvery),
  };
}

export function fixtureGlint(
  o: { prize?: GlintPrize | null; leftS?: number; streak?: number; frenzyLeftS?: number } = {},
): GlintState {
  const prize = o.prize === undefined ? 'pack' : o.prize;
  return {
    nextInS: 200,
    active: prize === null ? null : { leftS: o.leftS ?? 6, prize },
    streak: o.streak ?? 2,
    frenzyLeftS: o.frenzyLeftS ?? 0,
  };
}

/** One pack per seal, then free drops from each source, then two plain bought packs. */
export function fixtureSealedQueue(): QueuedPack[] {
  return [
    ...SEALS.map((seal, i) =>
      queuedPack(i % 2 === 0 ? 'brilliant' : 'polished', {
        seal,
        family: seal === 'family' ? FAMILIES[1] : null,
      }),
    ),
    queuedPack('polished', { source: 'boss' }),
    queuedPack('rough', { source: 'glint', seal: 'twin' }),
    queuedPack('polished', { source: 'haul' }),
    queuedPack('brilliant', { source: 'commission' }),
    queuedPack('rough'),
    queuedPack('rough'),
  ];
}

/** Commission defs the fixtures reference, so the UI can render names before X7 fills the pool. */
export const FIXTURE_COMMISSIONS: readonly CommissionDef[] = [
  {
    id: 'fx-open-10',
    name: 'Busy Hands',
    description: 'Open 10 packs.',
    kind: 'openPacks',
    goal: 10,
  },
  {
    id: 'fx-break-25',
    name: 'Deep Work',
    description: 'Break 25 lodes.',
    kind: 'breakLodes',
    goal: 25,
  },
  {
    id: 'fx-find-epic',
    name: 'Eye for Quality',
    description: 'Find an Epic or better.',
    kind: 'findRarity',
    goal: 1,
    rarity: 'epic',
  },
];

/** Three slots: one claimed, one done but unclaimed, one in progress. */
export function fixtureCommissions(dayKey = '2026-12-10'): CommissionsState {
  const [a, b, c] = FIXTURE_COMMISSIONS;
  return {
    dayKey,
    slots: [
      { id: a!.id, progress: a!.goal, claimed: true },
      { id: b!.id, progress: b!.goal, claimed: false },
      { id: c!.id, progress: 0, claimed: false },
    ],
    crateClaimed: false,
    daysPlayed: 6,
  };
}

/** Three family gems of rising rarity (rare, epic, legendary where the catalog has them). */
export function fixtureChoice(
  content: Content,
  source: ChoiceOffer['source'] = 'boss',
): ChoiceOffer {
  const want: Rarity[] = ['rare', 'epic', 'legendary'];
  const gems = want.map((r, i) => {
    const pool = content.gems.filter((g) => g.family !== null && g.rarity === r);
    const any = content.gems.filter((g) => g.family !== null);
    return (
      (pool[i % Math.max(1, pool.length)] ?? any[i % Math.max(1, any.length)])?.id ?? `gem-${i}`
    );
  });
  return { gems, source };
}

export interface Phase1FixtureOptions {
  lode?: LodeFixtureOptions;
  glint?: Parameters<typeof fixtureGlint>[0];
  /** Own every family gem up to this rarity at 5 stars with overflow (Radiant candidates). */
  collectionUpTo?: Rarity;
  seed?: number;
}

/**
 * A mid-run state with every Phase 1 field populated: a damaged lode, a Glint
 * on screen, a sealed queue, Commissions, a pending choice, a wishlist pin,
 * records, trophies and counters.
 */
export function phase1FixtureState(content: Content, o: Phase1FixtureOptions = {}): GameState {
  const s = createInitialState({ now: 1_765_000_000_000, seed: o.seed ?? 7 });
  const upTo = RARITIES.indexOf(o.collectionUpTo ?? 'rare');
  let i = 0;
  for (const g of content.gems) {
    if (g.family === null || RARITIES.indexOf(g.rarity) > upTo) continue;
    s.collection[g.id] = {
      stars: i % 6,
      overflow: i % 6 === 5 ? 12 : 0,
      firstFound: s.createdAt + i * 60_000,
      seen: i % 4 !== 0,
      radiant: i % 12 === 5,
    };
    i++;
  }
  s.currencies = { dust: 125_000, shards: 4_200, prisms: 3, keys: 2 };
  s.run.mines = 23;
  s.run.elapsedS = 25 * 60;
  s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
  s.run.lode = fixtureLode({ depth: 40, hpFraction: 0.62, ...o.lode });
  s.records = { bestDepth: 54, bossDepths: [10, 20, 30, 40, 50], bestRunDust: 0 };
  s.glint = fixtureGlint(o.glint);
  s.packQueue = fixtureSealedQueue();
  s.commissions = fixtureCommissions();
  s.choices = [fixtureChoice(content)];
  const missing = content.gems.find((g) => g.family !== null && !s.collection[g.id]);
  s.wishlist = missing?.id ?? null;
  const tracked = content.achievements.slice(0, 6).map((a) => a.id);
  s.achievements = tracked;
  s.trophiesClaimed = tracked.slice(0, 3);
  s.milestonesClaimed = [1, 2];
  s.stats = {
    ...s.stats,
    totalPacksOpened: 140,
    totalTaps: 420,
    totalDustEarned: 2_400_000,
    playTimeS: 3 * 3600,
    lodesBroken: 312,
    bossesBeaten: 9,
    glintsCaught: 14,
    sealedPacksOpened: 17,
  };
  s.refines = 2;
  return s;
}
