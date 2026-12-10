/**
 * Turret expansion contract (T0): the Volley timer moved to systems/volley.ts,
 * the new Mods.damage fields applied by lode.ts and colossus.ts at neutral
 * defaults, seam.struck, Derived.battery and Derived.armory, the stubs and the
 * fixtures. T1 to T3 add their own tests next to their systems.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, MARK_COSTS } from '@facet/content';
import type { DamageMods, Mods } from './economy';
import {
  batteryHeat,
  createInitialState,
  createStore,
  EVENT_NAMES,
  fixtureLode,
  geodePack,
  NotImplementedError,
  socketPoints,
  turretFixtureState,
  TURRET_FIXTURE_PRESETS,
} from './index';
import { computeMods } from './mods';
import type { EngineSystem } from './systems';
import { SYSTEMS } from './systems';
import { emplacementsSystem } from './systems/emplacements';
import { bossHp, lodeBaseHp, lodeDps } from './systems/lode';
import { volleySystem } from './systems/volley';
import type { GameState } from './types';

const T0 = 1_700_000_000_000;

const REAL: Partial<EngineSystem>[] = SYSTEMS.map((sys) => ({ ...sys }));
afterEach(() => {
  SYSTEMS.forEach((sys, i) => {
    for (const k of [
      'mods',
      'preTick',
      'tick',
      'packOpened',
      'refine',
      'action',
      'bulkOpened',
    ] as const)
      delete (sys as Partial<EngineSystem>)[k];
    Object.assign(sys, REAL[i]);
  });
});

/** Stand-in for T1's and T2's mods hooks. */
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

describe('Volley timer (moved from store.ts, identical behaviour)', () => {
  it('fills, fires before income in the same step, then counts down', () => {
    const store = makeStore((s) => {
      s.run.upgrades['rich-veins'] = 1;
      s.run.volley = { nextInS: 1, activeForS: 0, charges: 0 };
    });
    const fired: unknown[] = [];
    let ended = 0;
    store.events.on('volley.fire', (p) => fired.push(p));
    store.events.on('volley.end', () => ended++);
    const base = store.derived.incomePerSecond.value;
    const dust0 = store.state.value.currencies.dust;
    store.actions.tick(1);
    // The burst that starts this step already pays this step.
    expect(store.state.value.currencies.dust - dust0).toBeCloseTo(base * 10, 9);
    expect(store.state.value.run.volley).toEqual({ nextInS: 60, activeForS: 5, charges: 0 });
    expect(fired).toEqual([{ auto: true, durationS: 5, mult: 10 }]);
    expect(store.state.value.stats.volleysFired).toBe(1);
    expect(store.derived.battery.value.volley).toMatchObject({ active: true, mult: 10 });
    store.actions.tick(5);
    expect(store.state.value.run.volley.activeForS).toBe(0);
    expect(ended).toBe(1);
    // The meter does not move while a burst runs.
    expect(store.state.value.run.volley.nextInS).toBe(60);
    store.actions.tick(30);
    expect(store.derived.battery.value.volley.fill).toBeCloseTo(0.5, 9);
  });

  it('does nothing until Overcharge is owned', () => {
    const store = makeStore();
    store.actions.tick(120);
    expect(store.state.value.run.volley).toEqual({ nextInS: 60, activeForS: 0, charges: 0 });
    expect(store.derived.battery.value.volley.owned).toBe(false);
  });

  it('a Refine resets the Volley', () => {
    const store = makeStore((s) => {
      s.run.upgrades['rich-veins'] = 1;
      s.run.volley = { nextInS: 12, activeForS: 3, charges: 2 };
      s.collection = turretFixtureState(CONTENT).collection;
    });
    store.actions.refine();
    expect(store.state.value.run.volley).toEqual({ nextInS: 60, activeForS: 0, charges: 0 });
  });

  it('preTick hooks run before income is credited', () => {
    const seen: number[] = [];
    Object.assign(volleySystem, {
      preTick: (s: GameState) => seen.push(s.currencies.dust),
    });
    const store = makeStore();
    store.actions.tick(1);
    expect(seen).toEqual([0]);
    expect(store.state.value.currencies.dust).toBeGreaterThan(0);
  });
});

describe('new Mods.damage fields (applied by lode.ts and colossus.ts)', () => {
  it('tapMult scales tap damage on the lode', () => {
    const hit = (tapMult: number) => {
      withDamage({ tapMult });
      const store = makeStore((s) => plainLode(s, 81));
      const before = store.state.value.run.lode.hp;
      store.actions.tap();
      return before - store.state.value.run.lode.hp;
    };
    const one = hit(1);
    expect(hit(3.4)).toBeCloseTo(one * 3.4, 6);
  });

  it('critBonus raises lode damage only, and core Dust is divided by it', () => {
    const crits = (s: GameState) => {
      plainLode(s, 5);
      s.run.upgrades['deeper-shafts'] = 1;
      s.run.upgrades['crit-cores'] = 5;
    };
    const base = makeStore(crits);
    const dps = base.derived.lode.value.damagePerSecond;
    const income = base.derived.incomePerSecond.value;
    withDamage({ critBonus: 0.72 });
    const boosted = makeStore(crits);
    const m = computeMods(boosted.state.value, CONTENT);
    const c = m.critChance;
    const factor = (1 + c * (m.critMult * 1.72 - 1)) / (1 + c * (m.critMult - 1));
    expect(boosted.derived.lode.value.damagePerSecond).toBeCloseTo(dps * factor, 6);
    expect(boosted.derived.incomePerSecond.value).toBe(income);
    expect(boosted.derived.battery.value.chain.find((l) => l.id === 'ring')!.value).toBeCloseTo(
      factor,
      9,
    );
  });

  it('bossTimeS lengthens the fight and the readiness estimate', () => {
    const atBoss = (s: GameState) => {
      s.run.mines = 10;
      s.run.lode = fixtureLode({ depth: 30, boss: 'waiting' });
    };
    const slow = makeStore(atBoss);
    const ready = slow.derived.lode.value.boss!.readyInS;
    slow.actions.challengeBoss();
    expect(slow.state.value.run.lode.boss!.durationS).toBe(30);
    withDamage({ bossTimeS: 12 });
    const long = makeStore(atBoss);
    expect(long.derived.lode.value.boss!.readyInS).toBeLessThan(ready);
    long.actions.challengeBoss();
    expect(long.state.value.run.lode.boss!.durationS).toBe(42);
    expect(long.state.value.run.lode.boss!.timeLeftS).toBe(42);
    expect(bossHp(30)).toBeGreaterThan(0);
  });

  it('volleyMult applies only while a Volley fires', () => {
    const at = (active: number) => (s: GameState) => {
      plainLode(s, 5);
      s.run.upgrades['rich-veins'] = 1;
      s.run.volley = { nextInS: 60, activeForS: active, charges: 0 };
    };
    const firing = makeStore(at(3)).derived.lode.value.damagePerSecond;
    const idle = makeStore(at(0)).derived.lode.value.damagePerSecond;
    withDamage({ volleyMult: 2.2 });
    expect(makeStore(at(3)).derived.lode.value.damagePerSecond).toBeCloseTo(firing * 2.2, 6);
    expect(makeStore(at(0)).derived.lode.value.damagePerSecond).toBe(idle);
  });

  it('armorPierce restores that share of damage against Armored', () => {
    const armored = (s: GameState) => {
      plainLode(s, 5);
      s.run.lode.trait = 'armored';
    };
    const plain = makeStore((s) => plainLode(s, 5)).derived.lode.value.damagePerSecond;
    const half = makeStore(armored).derived.lode.value.damagePerSecond;
    expect(half).toBeCloseTo(plain * 0.5, 6);
    withDamage({ armorPierce: 0.4 });
    expect(makeStore(armored).derived.lode.value.damagePerSecond).toBeCloseTo(plain * 0.7, 6);
  });

  it('nextLodeChip starts the next normal lode damaged', () => {
    withDamage({ nextLodeChip: 0.1 });
    const store = makeStore((s) => plainLode(s, 3, 0.0001));
    store.actions.tap();
    const lode = store.state.value.run.lode;
    expect(lode.depth).toBe(4);
    expect(lode.hp / lode.maxHp).toBeCloseTo(0.9, 9);
  });

  it('offlineMult breaks more lodes away without paying more core Dust per break', () => {
    const away = (offlineMult: number) => {
      withDamage({ offlineMult });
      const store = makeStore((s) => {
        plainLode(s, 40);
        s.run.mines = 30;
        s.incomeAtSave = 2e4;
        s.lastSeen = T0 - 3600_000;
      });
      const dust0 = store.state.value.stats.totalDustEarned;
      const r = store.actions.collectOffline(T0);
      return {
        broken: r.lodesBroken,
        extra: store.state.value.stats.totalDustEarned - dust0 - r.dust,
      };
    };
    const one = away(1);
    const two = away(2);
    expect(two.broken).toBeGreaterThan(one.broken);
    // Cores divided by offlineMult: twice the breaks, about the same core Dust.
    expect(two.extra).toBeLessThan(one.extra * 1.3);
  });

  it('geodeBestTier and geodeSealed change the Geode pack', () => {
    const s = createInitialState({ now: T0, seed: 5 });
    s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
    const m = computeMods(s, CONTENT);
    expect(geodePack(s, CONTENT, m)).toEqual({
      tier: 'polished',
      seal: null,
      family: null,
      source: 'geode',
    });
    const best: Mods = { ...m, damage: { ...m.damage, geodeBestTier: true, geodeSealed: true } };
    const p = geodePack(s, CONTENT, best);
    expect(p.tier).toBe('brilliant');
    expect(p.seal).not.toBeNull();
    expect(geodePack(s, CONTENT, best)).toEqual(p);
  });

  it('colossusBossMult applies bossMult to the Colossus', () => {
    const colossus = (s: GameState) => {
      s.colossus = {
        count: 1,
        family: 'umbra',
        hp: 1e12,
        maxHp: 1e12,
        nextAt: null,
        runDustStart: 0,
      };
    };
    withDamage({ bossMult: 3 });
    const plain = makeStore(colossus).derived.colossus.value.damagePerSecond;
    withDamage({ bossMult: 3, colossusBossMult: true });
    expect(makeStore(colossus).derived.colossus.value.damagePerSecond).toBeCloseTo(plain * 3, 6);
  });
});

describe('events, actions and stubs', () => {
  it('names every turret event', () => {
    for (const e of [
      'socket.open',
      'socket.set',
      'mark.bought',
      'volley.ready',
      'volley.fire',
      'volley.end',
      'seam.struck',
    ])
      expect(EVENT_NAMES).toContain(e);
  });

  it('emits seam.struck when a turret purchase strikes a Seam', () => {
    const store = makeStore((s) => {
      s.run.mines = 4;
      s.currencies.dust = 1e9;
    });
    const seen: unknown[] = [];
    store.events.on('seam.struck', (p) => seen.push(p));
    store.actions.buyMine();
    store.actions.buyMine();
    expect(seen).toEqual([{ rank: 1, turrets: 5 }]);
    expect(store.derived.battery.value.rank).toBe(1);
  });

  it('stub actions throw NotImplementedError naming the owner', () => {
    const store = makeStore((s) => (s.currencies.shards = 1e6));
    expect(() => store.actions.setSocket(0, null)).toThrow(NotImplementedError);
    expect(() => store.actions.setSocket(0, null)).toThrow(/T1/);
    expect(() => store.actions.buyMark('lancer')).toThrow(/T2/);
    expect(() => store.actions.fireVolley()).toThrow(/T3/);
  });
});

describe('Derived.battery and Derived.armory', () => {
  it('the damage chain multiplies out to lode damage on a Plain lode', () => {
    for (const preset of TURRET_FIXTURE_PRESETS) {
      const s = turretFixtureState(CONTENT, { preset });
      plainLode(s, 30);
      const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
      const b = store.derived.battery.value;
      const product = b.chain.reduce((a, l) => a * l.value, 1);
      const m = computeMods(store.state.value, CONTENT);
      expect(product / lodeDps(store.state.value, CONTENT, m)).toBeCloseTo(1, 9);
    }
  });

  it('reports rank, true fire rate, twin, crit tier and heat by preset', () => {
    const view = (preset: (typeof TURRET_FIXTURE_PRESETS)[number]) =>
      createStore({
        content: CONTENT,
        initial: turretFixtureState(CONTENT, { preset }),
        now: () => T0,
      }).derived.battery.value;
    const early = view('early');
    const maxed = view('maxed');
    expect(early.rank).toBe(2);
    expect(early.twin).toBe(false);
    expect(early.heat).toBe(0);
    expect(early.volley.owned).toBe(false);
    expect(maxed.rank).toBe(16);
    expect(maxed.twin).toBe(true);
    expect(maxed.critTier).toBe(3);
    expect(maxed.shotsPerS).toBeGreaterThan(3.4);
    expect(maxed.heat).toBeGreaterThan(0);
    expect(maxed.volley).toMatchObject({ owned: true, auto: false, charges: 2, bank: 2 });
    expect(maxed.sockets.map((x) => x.family)).toEqual(['ember', 'storm', 'lumen']);
    expect(maxed.boltColors).toHaveLength(3);
    expect(maxed.sockets.every((x) => x.points === 18)).toBe(true);
  });

  it('heat is 0 to the visible cap, 1 at the hot rate', () => {
    expect(batteryHeat(0.7)).toBe(0);
    expect(batteryHeat(1 / 0.3)).toBe(0);
    expect(batteryHeat(10)).toBeGreaterThan(0.4);
    expect(batteryHeat(1000)).toBe(1);
  });

  it('socket points: rarity x (1 + 10% per star), Radiant counts double', () => {
    const rare = CONTENT.gems.find((g) => g.family !== null && g.rarity === 'rare')!;
    const mythic = CONTENT.gems.find((g) => g.family !== null && g.rarity === 'mythic')!;
    const entry = { stars: 2, overflow: 0, firstFound: 0, seen: true, radiant: false };
    expect(socketPoints(rare, entry)).toBeCloseTo(3.6, 9);
    expect(socketPoints(mythic, { ...entry, stars: 5, radiant: true })).toBe(24);
    expect(socketPoints(mythic, undefined)).toBe(0);
  });

  it('socket view: locked sockets show progress toward their unlock', () => {
    const s = createInitialState({ now: T0 });
    s.records.bestDepth = 10;
    s.refines = 1;
    const v = createStore({ content: CONTENT, initial: s, now: () => T0 }).derived.battery.value;
    expect(v.sockets.map((x) => [x.open, x.progress])).toEqual([
      [false, 0.5],
      [false, 0.5],
      [false, 0.1],
    ]);
  });

  it('armory view: every type at Mark I, next cost and affordability', () => {
    const store = makeStore((s) => (s.currencies.shards = 500));
    const a = store.derived.armory.value;
    expect(a.totalMarks).toBe(0);
    expect(a.types).toHaveLength(6);
    expect(a.types[0]).toEqual({
      id: 'lancer',
      mark: 1,
      unlocked: true,
      nextCost: MARK_COSTS[2],
      affordable: true,
    });
    expect(a.types.find((t) => t.id === 'mortar')!.unlocked).toBe(false);
    const maxed = createStore({
      content: CONTENT,
      initial: turretFixtureState(CONTENT, { preset: 'maxed' }),
      now: () => T0,
    }).derived.armory.value;
    expect(maxed.types.every((t) => t.mark === 5 && t.nextCost === null)).toBe(true);
    expect(maxed.totalMarks).toBe(24);
  });
});
