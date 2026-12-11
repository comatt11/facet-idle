/**
 * Phase 2 contract (Y0): damage mods applied by the lode system, the new
 * context helpers, the bulkOpened hook, ring and Colossus views, stubs and
 * fixtures. Each Phase 2 package adds its own tests next to its system.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { LodeTraitId } from '@facet/content';
import { CONTENT, LODE_TUNING } from '@facet/content';
import type { DamageMods } from './economy';
import { computeBaseMods } from './economy';
import {
  colossusCrackStage,
  createInitialState,
  createStore,
  EVENT_NAMES,
  fixtureBulkWithFusion,
  fixtureLode,
  FIXTURE_LOADOUTS,
  depthForOpenHardpoints,
  phase2FixtureState,
  queuedPack,
} from './index';
import type { ActionEvent, EngineSystem, SystemContext } from './systems';
import { SYSTEMS } from './systems';
import { emplacementsSystem, hardpointStrengths } from './systems/emplacements';
import { fusionSystem } from './systems/fusion';
import { bossHp, lodeBaseHp, pickTrait } from './systems/lode';
import { automationSystem } from './systems/automation';
import type { BulkOpen, GameState } from './types';

const T0 = 1_700_000_000_000;

const REAL: Partial<EngineSystem>[] = SYSTEMS.map((sys) => ({ ...sys }));
afterEach(() => {
  SYSTEMS.forEach((sys, i) => {
    for (const k of ['mods', 'tick', 'packOpened', 'refine', 'action', 'bulkOpened'] as const)
      delete (sys as Partial<EngineSystem>)[k];
    Object.assign(sys, REAL[i]);
  });
});

/** Stand-in for Y1's mods hook. */
const withDamage = (d: Partial<DamageMods>) =>
  Object.assign(emplacementsSystem, {
    mods: (_s: Readonly<GameState>, _c: unknown, m: { damage: DamageMods }) => {
      Object.assign(m.damage, d);
    },
  });

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 5 });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const plainLode = (s: GameState, depth: number, hpFraction = 1) => {
  s.run.lode = fixtureLode({ depth, trait: 'plain', upcoming: ['plain', 'plain', 'plain'] });
  s.run.lode.maxHp = lodeBaseHp(depth);
  s.run.lode.hp = s.run.lode.maxHp * hpFraction;
};

describe('Mods.damage (applied by the lode system)', () => {
  it('is neutral by default', () => {
    const m = computeBaseMods(createInitialState(), CONTENT);
    expect(m.damage).toEqual({
      mult: 1,
      bossMult: 1,
      lowHpMult: 1,
      lowHpBelow: 0,
      overkillCarry: false,
      shardMult: 1,
      coreDustMult: 1,
      traitWeightBonus: {},
      // Turret expansion (schema 4) fields, neutral.
      tapMult: 1,
      offlineMult: 1,
      critBonus: 0,
      bossTimeS: 0,
      volleyMult: 1,
      armorPierce: 0,
      nextLodeChip: 0,
      geodeBestTier: false,
      geodeSealed: false,
      colossusBossMult: false,
      mastery: {
        ember: 0,
        tide: 0,
        verdant: 0,
        storm: 0,
        umbra: 0,
        lumen: 0,
        blaze: 0,
        torrent: 0,
        rime: 0,
        bloom: 0,
        mirage: 0,
        alloy: 0,
      },
      // Elemental Realms (schema 5) fields, neutral.
      bossHpMult: 1,
      weakTapPauseS: 0,
      armorShedS: 0,
      erosionPerS: 0,
      chevronRateMult: 1,
      chevronDamageMult: 1,
    });
    expect(m.fusion).toBeNull();
  });

  it('mult scales lode damage, not Dust income', () => {
    const base = makeStore((s) => plainLode(s, 5));
    const dps = base.derived.lode.value.damagePerSecond;
    const income = base.derived.incomePerSecond.value;
    withDamage({ mult: 1.5 });
    const boosted = makeStore((s) => plainLode(s, 5));
    expect(boosted.derived.lode.value.damagePerSecond).toBeCloseTo(dps * 1.5, 9);
    expect(boosted.derived.incomePerSecond.value).toBe(income);
  });

  it('bossMult applies only during a fight and speeds the boss estimate', () => {
    const fight = (s: GameState) => {
      s.run.mines = 40;
      s.run.lode = fixtureLode({ depth: 10, boss: 'fighting', bossTimeLeftS: 30 });
    };
    const plain = makeStore(fight).derived.lode.value;
    withDamage({ bossMult: 3 });
    const lancer = makeStore(fight).derived.lode.value;
    expect(lancer.damagePerSecond).toBeCloseTo(plain.damagePerSecond * 3, 9);
    const away = makeStore((s) => plainLode(s, 5)).derived.lode.value;
    withDamage({ bossMult: 1 });
    expect(makeStore((s) => plainLode(s, 5)).derived.lode.value.damagePerSecond).toBe(
      away.damagePerSecond,
    );
    // A boss at depth 10 with 1 turret: the estimate shrinks with bossMult.
    withDamage({ bossMult: 1 });
    const farm = (s: GameState) => (s.run.lode = fixtureLode({ depth: 10, boss: 'farming' }));
    // Derived values are lazy: read each before the hook changes.
    const slow = makeStore(farm).derived.lode.value.boss!.readyInS;
    withDamage({ bossMult: 3 });
    const fast = makeStore(farm).derived.lode.value.boss!.readyInS;
    expect(fast).toBeLessThan(slow);
    expect(bossHp(10)).toBeGreaterThan(0);
  });

  it('lowHpMult applies at or under lowHpBelow', () => {
    withDamage({ lowHpBelow: 0.25, lowHpMult: 1.5 });
    const high = makeStore((s) => plainLode(s, 5, 0.5)).derived.lode.value.damagePerSecond;
    const low = makeStore((s) => plainLode(s, 5, 0.2)).derived.lode.value.damagePerSecond;
    expect(low).toBeCloseTo(high * 1.5, 9);
  });

  it('without overkillCarry one big tick breaks one lode; with it, several', () => {
    const hit = (carry: boolean) => {
      withDamage({ overkillCarry: carry });
      const store = makeStore((s) => {
        plainLode(s, 2);
        s.run.lode.boss = null;
      });
      const before = store.state.value.stats.lodesBroken;
      // One tick worth ~6 lodes of HP.
      store.actions.tick((lodeBaseHp(2) * 6) / store.derived.incomePerSecond.value);
      return store.state.value.stats.lodesBroken - before;
    };
    expect(hit(false)).toBe(1);
    expect(hit(true)).toBeGreaterThanOrEqual(3);
  });

  it('shardMult multiplies lode break Shards', () => {
    const breakOnce = () => {
      const store = makeStore((s) => plainLode(s, 3, 0.0001));
      store.actions.tick(1);
      return store.state.value.stats.totalShardsEarned;
    };
    const base = breakOnce();
    expect(base).toBeGreaterThan(0);
    withDamage({ shardMult: 2 });
    expect(breakOnce()).toBe(base * 2);
  });

  it('traitWeightBonus shifts trait rolls', () => {
    const count = (bonus: Partial<Record<LodeTraitId, number>>) => {
      let rich = 0;
      for (let i = 0; i < 1000; i++)
        if (pickTrait(CONTENT, 30, (i + 0.5) / 1000, bonus) === 'rich') rich++;
      return rich;
    };
    expect(count({ rich: 0.3 })).toBeGreaterThan(count({}) + 150);
  });
});

describe('Phase 2 store contract', () => {
  it('ctx.buyMine buys like the player and dispatches buyMine with auto: true', () => {
    const seen: ActionEvent[] = [];
    let ok: boolean[] = [];
    Object.assign(automationSystem, {
      tick: (s: GameState, _dt: number, ctx: SystemContext) => {
        ok = [ctx.buyMine(s), ctx.buyPacks(s, 'rough', 2), ctx.buyPacks(s, 'royal', 1)];
      },
      action: (_s: GameState, a: ActionEvent) => void seen.push(a),
    });
    const store = makeStore((s) => (s.currencies.dust = 1e6));
    store.actions.tick(0.001);
    expect(ok).toEqual([true, true, false]);
    const s = store.state.value;
    expect(s.run.mines).toBe(2);
    expect(s.packQueue.map((q) => [q.tier, q.source])).toEqual([
      ['rough', 'bought'],
      ['rough', 'bought'],
    ]);
    expect(seen.map((a) => [a.type, 'auto' in a ? a.auto : undefined])).toEqual([
      ['buyMine', true],
      ['buyPack', true],
    ]);
  });

  it('ctx.buyMine returns false and changes nothing when Dust is short', () => {
    let ok = true;
    Object.assign(automationSystem, {
      tick: (s: GameState, _dt: number, ctx: SystemContext) => (ok = ctx.buyMine(s)),
    });
    const store = makeStore();
    store.actions.tick(0.001);
    expect(ok).toBe(false);
    expect(store.state.value.run.mines).toBe(1);
  });

  it('openBulk runs bulkOpened with the batch; openPacks returns its results', () => {
    const batches: BulkOpen[] = [];
    Object.assign(fusionSystem, {
      bulkOpened: (s: GameState, bulk: BulkOpen, ctx: SystemContext) => {
        batches.push(bulk);
        const gem = CONTENT.gems.find((g) => g.rarity === 'rare' && g.family !== null)!;
        const output = ctx.applyGem(s, gem.id);
        bulk.fusions.push({ from: 'uncommon', inputs: [], output, chain: 1 });
      },
    });
    const store = makeStore((s) => {
      s.packQueue = Array.from({ length: 4 }, () => queuedPack('rough'));
    });
    const bulk = store.actions.openBulk(10);
    expect(bulk.results).toHaveLength(4);
    expect(bulk.fusions).toHaveLength(1);
    expect(store.state.value.collection[bulk.fusions[0]!.output.gemId]).toBeDefined();
    const results = store.actions.openPacks(3);
    expect(results).toEqual([]);
    expect(batches).toHaveLength(1);
  });

  it('Refine records the best run and restarts run tracking', () => {
    const store = makeStore((s) => {
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    });
    store.actions.tick(30);
    const earned = store.state.value.stats.totalDustEarned;
    store.actions.refine();
    const s = store.state.value;
    expect(s.records.bestRunDust).toBe(earned);
    expect(s.colossus.runDustStart).toBe(earned);
    expect(s.run.battery).toEqual(createInitialState().run.battery);
  });

  it('every Phase 2 event is in EVENT_NAMES', () => {
    for (const e of [
      'hardpoint.open',
      'emplacement.placed',
      'emplacement.unlocked',
      'fusion.slam',
      'auto.turret',
      'auto.pack',
      'colossus.arrive',
      'colossus.crack',
      'colossus.defeat',
    ])
      expect(EVENT_NAMES).toContain(e);
  });

  it('the fusion upgrade effect sets Mods.fusion', () => {
    const content = {
      ...CONTENT,
      upgrades: [
        ...CONTENT.upgrades,
        {
          id: 'fusion-press-test',
          tree: 'refinery' as const,
          name: 'Fusion Press',
          description: '',
          maxLevel: 1,
          baseCost: 600,
          costGrowth: 1,
          effect: { kind: 'fusion' as const, minBatch: 10, topRarity: 'legendary' as const },
        },
      ],
    };
    const s = createInitialState();
    s.run.upgrades['fusion-press-test'] = 1;
    expect(computeBaseMods(s, content).fusion).toEqual({ minBatch: 10, topRarity: 'legendary' });
  });
});

describe('ring and Colossus views', () => {
  it('opens a hardpoint at every 50 depths of the run (schema 7)', () => {
    for (const [depth, open] of [
      [1, 0],
      [49, 0],
      [50, 1],
      [149, 2],
      [300, 6],
      [900, 6],
    ] as const) {
      const store = makeStore((s) => (s.run.lode.depth = depth));
      expect(store.derived.emplacements.value.openCount, `${depth}`).toBe(open);
    }
    expect(depthForOpenHardpoints(4)).toBe(200);
  });

  it('copies work at 100 / 70 / 50% and Beacons boost open neighbours', () => {
    const s = phase2FixtureState(CONTENT, {
      mines: 30,
      loadout: ['railgun', 'railgun', 'railgun', 'railgun', null, null],
    });
    expect(hardpointStrengths(s, CONTENT).strength).toEqual([1, 0.7, 0.5, 0.5, 0, 0]);
    const boss = phase2FixtureState(CONTENT, { mines: 30, loadout: FIXTURE_LOADOUTS.boss });
    const r = hardpointStrengths(boss, CONTENT);
    expect(r.strength.slice(0, 3)).toEqual([1.5, 1, 1.5]);
    expect(r.boostedBy[0]).toEqual([1]);
    // Closed slots count for nothing, even with a type picked.
    const closed = phase2FixtureState(CONTENT, { depth: 50, loadout: FIXTURE_LOADOUTS.boss });
    expect(hardpointStrengths(closed, CONTENT).strength).toEqual([1, 0, 0, 0, 0, 0]);
  });

  it('phase2FixtureState is valid engine state the store can run', () => {
    const store = createStore({ content: CONTENT, initial: phase2FixtureState(CONTENT) });
    const v = store.derived.emplacements.value;
    expect(v.openCount).toBe(4);
    expect(v.hardpoints.map((h) => h.type)).toEqual(FIXTURE_LOADOUTS.mixed);
    expect(v.locked.map((l) => l.id)).toEqual(['tesla']);
    const c = store.derived.colossus.value;
    expect(c).toMatchObject({ active: true, family: 'umbra', number: 1 });
    expect(c.hpFraction).toBeCloseTo(0.62, 9);
    expect(c.crackStage).toBe(3);
    store.actions.tick(1);
    store.actions.openPacks(2);
  });

  it('Colossus cracks every 10% and shows nothing before the first', () => {
    expect(colossusCrackStage(100, 100)).toBe(0);
    expect(colossusCrackStage(90, 100)).toBe(1);
    expect(colossusCrackStage(1, 100)).toBe(9);
    const store = makeStore();
    expect(store.derived.colossus.value).toMatchObject({ active: false, number: 0, nextAt: null });
  });

  it('fixtureBulkWithFusion chains two links over a 10-pack batch', () => {
    const b = fixtureBulkWithFusion(CONTENT);
    expect(b.results).toHaveLength(10);
    expect(b.fusions.map((f) => [f.from, f.chain])).toEqual([
      ['common', 1],
      ['uncommon', 2],
    ]);
    for (const f of b.fusions)
      for (const i of f.inputs)
        if ('pack' in i) expect(b.results[i.pack]!.cards[i.card]!.shards).toBe(0);
    expect(LODE_TUNING.offlineMaxBreaks).toBeGreaterThan(3);
  });
});
