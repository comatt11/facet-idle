import { describe, expect, it } from 'vitest';
import type { Rarity } from '@facet/content';
import { CONTENT, MAX_STARS } from '@facet/content';
import { computeMods } from '../mods';
import { createInitialState, createStore, queuedPack } from '../index';
import type { BulkOpen, GameState, OpenResult, RevealedCard } from '../types';
import { CRUCIBLE_EFFECT, pastCapCards } from './fusion';

const T0 = 1_700_000_000_000;
const RANK: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};
const gem = (id: string) => CONTENT.gems.find((g) => g.id === id)!;

/** Every family gem owned at 5 stars: every duplicate shatters past the cap. */
function maxed(s: GameState, overflow = 3) {
  for (const g of CONTENT.gems)
    if (g.family !== null)
      s.collection[g.id] = {
        stars: MAX_STARS,
        overflow,
        firstFound: T0,
        seen: true,
        radiant: false,
      };
}

function makeStore(patch: (s: GameState) => void, seed = 7) {
  const s = createInitialState({ now: T0, seed });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const press = (s: GameState) => {
  s.run.upgrades['fusion-press'] = 1;
};

const sumShards = (b: BulkOpen) =>
  b.results.reduce((a, r) => a + r.shards, 0) + b.fusions.reduce((a, f) => a + f.output.shards, 0);

describe('Fusion Press content', () => {
  it('is a 600-Shard Refinery node that sets Mods.fusion to Legendary, batch 10', () => {
    const node = CONTENT.upgrades.find((u) => u.id === 'fusion-press')!;
    expect(node).toMatchObject({ tree: 'refinery', baseCost: 600, maxLevel: 1 });
    const s = createInitialState();
    expect(computeMods(s, CONTENT).fusion).toBeNull();
    press(s);
    expect(computeMods(s, CONTENT).fusion).toEqual({ minBatch: 10, topRarity: 'legendary' });
  });

  it('the Crucible relic raises the top rarity to Mythic', () => {
    const crucible = CONTENT.gems.find((g) => g.relicEffect === CRUCIBLE_EFFECT)!;
    expect(crucible).toMatchObject({ id: 'relic-crucible', family: null, rarity: 'mythic' });
    const s = createInitialState();
    s.collection[crucible.id] = {
      stars: 0,
      overflow: 0,
      firstFound: T0,
      seen: true,
      radiant: false,
    };
    expect(computeMods(s, CONTENT).fusion).toBeNull();
    press(s);
    expect(computeMods(s, CONTENT).fusion).toEqual({ minBatch: 10, topRarity: 'mythic' });
  });
});

describe('fusion engine', () => {
  it('does nothing without the Press or below the batch size', () => {
    const none = makeStore((s) => {
      maxed(s);
      s.packQueue = Array.from({ length: 10 }, () => queuedPack('brilliant'));
    });
    expect(none.actions.openBulk(10).fusions).toEqual([]);
    const small = makeStore((s) => {
      maxed(s);
      press(s);
      s.packQueue = Array.from({ length: 9 }, () => queuedPack('brilliant'));
    });
    expect(small.actions.openBulk(10).fusions).toEqual([]);
  });

  it('fuses triples of one rarity into the next, takes back Shards and overflow', () => {
    const store = makeStore((s) => {
      maxed(s);
      press(s);
      s.packQueue = Array.from({ length: 10 }, () => queuedPack('brilliant'));
    });
    const before = store.state.value;
    const bulk = store.actions.openBulk(10);
    const after = store.state.value;
    expect(bulk.fusions.length).toBeGreaterThan(0);
    expect(after.stats.fusions).toBe(bulk.fusions.length);

    // Shards credited equal what the grid shows: fused cards pay none.
    expect(after.currencies.shards - before.currencies.shards).toBeCloseTo(sumShards(bulk), 6);
    expect(after.stats.totalShardsEarned - before.stats.totalShardsEarned).toBeCloseTo(
      sumShards(bulk),
      6,
    );

    const used = new Set<string>();
    for (const [i, f] of bulk.fusions.entries()) {
      expect(f.inputs).toHaveLength(3);
      expect(RANK[gem(f.output.gemId).rarity]).toBe(RANK[f.from] + 1);
      expect(RANK[f.from]).toBeLessThan(RANK.legendary);
      for (const input of f.inputs) {
        const key = JSON.stringify(input);
        expect(used.has(key)).toBe(false);
        used.add(key);
        if ('pack' in input) {
          const c = bulk.results[input.pack]!.cards[input.card]!;
          expect(c.shards).toBe(0);
          expect(gem(c.gemId).rarity).toBe(f.from);
        } else {
          expect(input.fusion).toBeLessThan(i);
          expect(bulk.fusions[input.fusion]!.output.shards).toBe(0);
          expect(f.chain).toBeGreaterThan(bulk.fusions[input.fusion]!.chain);
        }
      }
      const chainIn = f.inputs.map((x) => ('fusion' in x ? bulk.fusions[x.fusion]!.chain : 0));
      expect(f.chain).toBe(1 + Math.max(...chainIn));
    }

    // Overflow: +1 per past-cap card shown, -1 per fused card (outputs count too).
    const delta = new Map<string, number>();
    const bump = (id: string, d: number) => delta.set(id, (delta.get(id) ?? 0) + d);
    for (const r of bulk.results) for (const c of r.cards) if (!c.isNew) bump(c.gemId, 1);
    for (const f of bulk.fusions) bump(f.output.gemId, 1);
    for (const f of bulk.fusions)
      for (const x of f.inputs) {
        const id =
          'pack' in x
            ? bulk.results[x.pack]!.cards[x.card]!.gemId
            : bulk.fusions[x.fusion]!.output.gemId;
        bump(id, -1);
      }
    for (const [id, d] of delta) {
      if (gem(id).family === null) continue;
      expect(after.collection[id]!.overflow - before.collection[id]!.overflow, id).toBe(d);
    }
  });

  it('chains: an output joins the next rarity and fuses again', () => {
    let chained: BulkOpen | null = null;
    for (let seed = 1; seed < 40 && !chained; seed++) {
      const store = makeStore((s) => {
        maxed(s);
        press(s);
        s.packQueue = Array.from({ length: 10 }, () => queuedPack('royal'));
      }, seed);
      const b = store.actions.openBulk(10);
      if (b.fusions.some((f) => f.chain >= 2)) chained = b;
    }
    expect(chained).not.toBeNull();
    const link = chained!.fusions.find((f) => f.chain >= 2)!;
    expect(link.inputs.some((x) => 'fusion' in x)).toBe(true);
    // Chain outputs fuse first.
    expect('fusion' in link.inputs[0]!).toBe(true);
  });

  it('never fuses cards that added a star or were new', () => {
    const store = makeStore((s) => {
      press(s);
      s.packQueue = Array.from({ length: 10 }, () => queuedPack('rough'));
    });
    const bulk = store.actions.openBulk(10);
    // A fresh collection: nothing reaches 5 stars past the cap in 10 Rough packs.
    expect(bulk.fusions).toEqual([]);
  });
});

describe('pastCapCards', () => {
  const card = (
    gemId: string,
    starsAfter: number,
    shards: number,
    isNew = false,
  ): RevealedCard => ({
    gemId,
    isNew,
    starsAfter,
    shards,
    dust: 0,
    forced: false,
  });
  const result = (cards: RevealedCard[], starsGained: number): OpenResult => ({
    tier: 'rough',
    seal: null,
    source: 'bought',
    cards,
    newGems: cards.filter((c) => c.isNew).length,
    starsGained,
    shards: 0,
    keysDropped: 0,
    setsCompleted: [],
  });
  const entry = (overflow: number) => ({
    stars: MAX_STARS,
    overflow,
    firstFound: T0,
    seen: true,
    radiant: false,
  });

  it('a card that reached 5 stars is not past the cap; later copies are', () => {
    const rs = [result([card('a', 5, 1), card('a', 5, 1), card('b', 3, 1)], 2)];
    expect(pastCapCards(rs, { a: entry(1), b: entry(0) })).toEqual([{ pack: 0, card: 1 }]);
  });

  it('a first card at 5 stars that added no star is past the cap', () => {
    const rs = [result([card('a', 5, 1), card('b', 3, 1)], 1)];
    expect(pastCapCards(rs, { a: entry(4), b: entry(0) })).toEqual([{ pack: 0, card: 0 }]);
  });

  it('resolves two first-at-cap cards in one pack by overflow', () => {
    // a was already capped (overflow 3 -> 4); b reached 5 here (overflow 0).
    const rs = [result([card('a', 5, 1), card('b', 5, 1)], 1)];
    expect(pastCapCards(rs, { a: entry(4), b: entry(0) })).toEqual([{ pack: 0, card: 0 }]);
  });

  it('skips cards that paid no Shards', () => {
    const rs = [result([card('a', 5, 0), card('a', 5, 0)], 0)];
    expect(pastCapCards(rs, { a: entry(2) })).toEqual([]);
  });
});
