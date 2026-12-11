/**
 * Fusion Press (Phase 2, expansion plan feature 12). Owned by Y3.
 *
 * In a bulk open of at least Mods.fusion.minBatch packs, three shattered
 * duplicates (cards with shards > 0 past the star cap) of one rarity fuse into
 * one gem of the next rarity, up to Mods.fusion.topRarity. The three fused
 * cards pay no Shards (take them back, and their overflow). Outputs can chain.
 *
 * Contract (Y0): store.ts calls bulkOpened after every bulk open with the
 * batch; push FusionLink entries to bulk.fusions and apply outputs with
 * ctx.applyGem. Mods.fusion is set by the 'fusion' upgrade effect (economy.ts);
 * the Crucible relic raises topRarity in this system's mods hook.
 */
import type { GemDef, GemId, Rarity } from '@facet/content';
import { MAX_STARS, RARITIES } from '@facet/content';
import { RARITY_RANK } from '../tuning';
import type { BulkOpen, FusionInput, GameState, OpenResult, RevealedCard } from '../types';
import { familyInPlay } from './realm';
import type { EngineSystem, SystemContext } from './types';

/** Relic effect id of the Crucible: lets the Press fuse Legendaries into a Mythic. */
export const CRUCIBLE_EFFECT = 'fusion-to-mythic';

/** Cards consumed by one fusion. */
export const FUSION_SIZE = 3;

/** One fusable card: a pack card or an earlier fusion's output. */
interface Candidate {
  input: FusionInput;
  gemId: GemId;
  rarity: Rarity;
  shards: number;
  /** 0 for a pack card, the link's chain for a fusion output. */
  chain: number;
}

/**
 * Cards in the batch that shattered past the star cap, in open order.
 *
 * A card past the cap has starsAfter === starCap (MAX_STARS, or 6 with Sixth
 * Star), but so does the card that
 * took a gem from 4 to 5 stars. Later cards of a gem whose earlier card in the
 * batch was already at 5 are past the cap for certain. The first 5-star card of
 * a gem is resolved with the pack's starsGained (stars added by its cards) and
 * the gem's overflow; a card that stays ambiguous is not fused (never take a
 * star-adding card).
 */
export function pastCapCards(
  results: readonly OpenResult[],
  collection: GameState['collection'],
  starCap: number = MAX_STARS,
): { pack: number; card: number }[] {
  const atCap = new Set<GemId>();
  /** Definitely past-cap cards per gem over the batch (for the overflow check). */
  const certain = new Map<GemId, number>();
  const verdict: (boolean | null)[][] = results.map((r) => r.cards.map(() => false));
  const pending: { pack: number; card: number; gemId: GemId }[][] = results.map(() => []);
  /** Stars the first-at-cap cards of each pack added between them. */
  const left: number[] = results.map(() => 0);

  results.forEach((r, p) => {
    let stars = 0;
    r.cards.forEach((c, i) => {
      if (c.isNew) {
        // A new gem starts at 0 stars; a later copy in the batch counts from there.
        return;
      }
      if (c.starsAfter < starCap) {
        stars += 1;
        return;
      }
      if (atCap.has(c.gemId)) {
        verdict[p]![i] = true;
        certain.set(c.gemId, (certain.get(c.gemId) ?? 0) + 1);
        return;
      }
      atCap.add(c.gemId);
      verdict[p]![i] = null;
      pending[p]!.push({ pack: p, card: i, gemId: c.gemId });
    });
    left[p] = r.starsGained - stars;
  });

  /** Settle a pack's open cards when its star count leaves one answer. */
  const settle = (p: number) => {
    const open = pending[p]!.filter((o) => verdict[p]![o.card] === null);
    const stars = left[p]! - pending[p]!.filter((o) => verdict[p]![o.card] === false).length;
    if (stars <= 0) for (const o of open) verdict[p]![o.card] = true;
    else if (stars >= open.length) for (const o of open) verdict[p]![o.card] = false;
  };
  results.forEach((_, p) => settle(p));

  // Overflow check: a gem whose overflow equals its certain past-cap cards had
  // no room for one more, so its ambiguous first card added the fifth star.
  results.forEach((_, p) => {
    for (const o of pending[p]!) {
      if (verdict[p]![o.card] !== null) continue;
      const overflow = collection[o.gemId]?.overflow ?? 0;
      if (overflow <= (certain.get(o.gemId) ?? 0)) verdict[p]![o.card] = false;
    }
    settle(p);
  });

  const out: { pack: number; card: number }[] = [];
  results.forEach((r, p) =>
    r.cards.forEach((c, i) => {
      if (verdict[p]![i] === true && c.shards > 0) out.push({ pack: p, card: i });
    }),
  );
  return out;
}

const nextRarity = (r: Rarity): Rarity | null => RARITIES[RARITY_RANK[r] + 1] ?? null;

/** Take back a fused card's Shards and its overflow. */
function refund(s: GameState, gemId: GemId, shards: number): void {
  if (shards > 0) {
    s.currencies.shards = Math.max(0, s.currencies.shards - shards);
    s.stats.totalShardsEarned = Math.max(0, s.stats.totalShardsEarned - shards);
  }
  const entry = s.collection[gemId];
  if (entry && entry.overflow > 0) s.collection[gemId] = { ...entry, overflow: entry.overflow - 1 };
}

/** Run the Press over a bulk open. Mutates s, bulk.results and bulk.fusions. */
export function fuseBulk(s: GameState, bulk: BulkOpen, ctx: SystemContext): void {
  const press = ctx.mods.fusion;
  if (!press || bulk.results.length < press.minBatch) return;
  const gemsById = new Map<GemId, GemDef>(ctx.content.gems.map((g) => [g.id, g]));
  const pools = new Map<Rarity, Candidate[]>(RARITIES.map((r) => [r, []]));

  for (const at of pastCapCards(bulk.results, s.collection, ctx.mods.starCap)) {
    const card = bulk.results[at.pack]!.cards[at.card]!;
    const gem = gemsById.get(card.gemId);
    if (!gem || gem.family === null) continue;
    pools.get(gem.rarity)!.push({
      input: at,
      gemId: gem.id,
      rarity: gem.rarity,
      shards: card.shards,
      chain: 0,
    });
  }

  const top = RARITY_RANK[press.topRarity];
  const touched = new Set<number>();
  for (const from of RARITIES) {
    const to = nextRarity(from);
    if (!to || RARITY_RANK[to] > top) break;
    const outs = ctx.content.gems.filter((g) => familyInPlay(s, g.family) && g.rarity === to);
    if (outs.length === 0) break;
    const pool = pools.get(from)!;
    // Chain outputs fuse first so chains run as long as the batch allows.
    pool.sort((a, b) => b.chain - a.chain);
    while (pool.length >= FUSION_SIZE) {
      const inputs = pool.splice(0, FUSION_SIZE);
      for (const c of inputs) {
        refund(s, c.gemId, c.shards);
        if ('pack' in c.input) {
          const r = bulk.results[c.input.pack]!;
          const cards = r.cards.slice();
          cards[c.input.card] = { ...cards[c.input.card]!, shards: 0 };
          bulk.results[c.input.pack] = { ...r, cards };
          touched.add(c.input.pack);
        } else {
          const link = bulk.fusions[c.input.fusion]!;
          bulk.fusions[c.input.fusion] = { ...link, output: { ...link.output, shards: 0 } };
        }
      }
      const gem = ctx.withRng(s, (rng) => outs[rng.int(outs.length)]!);
      const before = s.collection[gem.id];
      const wasCapped = !!before && before.stars >= ctx.mods.starCap;
      const output: RevealedCard = ctx.applyGem(s, gem.id);
      const chain = 1 + Math.max(...inputs.map((c) => c.chain));
      const index = bulk.fusions.length;
      bulk.fusions.push({ from, inputs: inputs.map((c) => c.input), output, chain });
      s.stats.fusions += 1;
      if (wasCapped && output.shards > 0)
        pools.get(to)!.push({
          input: { fusion: index },
          gemId: gem.id,
          rarity: to,
          shards: output.shards,
          chain,
        });
    }
  }

  for (const p of touched) {
    const r = bulk.results[p]!;
    bulk.results[p] = { ...r, shards: r.cards.reduce((a, c) => a + c.shards, 0) };
  }
}

export const fusionSystem: EngineSystem = {
  id: 'fusion',
  mods(_s, _content, m) {
    if (
      m.fusion &&
      m.relics.has(CRUCIBLE_EFFECT) &&
      RARITY_RANK[m.fusion.topRarity] < RARITY_RANK.mythic
    )
      m.fusion = { ...m.fusion, topRarity: 'mythic' };
  },
  bulkOpened(s, bulk, ctx) {
    fuseBulk(s, bulk, ctx);
  },
};
