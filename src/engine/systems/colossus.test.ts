import { describe, expect, it } from 'vitest';
import { CONTENT, COLOSSUS_TUNING, LODE_TUNING } from '@facet/content';
import { incomePerSecond } from '../economy';
import { computeMods } from '../mods';
import { fixtureColossus } from '../phase2-fixtures';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import { colossusFamily, colossusMaxHp } from './colossus';

const T0 = 1_700_000_000_000;
const DAY = 24 * 3600 * 1000;

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 11 });
  s.run.mines = 10;
  patch(s);
  let now = T0;
  const store = createStore({ content: CONTENT, initial: s, now: () => now });
  const log: { name: string; payload: unknown }[] = [];
  for (const name of [
    'colossus.arrive',
    'colossus.crack',
    'colossus.defeat',
    'pack.granted',
  ] as const)
    store.events.on(name, (payload) => log.push({ name, payload }));
  return {
    store,
    log,
    names: () => log.map((e) => e.name),
    setNow: (t: number) => (now = t),
  };
}

const income = (s: GameState) => incomePerSecond(s, CONTENT, computeMods(s, CONTENT));

describe('Colossus rules', () => {
  it('families cycle, so each one differs from the last', () => {
    const fams = [1, 2, 3, 4, 5, 6, 7].map(colossusFamily);
    expect(fams.slice(0, 6)).toEqual([...COLOSSUS_TUNING.families]);
    for (let i = 1; i < fams.length; i++) expect(fams[i]).not.toBe(fams[i - 1]);
  });

  it('max HP is hpBestRunDustMult x the best run', () => {
    expect(colossusMaxHp(2e6)).toBe(COLOSSUS_TUNING.hpBestRunDustMult * 2e6);
  });
});

describe('Colossus arrival', () => {
  it('never arrives before Refine firstAtRefine', () => {
    const { store, names } = makeStore();
    store.actions.tick(5);
    expect(store.derived.colossus.value.active).toBe(false);
    expect(names()).not.toContain('colossus.arrive');
  });

  it('stays away after an earlier Refine', () => {
    const { store, names } = makeStore((s) => {
      s.refines = COLOSSUS_TUNING.firstAtRefine - 2;
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    });
    store.actions.tick(30);
    store.actions.refine();
    store.actions.tick(1);
    expect(store.state.value.records.bestRunDust).toBeGreaterThan(0);
    expect(names()).not.toContain('colossus.arrive');
  });

  it('arrives with Refine firstAtRefine at hpBestRunDustMult x the best run', () => {
    const { store, log } = makeStore((s) => {
      s.refines = COLOSSUS_TUNING.firstAtRefine - 1;
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    });
    store.actions.tick(30);
    store.actions.refine();
    const s = store.state.value;
    expect(s.colossus.count).toBe(1);
    expect(s.colossus.family).toBe(COLOSSUS_TUNING.families[0]);
    expect(s.colossus.maxHp).toBe(COLOSSUS_TUNING.hpBestRunDustMult * s.records.bestRunDust);
    expect(s.colossus.hp).toBe(s.colossus.maxHp);
    expect(log.find((e) => e.name === 'colossus.arrive')?.payload).toEqual({
      family: 'ember',
      maxHp: s.colossus.maxHp,
      number: 1,
    });
  });

  it('a save with a best run but no Colossus gets one on the next tick', () => {
    const { store } = makeStore((s) => {
      s.records.bestRunDust = 1000;
      s.refines = COLOSSUS_TUNING.firstAtRefine;
    });
    store.actions.tick(0.1);
    expect(store.derived.colossus.value).toMatchObject({
      active: true,
      family: 'ember',
      number: 1,
    });
  });

  it('survives Refine untouched', () => {
    const { store } = makeStore((s) => {
      s.records.bestRunDust = 1e12;
      s.colossus = fixtureColossus({ family: 'tide', maxHp: 3e12, hpFraction: 0.5 });
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    });
    const before = store.state.value.colossus.hp;
    store.actions.refine();
    expect(store.state.value.colossus).toMatchObject({ family: 'tide', hp: before, maxHp: 3e12 });
  });
});

describe('Colossus damage', () => {
  const up =
    (hp: number, maxHp = 1e9) =>
    (s: GameState) => {
      s.records.bestRunDust = maxHp / COLOSSUS_TUNING.hpBestRunDustMult;
      s.colossus = { count: 1, family: 'ember', hp, maxHp, nextAt: null, runDustStart: 0 };
    };

  it('takes more damage with mastery of its own family, none from another family', () => {
    const owned = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: true };
    const hit = (family: string) => {
      const { store } = makeStore((s) => {
        up(1e15)(s);
        for (const g of CONTENT.gems) if (g.family === family) s.collection[g.id] = { ...owned };
      });
      const dps = income(store.state.value);
      store.actions.tick(1);
      return (1e15 - store.state.value.colossus.hp) / dps;
    };
    // The Colossus is Ember: full Ember mastery is x(1 + masteryDamage).
    expect(hit('ember')).toBeCloseTo(1 + LODE_TUNING.masteryDamage, 3);
    expect(hit('tide')).toBeCloseTo(1, 3);
  });

  it('takes turret damage = income x damage mult each tick, in parallel with the lode', () => {
    const { store } = makeStore(up(1e9));
    const dps = income(store.state.value);
    expect(dps).toBeGreaterThan(0);
    const lodeHp = store.state.value.run.lode.hp;
    store.actions.tick(2);
    const s = store.state.value;
    expect(1e9 - s.colossus.hp).toBeCloseTo(dps * 2, 6);
    expect(s.run.lode.hp < lodeHp || s.stats.lodesBroken > 0).toBe(true);
    expect(store.derived.colossus.value.damagePerSecond).toBeCloseTo(dps, 9);
  });

  it('a tap deals max(tap Dust, tapDamageS of turret damage)', () => {
    const { store } = makeStore(up(1e9));
    const dps = income(store.state.value);
    store.actions.tap();
    const tapDust = store.state.value.stats.totalDustEarned;
    expect(1e9 - store.state.value.colossus.hp).toBeCloseTo(
      Math.max(tapDust, dps * LODE_TUNING.tapDamageS),
      6,
    );
  });

  it('cracks once per 10% crossed, including several in one hit', () => {
    const { store, log } = makeStore(up(1e9));
    const per = income(store.state.value);
    // Take 35% in one tick.
    store.actions.tick((0.35 * 1e9) / per);
    const cracks = log.filter((e) => e.name === 'colossus.crack').map((e) => e.payload);
    expect(cracks).toEqual([{ stage: 1 }, { stage: 2 }, { stage: 3 }]);
    expect(store.derived.colossus.value.crackStage).toBe(3);
  });

  it('the kill pays a Relic pack and schedules a different family 7 days later', () => {
    const { store, log, setNow } = makeStore(up(5));
    store.actions.tick(1);
    const s = store.state.value;
    expect(s.colossus).toMatchObject({ family: null, hp: 0, maxHp: 0, nextAt: T0 + 7 * DAY });
    expect(s.stats.colossiDefeated).toBe(1);
    const reward = s.packQueue.filter((p) => p.source === 'colossus');
    // Sealed to the Colossus's family: its gem slots are Ember.
    expect(reward).toEqual([
      { tier: 'relic', seal: 'family', family: 'ember', source: 'colossus' },
    ]);
    expect(log.find((e) => e.name === 'colossus.defeat')?.payload).toMatchObject({
      family: 'ember',
      number: 1,
    });
    expect(store.derived.colossus.value).toMatchObject({ active: false, nextAt: T0 + 7 * DAY });
    // Damage after the kill goes nowhere; nothing arrives early.
    store.actions.tap();
    setNow(T0 + 7 * DAY - 1);
    store.actions.tick(1);
    expect(store.state.value.colossus.family).toBeNull();
    setNow(T0 + 7 * DAY);
    store.actions.tick(0.01);
    const next = store.state.value.colossus;
    expect(next).toMatchObject({ count: 2, family: 'tide', nextAt: null });
    expect(next.maxHp).toBe(colossusMaxHp(store.state.value.records.bestRunDust));
    expect(log.filter((e) => e.name === 'colossus.defeat')).toHaveLength(1);
  });

  it('offline Dust lands as colossusDamage', () => {
    const { store } = makeStore((s) => {
      up(1e15, 1e15)(s);
      s.incomeAtSave = 100;
      s.lastSeen = T0 - 3600 * 1000;
    });
    const r = store.actions.collectOffline(T0);
    expect(r.dust).toBeGreaterThan(0);
    const mult = computeMods(store.state.value, CONTENT).damage.mult;
    expect(r.colossusDamage).toBeCloseTo(r.dust * mult, 6);
    expect(store.state.value.colossus.hp).toBeCloseTo(1e15 - r.colossusDamage, 0);
  });

  it('offline damage is capped at the HP left and a kill while away pays', () => {
    const { store } = makeStore((s) => {
      up(10, 1e6)(s);
      s.incomeAtSave = 100;
      s.lastSeen = T0 - 3600 * 1000;
    });
    const r = store.actions.collectOffline(T0);
    expect(r.colossusDamage).toBe(10);
    expect(store.state.value.packQueue.some((p) => p.source === 'colossus')).toBe(true);
  });

  it('a Colossus due while away takes only the damage after it arrived', () => {
    const { store } = makeStore((s) => {
      s.records.bestRunDust = 1e12;
      s.colossus = {
        count: 1,
        family: null,
        hp: 0,
        maxHp: 0,
        nextAt: T0 - 1800 * 1000,
        runDustStart: 0,
      };
      s.incomeAtSave = 100;
      s.lastSeen = T0 - 3600 * 1000;
    });
    const r = store.actions.collectOffline(T0);
    expect(store.state.value.colossus.family).toBe('tide');
    const mult = computeMods(store.state.value, CONTENT).damage.mult;
    expect(r.colossusDamage).toBeCloseTo(r.dust * mult * (1800 / r.elapsedS), 6);
  });
});

describe('Colossus size follows the last finished run', () => {
  const up = (s: GameState, maxHp: number, hp: number, runDustStart: number) => {
    for (const g of CONTENT.gems)
      s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    s.colossus = { count: 2, family: 'tide', hp, maxHp, nextAt: null, runDustStart };
  };

  it('a smaller run lowers the record (not a lifetime best) and shrinks an up Colossus', () => {
    const { store } = makeStore((s) => {
      s.records.bestRunDust = 1e40;
      s.stats.totalDustEarned = 5e12;
      up(s, colossusMaxHp(1e40), colossusMaxHp(1e40) * 0.4, 4e12);
    });
    store.actions.refine();
    const s = store.state.value;
    expect(s.records.bestRunDust).toBeCloseTo(1e12, -3);
    expect(s.colossus.maxHp).toBeCloseTo(colossusMaxHp(1e12), -6);
    expect(s.colossus.hp / s.colossus.maxHp).toBeCloseTo(0.4, 9);
    expect(s.colossus.runDustStart).toBe(5e12);
  });

  it('a bigger run never grows a Colossus already up', () => {
    const { store } = makeStore((s) => {
      s.records.bestRunDust = 1e6;
      s.stats.totalDustEarned = 1e12;
      up(s, colossusMaxHp(1e6), 5, 0);
    });
    store.actions.refine();
    const s = store.state.value;
    expect(s.records.bestRunDust).toBe(1e12);
    expect(s.colossus.maxHp).toBe(colossusMaxHp(1e6));
    expect(s.colossus.hp).toBe(5);
  });
});
