import { describe, expect, it } from 'vitest';
import type { GemDef, Rarity, SealId } from '@facet/content';
import { CONTENT, SURFACE_FAMILIES, SEAL_TUNING, SHATTER_SHARDS } from '@facet/content';
import { ActionError } from './errors';
import { computeMods } from './mods';
import { rollPack } from './packs';
import { createRng, seedState } from './rng';
import { createInitialState, queuedPack } from './state';
import { createStore } from './store';
import { chooseGem, offerChoice, passedShards, rollChoiceGems } from './systems/choice';
import { maybeSeal } from './systems/seals';
import type { SystemContext } from './systems';
import { PACK_SUPPLY, RARITY_RANK } from './tuning';
import type { GameState, QueuedPack } from './types';
import { createEmitter } from './events';

// These tests buy packs in bulk: open the pack supply so the price stays at base.
PACK_SUPPLY.bank = PACK_SUPPLY.start = 1e9;

const T0 = 1_765_000_000_000;
const gemById = new Map(CONTENT.gems.map((g) => [g.id, g]));
const rank = (id: string) => RARITY_RANK[gemById.get(id)!.rarity];

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 11 });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

/** Minimal context for calling system functions directly. */
function ctxFor(s: GameState): SystemContext & { emitted: string[] } {
  const events = createEmitter();
  const emitted: string[] = [];
  events.on('choice.offered', () => emitted.push('choice.offered'));
  events.on('choice.picked', () => emitted.push('choice.picked'));
  return {
    emitted,
    content: CONTENT,
    events,
    now: () => T0,
    mods: computeMods(s, CONTENT),
    addDust: (st, n) => void (st.currencies.dust += n),
    addShards: (st, n) => void (st.currencies.shards += n),
    grantPacks: (st, packs) => void st.packQueue.push(...packs),
    withRng: (st, fn) => {
      const rng = createRng(st.rng);
      const out = fn(rng);
      st.rng = rng.state();
      return out;
    },
    income: () => 0,
    buyMine: () => false,
    buyPacks: () => false,
    applyGem: () => {
      throw new Error('applyGem not used in this test');
    },
  };
}

describe('seal rolls', () => {
  it('100,000 bought packs: 12% sealed, mix matches the content weights', () => {
    const rng = createRng(seedState(1));
    const N = 100_000;
    const counts: Record<string, number> = {};
    let sealed = 0;
    const famCounts: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const p: QueuedPack = queuedPack('rough');
      maybeSeal(p, SEAL_TUNING.baseChance, CONTENT, rng);
      if (p.seal) {
        sealed++;
        counts[p.seal] = (counts[p.seal] ?? 0) + 1;
        if (p.seal === 'family') {
          expect(p.family).not.toBeNull();
          famCounts[p.family!] = (famCounts[p.family!] ?? 0) + 1;
        } else expect(p.family).toBeNull();
      }
    }
    expect(sealed / N).toBeCloseTo(SEAL_TUNING.baseChance, 2);
    for (const def of CONTENT.seals)
      expect(Math.abs((counts[def.id] ?? 0) / sealed - def.weight)).toBeLessThan(0.012);
    for (const f of SURFACE_FAMILIES) expect(famCounts[f]).toBeGreaterThan(0);
  });

  it('never seals an already sealed pack and draws nothing at chance 0', () => {
    const st = seedState(2);
    const rng = createRng(st);
    const p = queuedPack('rough', { seal: 'heavy' });
    maybeSeal(p, 1, CONTENT, rng);
    expect(p.seal).toBe('heavy');
    maybeSeal(queuedPack('rough'), 0, CONTENT, rng);
    expect(rng.state().counter).toBe(st.counter);
  });

  it('bought packs get sealed at the base rate; Sealwright raises it', () => {
    const rate = (lvl: number) => {
      const store = makeStore((s) => {
        s.currencies.dust = 1e300;
        s.run.upgrades['sealwright'] = lvl;
      });
      expect(computeMods(store.state.value, CONTENT).sealChance).toBeCloseTo(0.12 + 0.02 * lvl);
      let sealed = 0;
      for (let i = 0; i < 40; i++) {
        store.actions.buyPack('rough', 100);
        const st = store.state.value;
        sealed += st.packQueue.filter((p) => p.seal !== null).length;
        // Clear the queue so prices do not run away.
        store.actions.replaceState({ ...st, packQueue: [] });
      }
      return sealed / 4000;
    };
    expect(rate(0)).toBeGreaterThan(0.1);
    expect(rate(0)).toBeLessThan(0.14);
    expect(rate(5)).toBeGreaterThan(0.19);
    expect(rate(5)).toBeLessThan(0.25);
  });
});

describe('seal effects (rollPack)', () => {
  const s = createInitialState({ now: T0, seed: 3 });
  const m = computeMods(s, CONTENT);
  const pack = (id: string) => CONTENT.packs.find((p) => p.id === id)!;
  const roll = (tier: string, seal: SealId | null, n: number, extra: Partial<QueuedPack> = {}) => {
    const rng = createRng(seedState(42));
    const out = [];
    for (let i = 0; i < n; i++)
      out.push(
        rollPack(s, CONTENT, m, pack(tier), rng, {
          queued: queuedPack(tier as QueuedPack['tier'], { seal, ...extra }),
        }),
      );
    return out;
  };
  const meanBest = (rolls: ReturnType<typeof roll>) =>
    rolls.reduce((t, r) => t + Math.max(...r.slots.map((x) => RARITY_RANK[x.gem.rarity])), 0) /
    rolls.length;
  const meanRank = (rolls: ReturnType<typeof roll>) => {
    const all = rolls.flatMap((r) => r.slots.map((x) => RARITY_RANK[x.gem.rarity]));
    return all.reduce((a, b) => a + b, 0) / all.length;
  };

  it('Heavy adds two gems', () => {
    const plain = roll('polished', null, 1)[0]!;
    const heavy = roll('polished', 'heavy', 1)[0]!;
    expect(heavy.slots.length).toBe(plain.slots.length + 2);
  });

  it('Family fills every family slot from one family', () => {
    for (const f of SURFACE_FAMILIES)
      for (const r of roll('brilliant', 'family', 50, { family: f }))
        for (const slot of r.slots) if (slot.gem.family !== null) expect(slot.gem.family).toBe(f);
  });

  it('Gilded lifts the average rarity; Pristine sets the best slot floor', () => {
    expect(meanRank(roll('rough', 'gilded', 3000))).toBeGreaterThan(
      meanRank(roll('rough', null, 3000)),
    );
    const floor = (tier: string, r: Rarity) => {
      for (const x of roll(tier, 'prismatic', 500))
        expect(Math.max(...x.slots.map((sl) => RARITY_RANK[sl.gem.rarity]))).toBeGreaterThanOrEqual(
          RARITY_RANK[r],
        );
    };
    floor('rough', 'epic');
    floor('polished', 'epic');
    floor('brilliant', 'legendary');
    floor('royal', 'legendary');
    expect(meanBest(roll('rough', 'prismatic', 500))).toBeGreaterThan(
      meanBest(roll('rough', null, 500)),
    );
  });

  it('the head preview matches the real open for sealed packs', () => {
    const store = makeStore((st) => {
      st.packQueue = [queuedPack('brilliant', { seal: 'prismatic' })];
    });
    const tell = store.derived.nextPackTell.value;
    const r = store.actions.openPack();
    const best = r.cards.reduce((a, c) => Math.max(a, rank(c.gemId)), 0);
    expect(RARITY_RANK[tell!]).toBe(best);
    expect(best).toBeGreaterThanOrEqual(RARITY_RANK.legendary);
  });
});

describe('open order and Twin', () => {
  it('opens any queued pack by index', () => {
    const store = makeStore((st) => {
      st.packQueue = [queuedPack('rough'), queuedPack('polished', { seal: 'heavy' })];
    });
    const r = store.actions.openPack(1);
    expect(r.tier).toBe('polished');
    expect(r.seal).toBe('heavy');
    expect(store.state.value.packQueue.map((q) => q.tier)).toEqual(['rough']);
  });

  it('Twin queues an unsealed copy at the head', () => {
    const store = makeStore((st) => {
      st.packQueue = [
        queuedPack('rough'),
        queuedPack('brilliant', { seal: 'twin', source: 'glint' }),
      ];
    });
    store.actions.openPack(1);
    const q = store.state.value.packQueue;
    expect(q[0]).toEqual({ tier: 'brilliant', seal: null, family: null, source: 'glint' });
    expect(q).toHaveLength(2);
    const second = store.actions.openPack(0);
    expect(second.tier).toBe('brilliant');
    expect(store.state.value.packQueue).toHaveLength(1);
    expect(store.state.value.stats.sealedPacksOpened).toBe(1);
  });
});

describe("Jeweler's Choice", () => {
  it('offers three distinct family gems with one unowned', () => {
    const s = createInitialState({ now: T0, seed: 5 });
    // Own every Rare and Epic: the guarantee must still find an unowned gem when one exists.
    for (const g of CONTENT.gems)
      if (g.family !== null && (g.rarity === 'rare' || g.rarity === 'epic'))
        s.collection[g.id] = { stars: 1, overflow: 0, firstFound: T0, seen: true, radiant: false };
    const ctx = ctxFor(s);
    for (let i = 0; i < 200; i++) offerChoice(s, 'boss', ctx);
    expect(s.choices).toHaveLength(200);
    expect(ctx.emitted.filter((e) => e === 'choice.offered')).toHaveLength(200);
    for (const o of s.choices) {
      expect(new Set(o.gems).size).toBe(3);
      for (const id of o.gems) expect(gemById.get(id)!.family).not.toBeNull();
    }
    const withUnownedRarity = s.choices.filter((o) =>
      o.gems.some((id) => ['legendary', 'mythic'].includes(gemById.get(id)!.rarity)),
    );
    for (const o of withUnownedRarity)
      expect(o.gems.some((id) => s.collection[id] === undefined)).toBe(true);
  });

  // 30,000 cards keep every tolerance above 5 sd; 100,000 over the 853-gem catalog
  // ran past the 5 s test timeout on CI runners.
  it('30,000 offered gems roll Rare 60 / Epic 30 / Legendary 9 / Mythic 1', () => {
    const rng = createRng(seedState(9));
    const counts: Record<string, number> = {};
    const N = 30_000 / 3;
    for (let i = 0; i < N; i++)
      for (const id of rollChoiceGems(CONTENT.gems, () => true, rng)) {
        const r = gemById.get(id)!.rarity;
        counts[r] = (counts[r] ?? 0) + 1;
      }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(counts.rare! / total).toBeCloseTo(0.6, 1);
    expect(counts.epic! / total).toBeCloseTo(0.3, 1);
    expect(Math.abs(counts.legendary! / total - 0.09)).toBeLessThan(0.01);
    expect(Math.abs(counts.mythic! / total - 0.01)).toBeLessThan(0.004);
    expect(counts.common ?? 0).toBe(0);
  });

  it('leaves out gems at the star cap while any offer-rarity gem is below it', () => {
    const rng = createRng(seedState(4));
    const offerable = CONTENT.gems.filter(
      (g) => g.family !== null && ['rare', 'epic', 'legendary', 'mythic'].includes(g.rarity),
    );
    const below = new Set(offerable.slice(0, 5).map((g) => g.id));
    for (let i = 0; i < 300; i++) {
      const offer = rollChoiceGems(
        CONTENT.gems,
        () => true,
        rng,
        (id) => !below.has(id),
      );
      expect(offer).toHaveLength(3);
      for (const id of offer) expect(below.has(id)).toBe(true);
    }
    // One gem below the cap: it is offered, and capped gems fill the other two slots.
    const one = offerable[0]!.id;
    const offer = rollChoiceGems(
      CONTENT.gems,
      () => true,
      rng,
      (id) => id !== one,
    );
    expect(offer).toHaveLength(3);
    expect(offer).toContain(one);
    // Everything capped: offers still roll.
    expect(
      rollChoiceGems(
        CONTENT.gems,
        () => true,
        rng,
        () => true,
      ),
    ).toHaveLength(3);
  });

  it('chooseGem keeps the pick, pays 10% for the passed two and removes the offer', () => {
    const [a, b, c] = CONTENT.gems.filter((g) => g.family !== null && g.rarity === 'epic') as [
      GemDef,
      GemDef,
      GemDef,
    ];
    const store = makeStore((s) => {
      s.choices = [
        { gems: [a.id, b.id, c.id], source: 'boss' },
        { gems: [a.id, b.id, c.id], source: 'milestone' },
      ];
    });
    store.actions.tick(0.001); // settle start-up achievements before measuring Shards
    const base = store.state.value.currencies.shards;
    const picked: string[] = [];
    store.events.on('choice.picked', (p) => picked.push(p.gemId));
    store.actions.chooseGem(0, 1);
    const st = store.state.value;
    expect(st.collection[b.id]?.stars).toBe(0);
    expect(st.currencies.shards - base).toBe(passedShards([a, c]));
    expect(passedShards([a, c])).toBe(2 * Math.round(SHATTER_SHARDS.epic * 0.1));
    expect(st.choices).toHaveLength(1);
    expect(st.choices[0]!.source).toBe('milestone');
    expect(picked).toEqual([b.id]);
    // A duplicate pick stars the gem and pays its shatter value too.
    store.actions.chooseGem(0, 1);
    expect(store.state.value.collection[b.id]?.stars).toBe(1);
    expect(store.state.value.currencies.shards - base).toBeGreaterThan(2 * passedShards([a, c]));
  });

  it('rejects bad offers and picks without touching state', () => {
    const store = makeStore();
    const before = store.state.value;
    expect(() => store.actions.chooseGem(0, 0)).toThrow(ActionError);
    expect(store.state.value).toBe(before);
    const s = createInitialState({ now: T0, seed: 1 });
    s.choices = [{ gems: ['x', 'y', 'z'], source: 'debug' }];
    expect(() => chooseGem(s, 0, 3, ctxFor(s))).toThrow(ActionError);
  });
});
