import { describe, expect, it } from 'vitest';
import type { Content, GemDef, PackTier, Rarity } from '@facet/content';
import { MAX_STARS, RARITIES, SHATTER_SHARDS } from '@facet/content';
import {
  ActionError,
  ECONOMY,
  PACK_PRICE_GROWTH,
  PACK_SUPPLY,
  createFixtureContent,
  EVENT_NAMES,
  createGreedyPolicy,
  createInitialState,
  createStore,
  RELIC_EFFECTS,
  SET_EFFECTS,
  simulate,
} from './index';
import { computeMods } from './mods';
import {
  effectiveWeights,
  mineCostAt,
  packPrice,
  packPriceSteps,
  packSupply,
  prismsForScore,
} from './economy';
import { rollPack } from './packs';
import { createRng, seedState } from './rng';
import type { GameState, QueuedPack } from './types';
import { queuedPack } from './state';

const content = createFixtureContent();
const T0 = 1_700_000_000_000;

function makeStore(patch: (s: GameState) => void = () => {}, c: Content = content) {
  const s = createInitialState({ now: T0, seed: 1234 });
  patch(s);
  let now = T0;
  const store = createStore({ content: c, initial: s, now: () => now });
  return { store, advanceClock: (ms: number) => (now += ms) };
}

/** A lode that never breaks, so break payouts stay out of exact Dust checks (lodes: systems/lode.test.ts). */
const unbreakable = (s: GameState) => {
  s.run.lode.hp = s.run.lode.maxHp = 1e300;
};

const gemsOf = (pred: (g: GemDef) => boolean) => content.gems.filter(pred);
const own = (s: GameState, gems: readonly GemDef[], stars = 0) => {
  for (const g of gems)
    s.collection[g.id] = { stars, overflow: 0, firstFound: T0, seen: true, radiant: false };
};
const relic = (effect: string) => content.gems.find((g) => g.relicEffect === effect)!;
const rank = (r: Rarity) => RARITIES.indexOf(r);
const queue = (tier: PackTier, n: number): QueuedPack[] =>
  Array.from({ length: n }, () => queuedPack(tier));

const expectActionError = (fn: () => unknown, code: ActionError['code']) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ActionError);
    expect((e as ActionError).code).toBe(code);
    return;
  }
  throw new Error(`expected ActionError ${code}`);
};

describe('tick', () => {
  it('adds income * dt and advances run time', () => {
    const { store } = makeStore();
    store.actions.tick(10);
    const s = store.state.value;
    expect(s.currencies.dust).toBeCloseTo(10);
    expect(s.run.elapsedS).toBe(10);
    expect(s.stats.playTimeS).toBe(10);
  });

  it('ignores non-positive dt and emits hud.dust.tick', () => {
    const { store } = makeStore();
    const seen: number[] = [];
    store.events.on('hud.dust.tick', (p) => seen.push(p.dust));
    const before = store.state.value;
    store.actions.tick(0);
    store.actions.tick(-1);
    expect(store.state.value).toBe(before);
    store.actions.tick(1);
    expect(seen).toEqual([1]);
  });

  it('never mutates the previous state object', () => {
    const { store } = makeStore();
    const before = store.state.value;
    const json = JSON.stringify(before);
    store.actions.tick(5);
    store.actions.tap();
    expect(JSON.stringify(before)).toBe(json);
  });

  it('Overcharge (Volley) multiplies income while a Volley fires', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['rich-veins'] = 1;
      s.run.volley = { nextInS: 1, activeForS: 0, charges: 0 };
    });
    store.actions.tick(1);
    expect(store.state.value.run.volley.activeForS).toBe(5);
    expect(store.derived.incomePerSecond.value).toBeCloseTo(10);
    store.actions.tick(5);
    expect(store.state.value.run.volley.activeForS).toBe(0);
    expect(store.derived.incomePerSecond.value).toBeCloseTo(1);
  });

  it('Auto-Opener opens one queued pack per interval', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['auto-opener'] = 1;
      s.packQueue = [queuedPack('rough'), queuedPack('rough'), queuedPack('rough')];
    });
    store.actions.tick(9);
    expect(store.state.value.packQueue).toHaveLength(3);
    store.actions.tick(1);
    expect(store.state.value.packQueue).toHaveLength(2);
    store.actions.tick(20);
    expect(store.state.value.packQueue).toHaveLength(0);
  });
});

describe('income and mines', () => {
  it('scales with mines, upgrades, perks and collection', () => {
    const { store } = makeStore((s) => {
      s.run.mines = 2;
      s.run.upgrades['deeper-shafts'] = 2; // x(1 + 0.25 * 2), additive
      s.run.upgrades['second-mine'] = 1; // +1 mine
      s.prismPerks['prism-light'] = 1; // x1.5
      own(
        s,
        gemsOf((g) => g.id === 'ember-rare-1'),
        1,
      ); // +5% * 1.2, collection multiplier = (1 + bonus) ^ COLLECTION_POWER
    });
    expect(store.derived.incomePerSecond.value).toBeCloseTo(
      3 * 1.5 * 1.5 * 1.06 ** ECONOMY.collectionPower,
    );
  });

  it('buyMine spends Dust at a growing price', () => {
    const [c1, c2] = [mineCostAt(1), mineCostAt(2)];
    expect(c2).toBeGreaterThan(c1);
    const { store } = makeStore((s) => (s.currencies.dust = c1 + c2));
    store.actions.buyMine();
    expect(store.state.value.run.mines).toBe(2);
    expect(store.state.value.currencies.dust).toBeCloseTo(c2);
    store.actions.buyMine();
    expect(store.state.value.run.mines).toBe(3);
    expectActionError(() => store.actions.buyMine(), 'insufficient-funds');
  });
});

describe('tap', () => {
  it('gives base Dust, then Steady Hands seconds of income, x5 with Ember complete', () => {
    const { store } = makeStore();
    store.actions.tap();
    expect(store.state.value.currencies.dust).toBe(1);
    expect(store.state.value.stats.totalTaps).toBe(1);

    const b = makeStore((s) => {
      unbreakable(s);
      s.run.mines = 10;
      s.run.upgrades['steady-hands'] = 3;
    });
    const bIncome = b.store.derived.incomePerSecond.value;
    b.store.actions.tap();
    expect(b.store.state.value.currencies.dust).toBeCloseTo(3 * bIncome);

    const c = makeStore((s) => {
      unbreakable(s);
      s.run.mines = 10;
      own(
        s,
        gemsOf((g) => g.family === 'ember'),
      );
    });
    const income = c.store.derived.incomePerSecond.value;
    c.store.actions.tap();
    expect(c.store.state.value.currencies.dust).toBeCloseTo(Math.max(1, 0) * 5);
    expect(income).toBeGreaterThan(10);
  });

  it("Miner's Lantern makes a tap worth at least 1 s of income", () => {
    const { store } = makeStore((s) => {
      unbreakable(s);
      s.run.mines = 50;
      own(s, [relic(RELIC_EFFECTS.tapOneSecond)]);
    });
    const income = store.derived.incomePerSecond.value;
    store.actions.tap();
    expect(store.state.value.currencies.dust).toBeCloseTo(income);
  });
});

describe('buyPack', () => {
  it('queues packs and spends Dust', () => {
    // Rough 10 Dust, x PACK_PRICE_GROWTH.rough per pack bought this run.
    // The run starts with PACK_SUPPLY.start (3) packs in the supply; the next is one pack ahead of it.
    const g = PACK_PRICE_GROWTH.rough;
    const cost = 10 + Math.ceil(10 * g) + Math.ceil(10 * g ** 2);
    const { store } = makeStore((s) => (s.currencies.dust = cost + 6));
    const bought: number[] = [];
    store.events.on('pack.bought', (p) => bought.push(p.count));
    expect(store.derived.packPrice.value.rough).toBe(10);
    store.actions.buyPack('rough', 3);
    expect(store.state.value.packQueue).toEqual([
      queuedPack('rough'),
      queuedPack('rough'),
      queuedPack('rough'),
    ]);
    expect(store.state.value.currencies.dust).toBe(6);
    expect(store.derived.packPrice.value.rough).toBe(Math.ceil(10 * g ** (3 + packPriceSteps(1))));
    expect(bought).toEqual([3]);
    // The supply refills with run time: one refill later the next pack is no longer ahead.
    store.actions.tick(PACK_SUPPLY.refillS);
    expect(store.derived.packPrice.value.rough).toBe(Math.ceil(10 * g ** 3));
    expect(packSupply(store.state.value).ready).toBe(1);
  });

  it('rejects locked tiers, missing funds and bad counts without changing state', () => {
    const { store } = makeStore((s) => (s.currencies.dust = 5));
    const before = store.state.value;
    expectActionError(() => store.actions.buyPack('polished'), 'locked');
    expectActionError(() => store.actions.buyPack('rough'), 'insufficient-funds');
    expectActionError(() => store.actions.buyPack('rough', 0), 'invalid');
    expect(store.state.value).toBe(before);
  });

  it('applies Bulk Discount and the Umbra set to the price', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['bulk-discount'] = 2;
      own(
        s,
        gemsOf((g) => g.family === 'umbra'),
      );
    });
    expect(store.derived.packPrice.value.polished).toBe(Math.ceil(250 * 0.9 * 0.85));
    expect(store.derived.packPrice.value.relic).toBe(5);
  });

  it('Relic packs cost Keys', () => {
    const { store } = makeStore((s) => {
      s.run.unlockedTiers.push('relic');
      s.currencies.keys = 6;
    });
    store.actions.buyPack('relic');
    expect(store.state.value.currencies.keys).toBe(1);
  });

  it("Fool's Coin refunds some Dust packs, deterministically", () => {
    const run = (relicOwned: boolean) => {
      const { store } = makeStore((s) => {
        s.currencies.dust = 1e15;
        s.rng = seedState(3);
        if (relicOwned) own(s, [relic(RELIC_EFFECTS.freePack5)]);
      });
      const supply = { ...PACK_SUPPLY };
      PACK_SUPPLY.bank = PACK_SUPPLY.start = 100;
      try {
        store.actions.buyPack('rough', 60);
      } finally {
        Object.assign(PACK_SUPPLY, supply);
      }
      return store.state.value.currencies.dust;
    };
    const left = run(true);
    expect(left).toBe(run(true));
    expect(left).toBeGreaterThan(run(false));
  });
});

describe('openPack', () => {
  it('rolls gemsPerPack cards, applies them and emits pack.opened only (UI owns reveal events)', () => {
    const { store } = makeStore((s) => (s.packQueue = [queuedPack('rough')]));
    const names: string[] = [];
    for (const n of EVENT_NAMES) store.events.on(n, () => names.push(n));
    const r = store.actions.openPack();
    expect(r.tier).toBe('rough');
    expect(r.cards).toHaveLength(3);
    expect(store.state.value.packQueue).toEqual([]);
    expect(store.state.value.run.packsOpened.rough).toBe(1);
    expect(store.state.value.stats.totalPacksOpened).toBe(1);
    expect(names.filter((n) => n.startsWith('card.') || n.startsWith('pack.t'))).toEqual([]);
    expect(names[names.length - 1]).toBe('pack.opened');
    for (const card of r.cards) expect(store.state.value.collection[card.gemId]).toBeDefined();
    expect(Object.keys(store.state.value.collection)).toHaveLength(r.newGems);
  });

  it('throws empty-queue', () => {
    const { store } = makeStore();
    expectActionError(() => store.actions.openPack(), 'empty-queue');
  });

  it('is deterministic for the same saved RNG state', () => {
    const a = makeStore((s) => (s.packQueue = [queuedPack('royal'), queuedPack('royal')]));
    const b = makeStore((s) => (s.packQueue = [queuedPack('royal'), queuedPack('royal')]));
    expect(a.store.actions.openPacks(2)).toEqual(b.store.actions.openPacks(2));
    expect(a.store.state.value.rng).toEqual(b.store.state.value.rng);
  });

  it('nextPackTell predicts the best rarity of the real open', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = createInitialState({ now: T0, seed });
      s.packQueue = [queuedPack('brilliant')];
      const store = createStore({ content, initial: s, now: () => T0 });
      const tell = store.derived.nextPackTell.value;
      const r = store.actions.openPack();
      const best = r.cards
        .map((c) => content.gems.find((g) => g.id === c.gemId)!.rarity)
        .reduce((a, b) => (rank(b) > rank(a) ? b : a));
      expect(tell).toBe(best);
    }
  });

  it('guarantees the minimum rarity on every Polished pack', () => {
    const { store } = makeStore((s) => (s.packQueue = queue('polished', 200)));
    for (const r of store.actions.openPacks(200)) {
      const rarities = r.cards.map((c) => content.gems.find((g) => g.id === c.gemId)!.rarity);
      expect(rarities.some((x) => rank(x) >= rank('rare'))).toBe(true);
    }
  });

  it('Royal guarantees a Legendary with Rainbow', () => {
    const { store } = makeStore((s) => {
      own(
        s,
        gemsOf((g) => g.family !== null && g.rarity === 'mythic'),
      );
      s.packQueue = queue('royal', 100);
    });
    for (const r of store.actions.openPacks(100)) {
      const best = Math.max(
        ...r.cards.map((c) => rank(content.gems.find((g) => g.id === c.gemId)!.rarity)),
      );
      expect(best).toBeGreaterThanOrEqual(rank('legendary'));
    }
  });

  it('forces the pity rarity on the Nth dry pack and resets the counter', () => {
    const { store } = makeStore((s) => {
      s.pity.royal = 79;
      s.packQueue = [queuedPack('royal')];
    });
    const r = store.actions.openPack();
    expect(
      r.cards.some((c) => content.gems.find((g) => g.id === c.gemId)!.rarity === 'mythic'),
    ).toBe(true);
    expect(r.cards.some((c) => c.forced)).toBe(true);
    expect(store.state.value.pity.royal).toBe(0);
  });

  it('counts dry packs toward pity', () => {
    const { store } = makeStore((s) => (s.packQueue = queue('brilliant', 30)));
    let expected = 0;
    for (const r of store.actions.openPacks(30)) {
      const hit = r.cards.some((c) => {
        const g = content.gems.find((x) => x.id === c.gemId)!;
        return rank(g.rarity) >= rank('legendary');
      });
      expected = hit ? 0 : expected + 1;
    }
    expect(store.state.value.pity.brilliant).toBe(expected);
  });

  it('Museum drops Mythic pity to 40', () => {
    const { store } = makeStore((s) => {
      own(
        s,
        gemsOf((g) => g.family !== null),
      );
      s.pity.royal = 39;
      s.packQueue = [queuedPack('royal')];
    });
    const r = store.actions.openPack();
    expect(r.cards.some((c) => c.gemId.includes('mythic'))).toBe(true);
  });

  it('duplicates add a star and shatter into Shards; past the cap they overflow', () => {
    // craftGem applies a gem through the same path as a pack card.
    const gem = gemsOf((g) => g.family === 'tide' && g.rarity === 'rare')[0]!;
    const { store } = makeStore((s) => {
      own(s, [gem], MAX_STARS - 1);
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 1000;
    });
    const shatters: number[] = [];
    store.events.on('hud.shards.count', (p) => shatters.push(p.shards));
    store.actions.craftGem(gem.id);
    expect(store.state.value.collection[gem.id]).toMatchObject({ stars: MAX_STARS, overflow: 0 });
    expect(store.state.value.currencies.shards).toBe(1000 - 200 + SHATTER_SHARDS.rare);
    store.actions.craftGem(gem.id);
    expect(store.state.value.collection[gem.id]).toMatchObject({ stars: MAX_STARS, overflow: 1 });
    expect(shatters).toHaveLength(2);
  });

  it('OpenResult totals match its cards', () => {
    const { store } = makeStore((s) => (s.packQueue = queue('rough', 30)));
    for (const r of store.actions.openPacks(30)) {
      expect(r.shards).toBe(r.cards.reduce((a, c) => a + c.shards, 0));
      expect(r.newGems).toBe(r.cards.filter((c) => c.isNew).length);
    }
  });

  it('shatter yield: Fine Grinder, family Commons x2, Master Grinder, Echo Crystal', () => {
    const gem = gemsOf((g) => g.family === 'ember' && g.rarity === 'common')[0]!;
    const { store } = makeStore((s) => {
      own(
        s,
        gemsOf((g) => g.family === 'ember' && g.rarity === 'common'),
        MAX_STARS,
      );
      own(s, [relic(RELIC_EFFECTS.shatterX2)]);
      s.run.upgrades['fine-grinder'] = 5; // x2
      s.run.upgrades['star-polish'] = 1; // x3 past cap
    });
    const m = computeMods(store.state.value, content);
    expect(m.shardX2Families.has('ember')).toBe(true);
    expect(m.shardMult).toBeCloseTo(2 * 2);
    // 1 shard * 4 (grinder, echo) * 2 (family commons) * 3 (polish) = 24
    store.actions.debug.forceRarity('common');
    const s0 = store.state.value;
    store.actions.replaceState({
      ...s0,
      packQueue: queue('rough', 50),
    });
    const results = store.actions.openPacks(50);
    const card = results.flatMap((r) => r.cards).find((c) => c.gemId === gem.id && c.shards > 0);
    expect(card?.shards).toBe(24);
  });

  it("Philosopher's Stone turns Common duplicates into Dust", () => {
    const commons = gemsOf((g) => g.family !== null && g.rarity === 'common');
    const { store } = makeStore((s) => {
      own(s, commons);
      own(s, [relic(RELIC_EFFECTS.commonDupesToDust)]);
      s.packQueue = queue('rough', 10);
    });
    const cards = store.actions.openPacks(10).flatMap((r) => r.cards);
    const commonCards = cards.filter((c) => commons.some((g) => g.id === c.gemId));
    expect(commonCards.length).toBeGreaterThan(0);
    for (const c of commonCards) {
      expect(c.shards).toBe(0);
      expect(c.dust).toBeGreaterThan(0);
    }
  });

  it('Extra Slot adds a card to every pack', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['extra-slot'] = 2;
      s.packQueue = [queuedPack('rough')];
    });
    expect(store.actions.openPack().cards).toHaveLength(5);
  });

  it('Family Rares adds one next-tier card once per run per family', () => {
    const { store } = makeStore((s) => {
      own(
        s,
        gemsOf((g) => g.family === 'storm' && g.rarity === 'rare'),
      );
      s.packQueue = [queuedPack('rough'), queuedPack('rough')];
    });
    const [a, b] = store.actions.openPacks(2);
    expect(a!.cards).toHaveLength(4);
    expect(b!.cards).toHaveLength(3);
    expect(store.state.value.run.bonusSlotUsed.storm).toBe(true);
  });

  it('Relic packs always hold exactly one relic', () => {
    const { store } = makeStore((s) => (s.packQueue = queue('relic', 20)));
    for (const r of store.actions.openPacks(20)) {
      // A Twin Stone pulled earlier can double a later pack: 4 cards per copy, 1 relic each.
      const copies = r.cards.length / 4;
      expect([1, 2]).toContain(copies);
      expect(r.cards.filter((c) => c.gemId.startsWith('relic-'))).toHaveLength(copies);
    }
  });

  it('Twin Stone rolls every 10th pack twice', () => {
    const { store } = makeStore((s) => {
      own(s, [relic(RELIC_EFFECTS.twinPack)]);
      s.stats.totalPacksOpened = 9;
      s.packQueue = [queuedPack('rough'), queuedPack('rough')];
    });
    const [tenth, eleventh] = store.actions.openPacks(2);
    expect(tenth!.cards).toHaveLength(6);
    expect(eleventh!.cards).toHaveLength(3);
  });

  it('Royal packs drop Keys at about 10%, never cheaper tiers', () => {
    const { store } = makeStore((s) => (s.packQueue = queue('royal', 2000)));
    const keys = store.actions.openPacks(2000).reduce((a, r) => a + r.keysDropped, 0);
    expect(keys).toBeGreaterThan(140);
    expect(keys).toBeLessThan(260);
    const b = makeStore((s) => (s.packQueue = queue('brilliant', 500)));
    expect(b.store.actions.openPacks(500).reduce((a, r) => a + r.keysDropped, 0)).toBe(0);
  });

  it('unlocks the next tier after enough opens and emits tier.unlocked', () => {
    const { store } = makeStore((s) => {
      s.run.packsOpened.rough = 24;
      s.packQueue = [queuedPack('rough')];
    });
    const unlocked: string[] = [];
    store.events.on('tier.unlocked', (p) => unlocked.push(p.tier));
    store.actions.openPack();
    expect(unlocked).toEqual(['polished']);
    expect(store.state.value.run.unlockedTiers).toContain('polished');
  });

  it('completing a family emits set.complete and grants 1 Key', () => {
    const family = gemsOf((g) => g.family === 'lumen');
    const missing = family.find((g) => g.rarity === 'common')!;
    const { store } = makeStore((s) => {
      own(
        s,
        family.filter((g) => g.id !== missing.id),
      );
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 1000;
    });
    const sets: string[] = [];
    store.events.on('set.complete', (p) => sets.push(p.setId));
    store.actions.craftGem(missing.id);
    expect(sets.sort()).toEqual(['lumen-commons', 'lumen-complete']);
    expect(store.state.value.currencies.keys).toBe(1);
  });

  it('milestone Shards wait for a claim at every 10 unique gems', () => {
    const { store } = makeStore((s) => {
      own(s, gemsOf((g) => g.family === 'ember').slice(0, 9));
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 100;
    });
    const target = gemsOf((g) => g.family === 'tide' && g.rarity === 'common')[0]!;
    store.actions.craftGem(target.id);
    expect(store.state.value.currencies.shards).toBe(100 - 20);
    store.actions.claimMilestone(1);
    expect(store.state.value.currencies.shards).toBe(100 - 20 + 10);
  });

  it('debug.forceRarity forces the next pack once', () => {
    const { store } = makeStore((s) => (s.packQueue = [queuedPack('rough'), queuedPack('rough')]));
    store.actions.debug.forceRarity('mythic');
    expect(store.derived.nextPackTell.value).toBe('mythic');
    const r = store.actions.openPack();
    expect(r.cards[0]!.gemId).toContain('mythic');
    expect(r.cards[0]!.forced).toBe(true);
    expectActionError(() => store.actions.debug.forceRarity('nope' as Rarity), 'invalid');
  });
});

describe('luck', () => {
  const brilliant = content.packs.find((p) => p.id === 'brilliant')!;
  const royal = content.packs.find((p) => p.id === 'royal')!;

  it('moves points from Common/Uncommon into the top two rarities, capped at 30', () => {
    const s = createInitialState();
    s.run.upgrades['lucky-cut'] = 10; // 30 points
    s.prismPerks = {};
    const m = computeMods(s, content);
    expect(m.luckPoints).toBe(30);
    const w = effectiveWeights(brilliant, m);
    expect(w.common).toBeCloseTo(0);
    expect(w.epic).toBeCloseTo(0.09 + 0.15);
    expect(w.legendary).toBeCloseTo(0.02 + 0.15);
    expect(Object.values(w).reduce((a, b) => a + b)).toBeCloseTo(1);

    own(
      s,
      gemsOf((g) => g.family === 'storm'),
    );
    expect(computeMods(s, content).luckPoints).toBe(30);
    own(s, [relic(RELIC_EFFECTS.luckCapPlus10)]);
    expect(computeMods(s, content).luckPoints).toBe(35);
  });

  it('Clear Cut adds Mythic points to Royal only', () => {
    const s = createInitialState();
    s.prismPerks['clear-cut'] = 4;
    const m = computeMods(s, content);
    expect(effectiveWeights(royal, m).mythic).toBeCloseTo(0.04);
    expect(effectiveWeights(brilliant, m).mythic).toBe(0);
  });

  it('luck derived signal is the fraction of the 30-point cap', () => {
    const { store } = makeStore((s) => (s.run.upgrades['lucky-cut'] = 5));
    expect(store.derived.luckPoints.value).toBeCloseTo(0.5);
  });

  it('shifts the rolled distribution', () => {
    const count = (luck: number) => {
      const s = createInitialState({ seed: 5 });
      s.run.upgrades['lucky-cut'] = luck;
      const m = computeMods(s, content);
      const rng = createRng(seedState(5));
      let top = 0;
      for (let i = 0; i < 2000; i++)
        for (const slot of rollPack(s, content, m, brilliant, rng).slots)
          if (rank(slot.gem.rarity) >= rank('epic')) top++;
      return top;
    };
    expect(count(10)).toBeGreaterThan(count(0) * 2);
  });
});

describe('rerollCard', () => {
  it('spends a Key and replaces the card, undoing the old one', () => {
    const { store } = makeStore((s) => {
      s.packQueue = [queuedPack('rough')];
      s.currencies.keys = 1;
    });
    const r = store.actions.openPack();
    const old = r.cards[0]!;
    const next = store.actions.rerollCard(0);
    expect(store.state.value.currencies.keys).toBe(0);
    expect(next.cards).toHaveLength(r.cards.length);
    expect(next.cards.slice(1)).toEqual(r.cards.slice(1));
    const newCard = next.cards[0]!;
    expect(store.state.value.collection[newCard.gemId]).toBeDefined();
    if (old.gemId !== newCard.gemId && !r.cards.slice(1).some((c) => c.gemId === old.gemId))
      expect(store.state.value.collection[old.gemId]).toBeUndefined();
  });

  it('needs a Key and a prior open', () => {
    const { store } = makeStore((s) => (s.packQueue = [queuedPack('rough')]));
    expectActionError(() => store.actions.rerollCard(0), 'not-available');
    store.actions.openPack();
    expectActionError(() => store.actions.rerollCard(0), 'insufficient-funds');
    expectActionError(() => store.actions.rerollCard(9), 'invalid');
  });
});

describe('buyUpgrade', () => {
  it('charges base * growth^level Shards and emits upgrade.buy', () => {
    const { store } = makeStore((s) => (s.currencies.shards = 5 + 8));
    const got: number[] = [];
    store.events.on('upgrade.buy', (p) => got.push(p.level));
    store.actions.buyUpgrade('deeper-shafts');
    store.actions.buyUpgrade('deeper-shafts');
    expect(store.state.value.run.upgrades['deeper-shafts']).toBe(2);
    expect(store.state.value.currencies.shards).toBe(0);
    expect(got).toEqual([1, 2]);
  });

  it('enforces max level, requires and funds', () => {
    const { store } = makeStore((s) => {
      s.currencies.shards = 1e9;
      s.run.upgrades['rich-veins'] = 1;
    });
    expectActionError(() => store.actions.buyUpgrade('rich-veins'), 'max-level');
    expectActionError(() => store.actions.buyUpgrade('cheaper-craft'), 'locked');
    expectActionError(() => store.actions.buyUpgrade('nope'), 'invalid');
    const b = makeStore();
    expectActionError(() => b.store.actions.buyUpgrade('deeper-shafts'), 'insufficient-funds');
  });
});

describe('buyPrismPerk', () => {
  it('spends Prisms, persists and caps', () => {
    const { store } = makeStore((s) => (s.currencies.prisms = 30));
    store.actions.buyPrismPerk('auto-opener-mk2');
    expect(store.state.value.prismPerks['auto-opener-mk2']).toBe(1);
    expect(store.state.value.currencies.prisms).toBe(15);
    expectActionError(() => store.actions.buyPrismPerk('auto-opener-mk2'), 'max-level');
    expectActionError(() => store.actions.buyPrismPerk('nope'), 'invalid');
    const b = makeStore();
    expectActionError(() => b.store.actions.buyPrismPerk('prism-light'), 'insufficient-funds');
  });
});

describe('craftGem', () => {
  const gem = content.gems.find((g) => g.id === 'verdant-epic-1')!;

  it('needs the Crafting Bench', () => {
    const { store } = makeStore((s) => (s.currencies.shards = 1e6));
    expectActionError(() => store.actions.craftGem(gem.id), 'locked');
  });

  it('costs 20x shatter value, less with Cheaper Craft and Mirror Facet', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['crafting-bench'] = 1;
      s.run.upgrades['cheaper-craft'] = 2;
      own(s, [relic(RELIC_EFFECTS.craftHalf)]);
      s.currencies.shards = 1000;
    });
    store.actions.craftGem(gem.id);
    expect(store.state.value.collection[gem.id]).toBeDefined();
    expect(store.state.value.currencies.shards).toBe(1000 - Math.ceil(40 * 20 * 0.8 * 0.5));
  });

  it('rejects relics and unknown ids', () => {
    const { store } = makeStore((s) => {
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 1e9;
    });
    expectActionError(() => store.actions.craftGem(relic(RELIC_EFFECTS.twinPack).id), 'invalid');
    expectActionError(() => store.actions.craftGem('nope'), 'invalid');
  });
});

describe('refine', () => {
  const ownScore = (s: GameState) =>
    own(
      s,
      gemsOf((g) => ['ember', 'tide', 'verdant', 'storm'].includes(g.family ?? '')),
      5,
    );

  it('is unavailable below 300 score', () => {
    const { store } = makeStore();
    expect(store.derived.canRefine.value).toBe(false);
    expectActionError(() => store.actions.refine(), 'not-available');
  });

  it('grants prismsForScore minus already earned, plus 1 Key, and resets the run', () => {
    const { store } = makeStore((s) => {
      ownScore(s); // 4 * 177 * 2 = 1416 score
      s.currencies.dust = 1e6;
      s.currencies.shards = 500;
      s.currencies.keys = 2;
      s.run.mines = 9;
      s.run.upgrades['deeper-shafts'] = 4;
      s.packQueue = [queuedPack('royal'), queuedPack('relic')];
      s.pity.royal = 12;
    });
    expect(store.derived.collectionScore.value).toBeCloseTo(1416);
    const prisms = prismsForScore(1416);
    expect(prisms).toBe(3);
    expect(store.derived.refinePreview.value).toBe(prisms);
    const events: string[] = [];
    store.events.on('refine.start', () => events.push('start'));
    store.events.on('refine.done', () => events.push('done'));
    const r = store.actions.refine();
    expect(r).toEqual({ prisms, keys: 1, scoreBefore: expect.closeTo(1416, 5) as number });
    expect(events).toEqual(['start', 'done']);
    const s = store.state.value;
    expect(s.currencies).toEqual({ dust: 0, shards: 0, prisms, keys: 3 });
    expect(s.run.mines).toBe(1);
    expect(s.run.upgrades).toEqual({});
    expect(s.run.unlockedTiers.sort()).toEqual(['polished', 'relic', 'rough']);
    expect(s.packQueue).toEqual([queuedPack('relic')]);
    expect(s.pity.royal).toBe(12);
    expect(Object.keys(s.collection)).toHaveLength(80);
    expect(s.refines).toBe(1);
    // Same score again: nothing.
    expect(store.actions.refine().prisms).toBe(0);
  });

  it('applies Head Start, Skip the Rough, Lumen and Tithe Key', () => {
    const { store } = makeStore((s) => {
      ownScore(s);
      own(
        s,
        gemsOf((g) => g.family === 'lumen'),
        5,
      );
      own(s, [relic(RELIC_EFFECTS.refineExtraKey)]);
      s.prismPerks['head-start'] = 2;
      s.prismPerks['skip-the-rough'] = 2;
    });
    const score = store.derived.collectionScore.value;
    const r = store.actions.refine();
    expect(r.prisms).toBe(prismsForScore(score, 1.2));
    expect(r.keys).toBe(2);
    const s = store.state.value;
    expect(s.currencies.dust).toBe(200);
    expect(s.packQueue).toEqual([
      queuedPack('rough', { source: 'headStart' }),
      queuedPack('rough', { source: 'headStart' }),
    ]);
    expect(s.run.unlockedTiers).toEqual(expect.arrayContaining(['polished', 'brilliant']));
  });
});

describe('collectOffline', () => {
  it('credits elapsed * incomeAtSave * 50%, capped at 8 h', () => {
    const { store } = makeStore((s) => {
      unbreakable(s);
      s.incomeAtSave = 10;
    });
    const r = store.actions.collectOffline(T0 + 3600_000);
    expect(r).toEqual({
      elapsedS: 3600,
      awayS: 3600,
      dust: 18_000,
      opened: [],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });
    expect(store.state.value.lastSeen).toBe(T0 + 3600_000);
    const b = makeStore((s) => (s.incomeAtSave = 1));
    const capped = b.store.actions.collectOffline(T0 + 24 * 3600_000);
    expect(capped.elapsedS).toBe(8 * 3600);
    expect(capped.awayS).toBe(24 * 3600);
  });

  it('matches the persistence maths: Long Shift, Night Crew, Tide, Hourglass', () => {
    const { store } = makeStore((s) => {
      s.incomeAtSave = 1;
      s.prismPerks['long-shift'] = 2;
      s.prismPerks['night-crew'] = 3;
      own(
        s,
        gemsOf((g) => g.family === 'tide'),
      );
    });
    const r = store.actions.collectOffline(T0 + 100 * 3600_000);
    expect(r.elapsedS).toBe((8 + 8 + 4) * 3600);
    expect(r.dust).toBeCloseTo(r.elapsedS * 0.8);
    const b = makeStore((s) => {
      s.incomeAtSave = 2;
      s.prismPerks['night-crew'] = 5;
      own(s, [relic(RELIC_EFFECTS.offlineFullRate)]);
    });
    expect(b.store.actions.collectOffline(T0 + 1000_000).dust).toBeCloseTo(2000);
  });

  it('opens queued packs with Auto-Opener Mk II', () => {
    const { store } = makeStore((s) => {
      s.prismPerks['auto-opener-mk2'] = 1;
      s.packQueue = queue('rough', 10);
    });
    const r = store.actions.collectOffline(T0 + 35_000);
    expect(r.opened).toHaveLength(3);
    expect(store.state.value.packQueue).toHaveLength(7);
    const all = makeStore((s) => {
      s.prismPerks['auto-opener-mk2'] = 1;
      own(s, [relic(RELIC_EFFECTS.autoOpenerHalf)]);
      s.packQueue = queue('rough', 10);
    });
    expect(all.store.actions.collectOffline(T0 + 3600_000).opened).toHaveLength(10);
  });

  it('never credits a negative gap', () => {
    const { store } = makeStore((s) => (s.incomeAtSave = 5));
    expect(store.actions.collectOffline(T0 - 1000).dust).toBe(0);
  });
});

describe('misc actions', () => {
  it('markSeen clears the NEW badge', () => {
    const g = content.gems[0]!;
    const { store } = makeStore((s) => {
      s.collection[g.id] = { stars: 0, overflow: 0, firstFound: T0, seen: false, radiant: false };
    });
    store.actions.markSeen(g.id);
    expect(store.state.value.collection[g.id]!.seen).toBe(true);
    const before = store.state.value;
    store.actions.markSeen(g.id);
    store.actions.markSeen('nope');
    expect(store.state.value).toBe(before);
  });

  it('updateSettings and replaceState', () => {
    const { store } = makeStore();
    store.actions.updateSettings({ haptics: false });
    expect(store.state.value.settings.haptics).toBe(false);
    const fresh = createInitialState({ now: 1 });
    store.actions.replaceState(fresh);
    expect(store.state.value).toBe(fresh);
  });

  it('debug.grant and debug.warp', () => {
    const { store } = makeStore(unbreakable);
    store.actions.debug.grant('keys', 3);
    expect(store.state.value.currencies.keys).toBe(3);
    store.actions.debug.warp(60);
    expect(store.state.value.currencies.dust).toBeCloseTo(60);
    expect(store.state.value.run.elapsedS).toBeCloseTo(60);
  });

  it('every effect id the engine knows is used by the fixture catalog', () => {
    const setEffects = new Set(content.sets.map((s) => s.effect));
    for (const id of Object.values(SET_EFFECTS)) expect(setEffects.has(id)).toBe(true);
    const relicEffects = new Set(content.gems.map((g) => g.relicEffect).filter(Boolean));
    for (const id of Object.values(RELIC_EFFECTS)) expect(relicEffects.has(id)).toBe(true);
  });

  it('pack price helper rounds up', () => {
    const m = computeMods(createInitialState(), content);
    expect(packPrice(content.packs[0]!, { ...m, priceMult: 0.33 })).toBe(4);
  });
});

describe('simulator', () => {
  const run = (seed: number) =>
    simulate({
      content,
      seed,
      durationS: 1800,
      sampleEveryS: 300,
      policy: createGreedyPolicy(),
    });

  it('reproduces a seeded run exactly', () => {
    const a = run(42);
    const b = run(42);
    expect(b).toEqual(a);
    expect(JSON.stringify(b.finalState)).toBe(JSON.stringify(a.finalState));
  });

  it('different seeds diverge', () => {
    expect(run(1).finalState.rng).not.toEqual(run(2).finalState.rng);
  });

  it('samples on schedule and makes progress', () => {
    const r = run(7);
    expect(r.samples.map((s) => s.elapsedS)).toEqual([0, 300, 600, 900, 1200, 1500, 1800]);
    expect(r.samples.at(-1)!.uniqueGems).toBeGreaterThan(20);
    expect(r.samples.at(-1)!.incomePerSecond).toBeGreaterThan(1);
    expect(r.refineTimesS.length).toBe(r.finalState.refines);
  });

  it('final state is JSON-safe', () => {
    const r = run(3);
    expect(JSON.parse(JSON.stringify(r.finalState))).toEqual(r.finalState);
  });
});
