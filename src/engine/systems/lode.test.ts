import { describe, expect, it } from 'vitest';
import type { Content, LodeTraitId } from '@facet/content';
import { BOSS_DROPS, CONTENT, LODE_TRAITS_DEF, LODE_TUNING } from '@facet/content';
import { computeMods } from '../mods';
import { collectionScore, familyMastery, incomePerSecond } from '../economy';
import { fixtureLode } from '../phase1-fixtures';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { CollectionEntry, GameState } from '../types';
import {
  bossHp,
  bossPacks,
  bossTrait,
  breakShards,
  depthCurveHp,
  geodeTier,
  isBossDepth,
  layerFamily,
  layerStart,
  lodeBaseHp,
  lodeFamily,
  masteryMult,
  pickTrait,
  traitDamageMult,
  traitDef,
} from './lode';

const T0 = 1_700_000_000_000;

function makeStore(patch: (s: GameState) => void = () => {}, content: Content = CONTENT) {
  const s = createInitialState({ now: T0, seed: 7 });
  patch(s);
  const store = createStore({ content, initial: s, now: () => T0 });
  const log: { name: string; payload: unknown }[] = [];
  for (const name of [
    'lode.break',
    'lode.crack',
    'boss.start',
    'boss.win',
    'boss.fail',
    'pack.granted',
    'key.dropped',
  ] as const)
    store.events.on(name, (payload) => log.push({ name, payload }));
  const names = () => log.map((e) => e.name);
  return { store, log, names };
}

const income = (s: GameState) => incomePerSecond(s, CONTENT, computeMods(s, CONTENT));

/** Put a lode with an exact trait and HP at a depth. */
function placeLode(
  s: GameState,
  depth: number,
  o: { trait?: LodeTraitId; hp?: number; boss?: 'fighting' | 'waiting' | 'farming' } = {},
) {
  s.run.lode = fixtureLode({
    depth,
    trait: o.trait ?? 'plain',
    upcoming: ['plain', 'plain', 'plain'],
    ...(o.boss ? { boss: o.boss } : {}),
  });
  if (o.trait && !o.boss) {
    s.run.lode.maxHp = lodeBaseHp(depth) * traitDef(CONTENT, o.trait).hpMult;
    s.run.lode.hp = s.run.lode.maxHp;
  }
  if (o.hp !== undefined) s.run.lode.hp = o.hp;
}

describe('lode rules', () => {
  it('bosses sit on the depth curve; lodes in a layer are a small, slowly rising share of it', () => {
    const { baseHp, hpGrowth, bossHpMult, layerHpShare, layerHpGrowth } = LODE_TUNING;
    expect(depthCurveHp(1)).toBe(baseHp);
    expect(depthCurveHp(11)).toBeCloseTo(baseHp * hpGrowth ** 10);
    expect(bossHp(10)).toBeCloseTo(bossHpMult * depthCurveHp(10));
    expect(lodeBaseHp(1)).toBeCloseTo(baseHp * layerHpShare);
    expect(lodeBaseHp(2)).toBeCloseTo(baseHp * layerHpShare * layerHpGrowth);
    expect(lodeBaseHp(11)).toBeCloseTo(depthCurveHp(11) * layerHpShare);
    expect([1, 10, 11, 19, 20, 21].map(layerStart)).toEqual([1, 1, 11, 11, 11, 21]);
    // A lode is far cheaper than the boss that closes its layer.
    expect(bossHp(20) / lodeBaseHp(19)).toBeGreaterThan(100);
    expect([9, 10, 11, 20, 0].map(isBossDepth)).toEqual([false, true, false, true, false]);
  });

  it('break Shards = (1 + floor(d/10)) x trait mult', () => {
    const plain = traitDef(CONTENT, 'plain');
    expect(breakShards(1, plain)).toBe(1);
    expect(breakShards(19, plain)).toBe(2);
    expect(breakShards(25, traitDef(CONTENT, 'shardbearing'))).toBe(15);
    expect(breakShards(25, traitDef(CONTENT, 'armored'))).toBe(9);
  });

  it('rolls traits by weight, Armored only from depth 20', () => {
    const counts = (depth: number) => {
      const c: Record<string, number> = {};
      for (let i = 0; i < 10_000; i++) {
        const t = pickTrait(CONTENT, depth, (i + 0.5) / 10_000);
        c[t] = (c[t] ?? 0) + 1;
      }
      return c;
    };
    const shallow = counts(5);
    expect(shallow.armored).toBeUndefined();
    const deep = counts(25);
    for (const t of LODE_TRAITS_DEF) expect(deep[t.id]! / 10_000).toBeCloseTo(t.weight, 2);
    // No traits in content: every lode is Plain.
    expect(pickTrait({ ...CONTENT, lodeTraits: [] }, 30, 0.99)).toBe('plain');
  });

  it('Armored halves non-crit damage only', () => {
    const armored = traitDef(CONTENT, 'armored');
    const m = computeMods(createInitialState(), CONTENT);
    expect(traitDamageMult(armored, { ...m, critChance: 0, critMult: 4 })).toBe(0.5);
    // 30% crits at 4x: crit share 1.2 / 1.9 of damage keeps full weight.
    expect(traitDamageMult(armored, { ...m, critChance: 0.3, critMult: 4 })).toBeCloseTo(
      (0.7 * 0.5 + 1.2) / 1.9,
    );
    expect(traitDamageMult(traitDef(CONTENT, 'rich'), m)).toBe(1);
  });

  it('bosses are Armored from depth 60 every 20, else Plain', () => {
    expect([10, 40, 50, 60, 70, 80].map((d) => bossTrait(CONTENT, d))).toEqual([
      'plain',
      'plain',
      'plain',
      'armored',
      'plain',
      'armored',
    ]);
  });

  it('boss drops follow the depth table, capped one tier above the best unlocked', () => {
    const s = createInitialState();
    s.run.unlockedTiers = ['rough'];
    // The first unsealed pack carries a Family seal of the boss's layer.
    expect(bossPacks(s, CONTENT, 10)).toEqual([
      { tier: 'rough', seal: 'family', family: 'ember', source: 'boss' },
      { tier: 'rough', seal: null, family: null, source: 'boss' },
    ]);
    expect(bossPacks(s, CONTENT, 20).map((p) => p.tier)).toEqual(['polished', 'rough']);
    // Brilliant and Royal are capped at Polished while only Rough is unlocked.
    expect(bossPacks(s, CONTENT, 40).map((p) => p.tier)).toEqual(['polished', 'polished']);
    expect(bossPacks(s, CONTENT, 30)).toMatchObject([
      { tier: 'polished', seal: 'gilded', family: null },
      { tier: 'polished', seal: 'family', family: 'verdant' },
    ]);
    s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
    expect(bossPacks(s, CONTENT, 60).map((p) => p.tier)).toEqual(['royal']);
    // Depth 70 closes the second Ember layer.
    expect(bossPacks(s, CONTENT, 70)[0]).toMatchObject({ seal: 'family', family: 'ember' });
    for (const d of [50, 80, 120]) {
      const p = bossPacks(s, CONTENT, d)[0]!;
      expect(p.seal).not.toBeNull();
      // A random seal that comes up Family is the layer's family too.
      expect(p.family).toBe(p.seal === 'family' ? layerFamily(d) : null);
    }
    // Content without a Family seal: nothing is sealed.
    const noSeals = { ...CONTENT, seals: [] };
    expect(bossPacks(s, noSeals, 10).map((p) => p.seal)).toEqual([null, null]);
    expect(BOSS_DROPS[0]!.fromDepth).toBe(10);
  });

  it('Geode drops one tier under the best unlocked Dust tier', () => {
    const s = createInitialState();
    s.run.unlockedTiers = ['rough'];
    expect(geodeTier(s, CONTENT)).toBe('rough');
    s.run.unlockedTiers = ['rough', 'polished', 'brilliant', 'relic'];
    expect(geodeTier(s, CONTENT)).toBe('polished');
  });
});

describe('lode system: breaking', () => {
  it('turret income is damage; a break pays core Dust and Shards and moves depth', () => {
    const { store, log } = makeStore((s) => placeLode(s, 3, { hp: 1 }));
    const before = store.state.value;
    const maxHp = before.run.lode.maxHp;
    const dust0 = before.currencies.dust;
    const inc = income(before);
    store.actions.tick(1);
    const s = store.state.value;
    const brk = log.find((e) => e.name === 'lode.break')!.payload as {
      dust: number;
      shards: number;
      depth: number;
    };
    expect(brk).toMatchObject({ depth: 3, boss: false, trait: 'plain', shards: 1 });
    expect(brk.dust).toBeCloseTo(maxHp * 0.1);
    expect(s.currencies.dust).toBeCloseTo(dust0 + inc + maxHp * 0.1);
    expect(s.currencies.shards).toBe(1);
    expect(s.run.lode.depth).toBe(4);
    expect(s.records.bestDepth).toBe(4);
    expect(s.stats.lodesBroken).toBe(1);
    // No overkill carry: the next lode is at full HP.
    expect(s.run.lode.hp).toBe(s.run.lode.maxHp);
    expect(s.run.lode.upcoming).toHaveLength(LODE_TUNING.previewCount);
  });

  it('chips HP by income x dt and emits a crack per stage crossed', () => {
    const { store, log } = makeStore((s) => {
      s.run.mines = 1;
      placeLode(s, 31);
    });
    const s0 = store.state.value;
    const inc = income(s0);
    const maxHp = s0.run.lode.maxHp;
    store.actions.tick(2);
    expect(store.state.value.run.lode.hp).toBeCloseTo(maxHp - 2 * inc);
    // Drop it to 60%, then 45%: stage 1 then stage 2.
    store.actions.replaceState({
      ...store.state.value,
      run: { ...store.state.value.run, lode: { ...store.state.value.run.lode, hp: maxHp * 0.76 } },
    });
    store.actions.tick((maxHp * 0.16) / inc);
    store.actions.tick((maxHp * 0.15) / inc);
    expect(log.filter((e) => e.name === 'lode.crack').map((e) => e.payload)).toEqual([
      { depth: 31, stage: 1 },
      { depth: 31, stage: 2 },
    ]);
  });

  it('applies trait effects: Brittle HP, Rich core, Shardbearing Shards, Geode pack', () => {
    const brk = (trait: LodeTraitId) => {
      const { store, log } = makeStore((s) => {
        s.run.unlockedTiers = ['rough', 'polished'];
        placeLode(s, 5, { trait, hp: 0.001 });
      });
      const maxHp = store.state.value.run.lode.maxHp;
      store.actions.tick(0.01);
      const p = log.find((e) => e.name === 'lode.break')!.payload as {
        dust: number;
        shards: number;
        packs: unknown[];
      };
      return { maxHp, ...p, queue: store.state.value.packQueue };
    };
    expect(brk('brittle').maxHp).toBe(lodeBaseHp(5) / 2);
    const rich = brk('rich');
    expect(rich.dust).toBeCloseTo(rich.maxHp * 0.5);
    expect(brk('shardbearing').shards).toBe(5);
    const geode = brk('geode');
    expect(geode.packs).toEqual([{ tier: 'rough', seal: null, family: null, source: 'geode' }]);
    expect(geode.queue).toEqual(geode.packs);
    expect(brk('plain').packs).toEqual([]);
  });

  it('Armored lodes take half damage from non-crit income', () => {
    const { store } = makeStore((s) => placeLode(s, 25, { trait: 'armored' }));
    const s0 = store.state.value;
    const inc = income(s0);
    store.actions.tick(1);
    expect(s0.run.lode.maxHp - store.state.value.run.lode.hp).toBeCloseTo(inc * 0.5);
  });

  it('taps chip the lode for the larger of their Dust and 0.2 s of damage', () => {
    const { store } = makeStore((s) => {
      s.run.mines = 20;
      placeLode(s, 41);
    });
    const s0 = store.state.value;
    const inc = income(s0);
    store.actions.tap();
    const dealt = s0.run.lode.maxHp - store.state.value.run.lode.hp;
    const tapDust = store.state.value.currencies.dust - s0.currencies.dust;
    expect(dealt).toBeCloseTo(Math.max(tapDust, inc * LODE_TUNING.tapDamageS));
  });

  it('trait rolls never move the pack RNG', () => {
    const { store } = makeStore((s) => placeLode(s, 3, { hp: 1e-9 }));
    const rng = store.state.value.rng;
    store.actions.tick(0.1);
    expect(store.state.value.run.lode.depth).toBe(4);
    expect(store.state.value.rng).toEqual(rng);
  });

  it('works with no traits in content (every lode Plain)', () => {
    const content = { ...CONTENT, lodeTraits: [] };
    const { store } = makeStore((s) => placeLode(s, 3, { hp: 1e-9 }), content);
    store.actions.tick(0.1);
    expect(store.state.value.run.lode.trait).toBe('plain');
    expect(store.state.value.run.lode.upcoming).toEqual(['plain', 'plain', 'plain']);
  });
});

describe('lode system: bosses', () => {
  it('arriving at a boss depth starts a 30 s fight at boss HP', () => {
    const { store, log, names } = makeStore((s) => placeLode(s, 9, { hp: 0.01 }));
    store.actions.tick(0.05);
    const lode = store.state.value.run.lode;
    expect(lode.depth).toBe(10);
    expect(lode.maxHp).toBeCloseTo(bossHp(10));
    expect(lode.boss).toMatchObject({ durationS: 30 });
    expect(names()).toContain('boss.start');
    expect(log.find((e) => e.name === 'boss.start')!.payload).toEqual({ depth: 10, durationS: 30 });
    expect(store.derived.lode.value.boss?.fighting).toBe(true);
  });

  it('a miss loses nothing: the Mine farms the previous depth until challengeBoss', () => {
    const { store, log, names } = makeStore((s) => placeLode(s, 20, { boss: 'fighting' }));
    const shards0 = store.state.value.currencies.shards;
    store.actions.tick(30);
    let s = store.state.value;
    expect(names()).toContain('boss.fail');
    expect(s.run.lode).toMatchObject({ depth: 20, farming: true, boss: null, trait: 'plain' });
    expect(s.run.lode.maxHp).toBeCloseTo(lodeBaseHp(19));
    const fail = log.find((e) => e.name === 'boss.fail')!.payload as { readyInS: number };
    expect(fail.readyInS).toBeGreaterThan(0);

    // A farm break pays its core, no Shards or packs, and depth stays.
    store.actions.replaceState({
      ...s,
      run: { ...s.run, lode: { ...s.run.lode, hp: 0.001 } },
    });
    store.actions.tick(0.01);
    s = store.state.value;
    const farm = log.filter((e) => e.name === 'lode.break').pop()!.payload;
    expect(farm).toMatchObject({ depth: 19, shards: 0, packs: [], boss: false });
    expect(s.currencies.shards).toBe(shards0);
    expect(s.run.lode).toMatchObject({ depth: 20, farming: true });

    store.actions.challengeBoss();
    s = store.state.value;
    expect(s.run.lode.farming).toBe(false);
    expect(s.run.lode.boss?.timeLeftS).toBe(30);
    expect(s.run.lode.hp).toBeCloseTo(bossHp(20));
    expect(() => store.actions.challengeBoss()).toThrow(/already running/);
  });

  it('challengeBoss throws away from a boss depth', () => {
    const { store } = makeStore((s) => placeLode(s, 12));
    expect(() => store.actions.challengeBoss()).toThrow(/no boss/);
  });

  it('a win drops packs, pays first-clear Keys once, records the depth and moves on', () => {
    const win = (patch: (s: GameState) => void) => {
      const r = makeStore((s) => {
        s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
        placeLode(s, 50, { boss: 'fighting', hp: 0.001 });
        patch(s);
      });
      r.store.actions.tick(0.01);
      return r;
    };
    const first = win(() => {});
    const s = first.store.state.value;
    const w = first.log.find((e) => e.name === 'boss.win')!.payload as {
      firstClear: boolean;
      packs: { tier: string; source: string; seal: string | null }[];
    };
    expect(w.firstClear).toBe(true);
    expect(w.packs).toHaveLength(1);
    expect(w.packs[0]).toMatchObject({ tier: 'brilliant', source: 'boss' });
    expect(w.packs[0]!.seal).not.toBeNull();
    expect(s.packQueue).toEqual(w.packs);
    expect(s.currencies.keys).toBe(1);
    expect(s.records.bossDepths).toEqual([50]);
    expect(s.stats.bossesBeaten).toBe(1);
    expect(s.run.lode).toMatchObject({ depth: 51, boss: null, bossesCleared: 5 });
    expect(first.names()).toEqual(
      expect.arrayContaining(['lode.break', 'pack.granted', 'key.dropped', 'boss.win']),
    );

    const again = win((st) => (st.records.bossDepths = [50]));
    expect(again.store.state.value.currencies.keys).toBe(0);
    expect(
      (again.log.find((e) => e.name === 'boss.win')!.payload as { firstClear: boolean }).firstClear,
    ).toBe(false);
  });

  it('a weak-point tap deals 3 s of damage; a tap off the weak point deals 0.2 s', () => {
    const { store } = makeStore((s) => {
      s.run.mines = 1;
      placeLode(s, 10, { boss: 'fighting' });
      s.run.lode.boss = { timeLeftS: 20, durationS: 30, weakPointInS: 3, weakPointLeftS: 1 };
    });
    const s0 = store.state.value;
    const inc = income(s0);
    store.actions.tap({ weak: true });
    const s1 = store.state.value;
    const weakDealt = s0.run.lode.hp - s1.run.lode.hp;
    const tapDust = s1.currencies.dust - s0.currencies.dust;
    const tapDmg = Math.max(tapDust, inc * LODE_TUNING.tapDamageS);
    expect(weakDealt).toBeCloseTo((tapDmg * LODE_TUNING.weakPointDamageS) / LODE_TUNING.tapDamageS);
    expect(s1.run.lode.boss?.weakPointLeftS).toBe(0);
    // The weak point is spent: a second weak tap counts as a normal tap.
    store.actions.tap({ weak: true });
    expect(s1.run.lode.hp - store.state.value.run.lode.hp).toBeCloseTo(tapDmg);
  });

  it('weak points show every 4 s for 1.5 s', () => {
    const { store } = makeStore((s) => {
      placeLode(s, 10, { boss: 'fighting' });
      s.run.lode.boss = { timeLeftS: 30, durationS: 30, weakPointInS: 2, weakPointLeftS: 0 };
      s.run.lode.hp = s.run.lode.maxHp = 1e30;
    });
    store.actions.tick(2);
    expect(store.state.value.run.lode.boss).toMatchObject({ weakPointLeftS: 1.5, weakPointInS: 4 });
    store.actions.tick(1.5);
    expect(store.state.value.run.lode.boss).toMatchObject({ weakPointLeftS: 0, weakPointInS: 2.5 });
  });

  it('a waiting boss starts its fight on the first damage', () => {
    const { store, names } = makeStore((s) => placeLode(s, 10, { boss: 'waiting' }));
    store.actions.tick(0.1);
    expect(store.state.value.run.lode.boss).not.toBeNull();
    expect(names()).toContain('boss.start');
  });

  it('lode view: readyInS 0 and projectedWin when idle damage wins a fresh fight', () => {
    const weak = makeStore((s) => placeLode(s, 40, { boss: 'farming' }));
    const v = weak.store.derived.lode.value;
    expect(v.isBossDepth).toBe(true);
    expect(v.boss).toMatchObject({ fighting: false, projectedWin: false });
    const inc = income(weak.store.state.value);
    expect(v.boss!.readyInS).toBeCloseTo((bossHp(40) - inc * 30) / inc);

    const strong = makeStore((s) => {
      s.run.mines = 200;
      placeLode(s, 10, { boss: 'farming' });
    });
    expect(strong.store.derived.lode.value.boss).toMatchObject({ projectedWin: true, readyInS: 0 });
    expect(makeStore((s) => placeLode(s, 11)).store.derived.lode.value.boss).toBeNull();
  });
});

describe('lode system: offline and Refine', () => {
  it('offline damage breaks lodes, stops at the next boss and farms the rest', () => {
    const { store } = makeStore((s) => {
      placeLode(s, 1);
      s.incomeAtSave = 1000;
    });
    const r = store.actions.collectOffline(T0 + 3600_000);
    const s = store.state.value;
    expect(r.lodesBroken).toBeGreaterThan(9);
    expect(s.run.lode).toMatchObject({ depth: 10, farming: true, boss: null });
    expect(s.stats.lodesBroken).toBe(r.lodesBroken);
    expect(s.records.bestDepth).toBe(10);
    // Shards only from the 9 real lodes; farm lodes pay none.
    expect(s.currencies.shards).toBeLessThan(9 * 5 + 1);
  });

  it('a fight running at save time ends as a miss on return', () => {
    const { store, names } = makeStore((s) => {
      placeLode(s, 30, { boss: 'fighting' });
      s.incomeAtSave = 0;
    });
    store.actions.collectOffline(T0 + 60_000);
    expect(store.state.value.run.lode).toMatchObject({ depth: 30, farming: true, boss: null });
    expect(names()).not.toContain('boss.fail');
  });

  it('offline breaks are bounded', () => {
    const { store } = makeStore((s) => {
      placeLode(s, 1);
      s.incomeAtSave = 1e12;
    });
    const r = store.actions.collectOffline(T0 + 8 * 3600_000);
    expect(r.lodesBroken).toBe(LODE_TUNING.offlineMaxBreaks);
  });

  it('Refine resets depth to 1 with fresh previews; records persist', () => {
    const { store } = makeStore((s) => {
      placeLode(s, 47);
      s.records = { bestDepth: 47, bossDepths: [10, 20, 30, 40], bestRunDust: 0 };
      // Enough collection score to refine.
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    });
    store.actions.refine();
    const s = store.state.value;
    expect(s.run.lode).toMatchObject({ depth: 1, boss: null, farming: false, bossesCleared: 0 });
    expect(s.run.lode.upcoming).toHaveLength(LODE_TUNING.previewCount);
    expect(s.run.lode.skin).not.toBeNull();
    expect(s.records).toMatchObject({ bestDepth: 47, bossDepths: [10, 20, 30, 40] });
  });
});

describe('family layers and mastery', () => {
  const own = (stars = 0, radiant = false): CollectionEntry => ({
    stars,
    overflow: 0,
    firstFound: T0,
    seen: true,
    radiant,
  });
  const gemsOf = (family: string) => CONTENT.gems.filter((g) => g.family === family);
  /** Own every gem of a family at 5 stars and Radiant: mastery 1. */
  const master = (s: GameState, family: string) => {
    for (const g of gemsOf(family)) s.collection[g.id] = own(5, true);
  };

  it('every 10 depths is one family layer, in FAMILIES order, wrapping after 60', () => {
    expect([1, 10, 11, 20, 21, 30, 31, 40, 41, 50, 51, 60, 61, 70].map(layerFamily)).toEqual([
      'ember',
      'ember',
      'tide',
      'tide',
      'verdant',
      'verdant',
      'storm',
      'storm',
      'umbra',
      'umbra',
      'lumen',
      'lumen',
      'ember',
      'ember',
    ]);
    // A farm lode under a boss stays in the boss's layer.
    expect(lodeFamily(fixtureLode({ depth: 20, boss: 'farming' }))).toBe('tide');
    expect(lodeFamily(fixtureLode({ depth: 21 }))).toBe('verdant');
  });

  it('mastery is the share of a family owned, starred and Radiant', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    expect(familyMastery(s, CONTENT).ember).toBe(0);
    const ember = gemsOf('ember');
    // One gem owned: 1 of 20 x 7 points.
    s.collection[ember[0]!.id] = own();
    expect(familyMastery(s, CONTENT).ember).toBeCloseTo(1 / 140);
    // 5 stars: 6 points. Radiant: the 7th.
    s.collection[ember[0]!.id] = own(5);
    expect(familyMastery(s, CONTENT).ember).toBeCloseTo(6 / 140);
    s.collection[ember[0]!.id] = own(5, true);
    expect(familyMastery(s, CONTENT).ember).toBeCloseTo(7 / 140);
    master(s, 'ember');
    expect(familyMastery(s, CONTENT)).toMatchObject({ ember: 1, tide: 0 });
    // Relics have no family and add no mastery.
    const relic = CONTENT.gems.find((g) => g.family === null)!;
    s.collection[relic.id] = own(5);
    expect(familyMastery(s, CONTENT)).toMatchObject({ ember: 1, tide: 0, lumen: 0 });
    const m = computeMods(s, CONTENT);
    expect(masteryMult(m, 'ember')).toBe(1 + LODE_TUNING.masteryDamage);
    expect(masteryMult(m, 'tide')).toBe(1);
  });

  it('Radiant counts as a 6th star for collection score', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    const g = gemsOf('ember').find((x) => x.rarity === 'common')!;
    s.collection[g.id] = own(5);
    expect(collectionScore(s, CONTENT)).toBeCloseTo(2);
    s.collection[g.id] = own(5, true);
    expect(collectionScore(s, CONTENT)).toBeCloseTo(2.2);
  });

  it('mastery multiplies damage in its own layer only, and never core Dust', () => {
    const run = (depth: number, mastered: boolean) => {
      const { store, log } = makeStore((s) => {
        s.run.mines = 1;
        if (mastered) master(s, 'ember');
        placeLode(s, depth);
      });
      const s0 = store.state.value;
      // Income is the same with or without mastery once the collection bonus is divided out.
      const inc = income(s0);
      const hp0 = s0.run.lode.hp;
      store.actions.tick(1);
      const view = store.derived.lode.value;
      return { dealt: (hp0 - store.state.value.run.lode.hp) / inc, view, store, log };
    };
    // Depth 31 is far too tough to break in a tick, so the HP lost is the damage dealt.
    const base = run(61, false); // second Ember layer
    const ember = run(61, true);
    const storm = run(31, true);
    expect(base.dealt).toBeCloseTo(1);
    expect(ember.dealt).toBeCloseTo(1 + LODE_TUNING.masteryDamage);
    expect(storm.dealt).toBeCloseTo(1);
    expect(ember.view).toMatchObject({ family: 'ember', mastery: 1, masteryMult: 3 });
    expect(storm.view).toMatchObject({ family: 'storm', mastery: 0, masteryMult: 1 });

    // A break in a mastered layer pays the same core Dust as seconds of income.
    const brk = (mastered: boolean) => {
      const { store, log } = makeStore((s) => {
        if (mastered) master(s, 'ember');
        placeLode(s, 3, { hp: 1e-9 });
      });
      const maxHp = store.state.value.run.lode.maxHp;
      store.actions.tick(0.001);
      const e = log.find((x) => x.name === 'lode.break')!.payload as { dust: number };
      return e.dust / maxHp;
    };
    expect(brk(false)).toBeCloseTo(0.1);
    expect(brk(true)).toBeCloseTo(0.1 / (1 + LODE_TUNING.masteryDamage));
  });

  it('a lode is drawn as an owned gem of its layer; a boss as the best one', () => {
    const tide = gemsOf('tide');
    const common = tide.find((g) => g.rarity === 'common')!;
    const epic = tide.find((g) => g.rarity === 'epic')!;
    const { store } = makeStore((s) => {
      s.run.mines = 1;
      s.collection[common.id] = own(3);
      s.collection[epic.id] = own();
      // An Ember gem is never used in the Tide layer.
      s.collection[gemsOf('ember')[0]!.id] = own(5);
      placeLode(s, 11, { hp: 1e-9 });
    });
    for (let d = 12; d <= 19; d++) {
      store.actions.tick(0.001);
      store.actions.replaceState({
        ...store.state.value,
        run: { ...store.state.value.run, lode: { ...store.state.value.run.lode, hp: 1e-9 } },
      });
      expect([common.id, epic.id]).toContain(store.state.value.run.lode.skin);
    }
    store.actions.tick(0.001);
    const lode = store.state.value.run.lode;
    expect(lode.depth).toBe(20);
    expect(lode.boss).not.toBeNull();
    expect(lode.skin).toBe(epic.id);
    // No gem of the layer owned: no skin (the UI draws the family's default look).
    const bare = makeStore((s) => placeLode(s, 21, { hp: 1e-9 }));
    bare.store.actions.tick(0.001);
    expect(bare.store.state.value.run.lode).toMatchObject({ depth: 22, skin: null });
  });
});
