import { describe, expect, it } from 'vitest';
import { CONTENT, LODE_TUNING } from '@facet/content';
import { mineCost } from '../economy';
import { createInitialState, createStore, fixtureLode, queuedPack } from '../index';
import type { GameState } from '../types';
import { deepStartTarget, QUARTERMASTER_QUEUE_CAP } from './automation';
import { bossPacks, breakShards, deepStartDepth, traitDef } from './lode';

const T0 = 1_700_000_000_000;

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 5 });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const perkIds = CONTENT.prismPerks.map((p) => p.id);

describe('automation perk content', () => {
  it('has the four perks at plan prices', () => {
    const price = (id: string) => CONTENT.prismPerks.find((p) => p.id === id);
    expect(price('foreman')).toMatchObject({ costPerLevel: 4, maxLevel: 1 });
    expect(price('foreman')!.effect).toEqual({ kind: 'foreman', maxDustShare: 0.1 });
    expect(price('quartermaster')).toMatchObject({ costPerLevel: 6, maxLevel: 1 });
    expect(price('quartermaster')!.effect).toEqual({ kind: 'quartermaster', maxDustShare: 0.2 });
    expect(price('auto-challenge')).toMatchObject({ costPerLevel: 3, maxLevel: 1 });
    expect(price('deep-start')).toMatchObject({ costPerLevel: 5, maxLevel: 2 });
    expect(perkIds).toEqual(expect.arrayContaining(['foreman', 'quartermaster']));
  });

  it('are bought with Prisms', () => {
    const store = makeStore((s) => (s.currencies.prisms = 4));
    store.actions.buyPrismPerk('foreman');
    expect(store.state.value.prismPerks.foreman).toBe(1);
    expect(store.state.value.currencies.prisms).toBe(0);
  });
});

describe('Foreman', () => {
  it('does nothing unless owned', () => {
    const store = makeStore((s) => (s.currencies.dust = 1e6));
    store.actions.tick(0.01);
    expect(store.state.value.run.mines).toBe(1);
  });

  it('buys turrets while one costs at most 10% of held Dust', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e5;
      s.prismPerks.foreman = 1;
    });
    const seen: number[] = [];
    store.events.on('auto.turret', (e) => seen.push(e.count));
    store.actions.tick(0.01);
    const s = store.state.value;
    expect(s.run.mines).toBeGreaterThan(1);
    expect(mineCost(s)).toBeGreaterThan(s.currencies.dust * 0.1);
    expect(seen).toEqual([s.run.mines - 1]);
    expect(s.stats.autoTurrets).toBe(s.run.mines - 1);
  });

  it('stays off when switched off', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e5;
      s.prismPerks.foreman = 1;
      s.settings.automation.foreman = false;
    });
    store.actions.tick(0.01);
    expect(store.state.value.run.mines).toBe(1);
  });
});

describe('Quartermaster', () => {
  it('buys the best unlocked Dust pack under 20% of held Dust', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e6;
      s.prismPerks.quartermaster = 1;
      s.run.unlockedTiers = ['rough', 'polished'];
    });
    const seen: { tier: string; count: number }[] = [];
    store.events.on('auto.pack', (e) => seen.push(e));
    store.actions.tick(0.01);
    const s = store.state.value;
    expect(s.packQueue.length).toBeGreaterThan(0);
    expect(new Set(s.packQueue.map((q) => q.tier))).toEqual(new Set(['polished']));
    expect(seen).toEqual([{ tier: 'polished', count: s.packQueue.length }]);
    expect(s.stats.autoPacks).toBe(s.packQueue.length);
  });

  it('skips a pack over its share and stops at the queue cap', () => {
    const poor = makeStore((s) => {
      s.currencies.dust = 50;
      s.prismPerks.quartermaster = 1;
    });
    poor.actions.tick(0.01);
    expect(poor.state.value.packQueue).toHaveLength(0);

    const full = makeStore((s) => {
      s.currencies.dust = 1e12;
      s.prismPerks.quartermaster = 1;
      s.packQueue = Array.from({ length: QUARTERMASTER_QUEUE_CAP }, () => queuedPack('rough'));
    });
    full.actions.tick(0.01);
    expect(full.state.value.packQueue).toHaveLength(QUARTERMASTER_QUEUE_CAP);
  });

  it('stays off when switched off', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e6;
      s.prismPerks.quartermaster = 1;
      s.settings.automation.quartermaster = false;
    });
    store.actions.tick(0.01);
    expect(store.state.value.packQueue).toHaveLength(0);
  });
});

describe('Auto-Challenge', () => {
  const waiting = (owned: boolean, mines: number, on = true) =>
    makeStore((s) => {
      s.run.mines = mines;
      s.run.lode = fixtureLode({ depth: 10, boss: 'farming' });
      if (owned) s.prismPerks['auto-challenge'] = 1;
      s.settings.automation.autoChallenge = on;
    });

  it('starts the fight when a win is projected', () => {
    const store = waiting(true, 40);
    expect(store.derived.lode.value.boss?.projectedWin).toBe(true);
    store.actions.tick(0.01);
    expect(store.state.value.run.lode.boss).not.toBeNull();
  });

  it('waits when no win is projected, when not owned and when switched off', () => {
    const weak = waiting(true, 1);
    expect(weak.derived.lode.value.boss?.projectedWin).toBe(false);
    weak.actions.tick(0.01);
    expect(weak.state.value.run.lode.boss).toBeNull();
    for (const store of [waiting(false, 40), waiting(true, 40, false)]) {
      store.actions.tick(0.01);
      expect(store.state.value.run.lode.boss).toBeNull();
    }
  });
});

describe('Deep Start', () => {
  const refined = (bestDepth: number, level: number) => {
    const store = makeStore((s) => {
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
      s.records.bestDepth = bestDepth;
      if (level > 0) s.prismPerks['deep-start'] = level;
    });
    const before = store.state.value;
    return { store, before };
  };

  it('picks the share of the record and steps off a boss depth', () => {
    expect(deepStartDepth(72, 0.5)).toBe(36);
    expect(deepStartDepth(72, 0.75)).toBe(54);
    expect(deepStartDepth(80, 0.5)).toBe(39);
    expect(deepStartDepth(1, 0.5)).toBe(1);
    const s = createInitialState();
    s.records.bestDepth = 72;
    expect(deepStartTarget(s, CONTENT)).toBe(1);
    s.prismPerks['deep-start'] = 2;
    expect(deepStartTarget(s, CONTENT)).toBe(54);
  });

  it('starts the run deep, paying skipped Shards and boss packs', () => {
    const { store } = refined(72, 1);
    store.actions.refine();
    const s = store.state.value;
    expect(s.run.lode.depth).toBe(36);
    expect(s.run.lode.farming).toBe(false);
    expect(s.run.lode.boss).toBeNull();
    expect(s.run.lode.bossesCleared).toBe(3);
    expect(s.run.lode.upcoming).toHaveLength(LODE_TUNING.previewCount);
    let shards = 0;
    for (let d = 1; d < 36; d++) shards += breakShards(d, traitDef(CONTENT, 'plain'));
    expect(s.currencies.shards).toBe(shards);
    const deep = s.packQueue.filter((q) => q.source === 'deepStart');
    const expected = [10, 20, 30].flatMap((d) => bossPacks(s, CONTENT, d));
    expect(deep.map((q) => q.tier)).toEqual(expected.map((q) => q.tier));
    expect(s.records.bestDepth).toBe(72);
    expect(s.stats.bossesBeaten).toBe(0);
  });

  it('leaves the run at depth 1 without the perk', () => {
    const { store } = refined(72, 0);
    store.actions.refine();
    expect(store.state.value.run.lode.depth).toBe(1);
    expect(store.state.value.currencies.shards).toBe(0);
  });
});
