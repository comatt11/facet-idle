/**
 * Boosters (fragments rework, Dallas 2026-12-16). Completed sets pay fragments
 * (derived, content SET_FRAGMENTS); rare drops add stored fragments: Royal, Relic
 * and Elemental packs, online boss wins, and every Colossus. Each
 * BOOSTER_FRAGMENT_COST fragments form a booster: it rolls a rarity (with a
 * Legendary pity), BOOSTER_OFFER_SIZE distinct effects of that rarity are dealt
 * and the player keeps one (chooseBooster). One offer at a time; the next deals
 * as soon as one is kept. Owned boosters apply in computeBaseMods (boosters.ts).
 */
import type { BoosterEffectId, BoosterRarity, Content } from '@facet/content';
import {
  BOOSTER_DROPS,
  BOOSTER_EFFECTS,
  BOOSTER_LEGENDARY_PITY,
  BOOSTER_OFFER_SIZE,
  BOOSTER_RARITIES,
  BOOSTER_RARITY_WEIGHTS,
  boosterRarityIndex,
} from '@facet/content';
import { fragmentStatus, setFragments } from '../boosters';
import { completedSets } from '../economy';
import { ActionError } from '../errors';
import type { Rng } from '../rng';
import type { BoosterFragmentSource, BoosterOffer, GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Effects that can be dealt at a rarity. */
export function effectsAt(rarity: BoosterRarity): BoosterEffectId[] {
  const r = boosterRarityIndex(rarity);
  return BOOSTER_EFFECTS.filter(
    (e) => e.minRarity === undefined || boosterRarityIndex(e.minRarity) <= r,
  ).map((e) => e.id);
}

/** Roll a booster: rarity (pity after BOOSTER_LEGENDARY_PITY below Legendary), then distinct effects. */
export function rollBoosterOffer(rng: Rng, sinceLegendary: number): BoosterOffer {
  const pity = sinceLegendary >= BOOSTER_LEGENDARY_PITY;
  const rarities = BOOSTER_RARITIES.filter((r) => !pity || boosterRarityIndex(r) >= 2);
  const rarity = rarities[rng.weighted(rarities.map((r) => BOOSTER_RARITY_WEIGHTS[r]))]!;
  const pool = effectsAt(rarity);
  const effects: BoosterEffectId[] = [];
  while (effects.length < BOOSTER_OFFER_SIZE && pool.length > 0)
    effects.push(pool.splice(rng.int(pool.length), 1)[0]!);
  return { rarity, effects };
}

/** Add drop fragments and emit booster.fragment. */
export function addFragments(
  s: GameState,
  amount: number,
  source: BoosterFragmentSource,
  ctx: SystemContext,
): void {
  if (!(amount > 0)) return;
  s.boosters = { ...s.boosters, dropFragments: s.boosters.dropFragments + amount };
  ctx.events.emit('booster.fragment', { amount, source });
}

/**
 * Deal the next offer when none is pending and enough fragments wait. `sets` =
 * completed set ids now (pass a fresh completedSets after a pack changed them).
 */
export function settleBoosters(
  s: GameState,
  content: Content,
  sets: ReadonlySet<string>,
  ctx: SystemContext,
): void {
  if (s.boosters.offer) return;
  if (fragmentStatus(s, content, sets).queued < 1) return;
  const offer = ctx.withRng(s, (rng) => rollBoosterOffer(rng, s.boosters.sinceLegendary));
  s.boosters = { ...s.boosters, offer };
  ctx.events.emit('booster.offered', { offer });
}

/** Keep effect `pick` of the pending offer. The next offer deals at once if fragments wait. */
export function chooseBooster(s: GameState, pick: number, ctx: SystemContext): void {
  const offer = s.boosters.offer;
  if (!offer) throw new ActionError('not-available', 'no booster to form');
  const effect = Number.isInteger(pick) ? offer.effects[pick] : undefined;
  if (effect === undefined) throw new ActionError('invalid', `no effect ${pick} in the offer`);
  const booster = { effect, rarity: offer.rarity };
  const high = boosterRarityIndex(offer.rarity) >= 2;
  s.boosters = {
    ...s.boosters,
    owned: [...s.boosters.owned, booster],
    offer: null,
    sinceLegendary: high ? 0 : s.boosters.sinceLegendary + 1,
  };
  ctx.events.emit('booster.formed', { booster });
  settleBoosters(s, ctx.content, completedSets(s, ctx.content), ctx);
}

export const boostersSystem: EngineSystem = {
  id: 'boosters',

  tick(s, _dtS, ctx) {
    // Colossus: one fragment per defeat (the colossus system counts them).
    const paid = s.boosters.colossiPaid;
    const won = s.stats.colossiDefeated;
    if (won > paid) {
      s.boosters = { ...s.boosters, colossiPaid: won };
      addFragments(s, (won - paid) * BOOSTER_DROPS.colossus, 'colossus', ctx);
    }
    // Bosses at every 50th depth pay once, the first time (records.bossDepths is lifetime).
    const step = BOOSTER_DROPS.bossDepthStep;
    const deepest = s.records.bossDepths.at(-1) ?? 0;
    if (deepest >= s.boosters.bossDepthPaid + step) {
      const due = s.records.bossDepths.filter(
        (d) => d % step === 0 && d > s.boosters.bossDepthPaid,
      );
      s.boosters = { ...s.boosters, bossDepthPaid: Math.floor(deepest / step) * step };
      addFragments(s, due.length, 'boss', ctx);
    }
    if (!s.boosters.offer) settleBoosters(s, ctx.content, ctx.mods.sets, ctx);
  },

  packOpened(s, result, ctx) {
    const chance = BOOSTER_DROPS.pack[result.tier] ?? 0;
    if (chance > 0 && ctx.withRng(s, (rng) => rng.next()) < chance) addFragments(s, 1, 'pack', ctx);
    if (result.setsCompleted.length > 0) {
      const amount = setFragments(ctx.content, new Set(result.setsCompleted));
      if (amount > 0) ctx.events.emit('booster.fragment', { amount, source: 'set' });
    }
    settleBoosters(s, ctx.content, completedSets(s, ctx.content), ctx);
  },
};
