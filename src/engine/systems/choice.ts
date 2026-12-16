/**
 * Jeweler's Choice (X4 owns this file). Other systems call offerChoice to
 * queue an offer; the UI calls chooseGem through the store.
 *
 * An offer is three distinct family gems face up. Each rolls Rare 60%, Epic 30%,
 * Legendary 9%, Mythic 1%. At least one is unowned whenever an unowned gem of a
 * rolled rarity exists. Gems at the star cap are only offered when no gem of
 * any offer rarity is below it (late game they paid nothing but Shards). Keeping one applies it like a pack card; the two passed
 * gems pay 10% of their shatter value in Shards.
 */
import type { GemDef, Rarity } from '@facet/content';
import { SHATTER_SHARDS } from '@facet/content';
import { ActionError } from '../errors';
import { shatterShards, starCapOf } from '../economy';
import type { Rng } from '../rng';
import { RARITY_RANK } from '../tuning';
import type { ChoiceOffer, ChoiceSource, GameState } from '../types';
import { familyInPlay } from './realm';
import type { SystemContext } from './types';

export const CHOICE_TUNING = {
  /** Offer rarity weights. */
  weights: { rare: 0.6, epic: 0.3, legendary: 0.09, mythic: 0.01 } as Readonly<
    Partial<Record<Rarity, number>>
  >,
  size: 3,
  /** Share of a passed gem's shatter value paid in Shards. */
  passedShare: 0.1,
} as const;

const OFFER_RARITIES = Object.keys(CHOICE_TUNING.weights) as Rarity[];

/** Shards paid for the gems not kept (10% of their shatter value, at least 1 each). */
export function passedShards(gems: readonly GemDef[]): number {
  return gems.reduce(
    (t, g) => t + Math.max(1, Math.round(SHATTER_SHARDS[g.rarity] * CHOICE_TUNING.passedShare)),
    0,
  );
}

/** Roll the three gems of an offer. Pure given the RNG. */
export function rollChoiceGems(
  gems: readonly GemDef[],
  owned: (id: string) => boolean,
  rng: Rng,
  /** True for a gem at the star cap: left out while any other gem can still be offered. */
  maxed?: (id: string) => boolean,
): string[] {
  const all = gems.filter((g) => g.family !== null);
  // Leave out gems at the star cap while an offer-rarity gem below it exists.
  let family = all;
  if (maxed) {
    const useful = all.filter((g) => !maxed(g.id));
    if (useful.some((g) => g.rarity in CHOICE_TUNING.weights)) family = useful;
  }
  const byRarity = new Map<Rarity, GemDef[]>();
  for (const g of family) {
    const list = byRarity.get(g.rarity) ?? [];
    list.push(g);
    byRarity.set(g.rarity, list);
  }
  const weights = OFFER_RARITIES.map((r) =>
    (byRarity.get(r)?.length ?? 0) > 0 ? (CHOICE_TUNING.weights[r] ?? 0) : 0,
  );
  if (weights.every((w) => w === 0)) return [];
  const picked: GemDef[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < CHOICE_TUNING.size; i++) {
    const rarity = OFFER_RARITIES[rng.weighted(weights)]!;
    let pool = (byRarity.get(rarity) ?? []).filter((g) => !taken.has(g.id));
    // A rarity can run out of distinct gems in tiny catalogs (or once few gems
    // are below the cap): fall back to any untaken gem, capped ones last.
    if (pool.length === 0) pool = family.filter((g) => !taken.has(g.id));
    if (pool.length === 0) pool = all.filter((g) => !taken.has(g.id));
    if (pool.length === 0) break;
    const g = pool[rng.int(pool.length)]!;
    picked.push(g);
    taken.add(g.id);
  }
  // Guarantee one unowned gem when a rolled rarity still has one.
  if (!picked.some((g) => !owned(g.id))) {
    for (let i = 0; i < picked.length; i++) {
      const pool = (byRarity.get(picked[i]!.rarity) ?? []).filter(
        (g) => !owned(g.id) && !taken.has(g.id),
      );
      if (pool.length === 0) continue;
      const g = pool[rng.int(pool.length)]!;
      taken.delete(picked[i]!.id);
      picked[i] = g;
      taken.add(g.id);
      break;
    }
  }
  return picked.map((g) => g.id);
}

/** Roll three gems and append an offer to state.choices (emits choice.offered). */
export function offerChoice(s: GameState, source: ChoiceSource, ctx: SystemContext): void {
  const cap = starCapOf(s, ctx.content);
  const gems = ctx.withRng(s, (rng) =>
    rollChoiceGems(
      // Elemental Realms: only families in play (surface, plus the attuned realm's).
      ctx.content.gems.filter((g) => familyInPlay(s, g.family)),
      (id) => s.collection[id] !== undefined,
      rng,
      (id) => (s.collection[id]?.stars ?? -1) >= cap,
    ),
  );
  if (gems.length === 0) return;
  const offer: ChoiceOffer = { gems, source };
  s.choices = [...s.choices, offer];
  ctx.events.emit('choice.offered', { index: s.choices.length - 1, offer });
}

export function chooseGem(s: GameState, offer: number, pick: number, ctx: SystemContext): void {
  const o = s.choices[offer];
  if (!o) throw new ActionError('invalid', `no choice offer at ${offer}`);
  const id = o.gems[pick];
  if (id === undefined || !Number.isInteger(pick))
    throw new ActionError('invalid', `no gem ${pick} in offer ${offer}`);
  const byId = (gid: string) => ctx.content.gems.find((g) => g.id === gid);
  const gem = byId(id);
  if (!gem) throw new ActionError('invalid', `unknown gem ${id}`);

  let shards = 0;
  const entry = s.collection[id];
  if (!entry) {
    s.collection[id] = {
      stars: 0,
      overflow: 0,
      firstFound: ctx.now(),
      seen: false,
      radiant: false,
    };
  } else if (entry.stars < ctx.mods.starCap) {
    s.collection[id] = { ...entry, stars: entry.stars + 1 };
    shards += shatterShards(gem, false, ctx.mods);
  } else {
    s.collection[id] = { ...entry, overflow: entry.overflow + 1 };
    shards += shatterShards(gem, true, ctx.mods);
  }
  const passed = o.gems
    .filter((_, i) => i !== pick)
    .map(byId)
    .filter((g): g is GemDef => g !== undefined);
  shards += passedShards(passed);
  if (shards > 0) ctx.addShards(s, shards);
  s.stats.bestRarityFound = Math.max(s.stats.bestRarityFound, RARITY_RANK[gem.rarity]);
  s.choices = s.choices.filter((_, i) => i !== offer);
  ctx.events.emit('choice.picked', { gemId: id, shards });
}
