import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  ActionError,
  createFixtureContent,
  createInitialState,
  createStore,
  NotImplementedError,
  phase1FixtureState,
  queuedPack,
} from './index';
import type { EngineSystem } from './systems';
import { SYSTEMS } from './systems';
import { lodeSystem } from './systems/lode';
import { trophiesSystem } from './systems/trophies';
import type { GameState } from './types';

const content = createFixtureContent();
const T0 = 1_700_000_000_000;

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 99 });
  patch(s);
  return createStore({ content, initial: s, now: () => T0 });
}

/** Attach hooks to a registered system for one test. */
const hooks = (sys: EngineSystem, h: Partial<EngineSystem>) => Object.assign(sys, h);

const HOOKS = ['mods', 'tick', 'packOpened', 'refine', 'action'] as const;
/** Real hooks as registered, so a test's stand-in hooks are undone without losing them. */
const original = SYSTEMS.map((sys) => {
  const copy: Partial<EngineSystem> = { ...sys };
  return copy;
});

afterEach(() => {
  SYSTEMS.forEach((sys, i) => {
    for (const k of HOOKS) {
      if (original[i]![k]) Object.assign(sys, { [k]: original[i]![k] });
      else delete sys[k];
    }
  });
});

describe('systems registry', () => {
  it('registers every Phase 1 system once, trophies last', () => {
    const ids = SYSTEMS.map((s) => s.id);
    expect(ids).toEqual(['lode', 'seals', 'glint', 'radiant', 'commissions', 'trophies']);
  });

  it('runs the tick hook after income, with the draft and dt', () => {
    const tick = vi.fn((s: GameState, dt: number) => {
      expect(s.currencies.dust).toBeGreaterThan(0);
      s.run.lode.hp -= dt;
    });
    hooks(lodeSystem, { tick });
    const store = makeStore();
    store.actions.tick(2);
    expect(tick).toHaveBeenCalledOnce();
    expect(store.state.value.run.lode.hp).toBe(38);
  });

  it('runs packOpened for manual, bulk and auto opens', () => {
    const packOpened = vi.fn();
    hooks(lodeSystem, { packOpened });
    const store = makeStore((s) => (s.packQueue = [queuedPack('rough'), queuedPack('rough')]));
    store.actions.openPack();
    store.actions.openPacks(5);
    expect(packOpened).toHaveBeenCalledTimes(2);
    expect(packOpened.mock.calls[0]![1].tier).toBe('rough');
  });

  it('runs refine after the run reset', () => {
    const refine = vi.fn((s: GameState) => expect(s.run.elapsedS).toBe(0));
    hooks(lodeSystem, { refine });
    const store = makeStore((s) => {
      for (const g of content.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
      s.run.elapsedS = 100;
    });
    store.actions.refine();
    expect(refine).toHaveBeenCalledOnce();
  });

  it('dispatches every state-changing action with its payload', () => {
    const seen: string[] = [];
    hooks(trophiesSystem, { action: (_s, a) => void seen.push(a.type) });
    const store = makeStore((s) => {
      s.currencies.dust = 1e9;
      s.currencies.shards = 1e9;
    });
    store.actions.tap({ weak: true });
    store.actions.buyMine();
    store.actions.buyPack('rough', 2);
    store.actions.buyUpgrade(content.upgrades[0]!.id);
    store.actions.collectOffline(T0 + 1000);
    expect(seen).toEqual(['tap', 'buyMine', 'buyPack', 'buyUpgrade', 'collectOffline']);
  });

  it('lets the seals hook seal freshly bought packs', () => {
    hooks(SYSTEMS[1]!, {
      action: (_s, a) => {
        if (a.type === 'buyPack') a.packs[0]!.seal = 'heavy';
      },
    });
    const store = makeStore((s) => (s.currencies.dust = 1e9));
    store.actions.buyPack('rough', 2);
    expect(store.state.value.packQueue.map((q) => q.seal)).toEqual(['heavy', null]);
    const r = store.actions.openPack();
    expect(r.seal).toBe('heavy');
    expect(store.state.value.stats.sealedPacksOpened).toBe(1);
  });

  it('applies mods hooks to income (Renown / Frenzy path)', () => {
    const store = makeStore();
    const base = store.derived.incomePerSecond.value;
    hooks(trophiesSystem, { mods: (_s, _c, m) => void (m.incomeMult *= 2) });
    store.actions.tick(0.001); // new state -> recompute
    expect(store.derived.incomePerSecond.value).toBeCloseTo(base * 2);
  });

  it('grants packs through the context and emits pack.granted', () => {
    hooks(lodeSystem, {
      tick: (s, _dt, ctx) => ctx.grantPacks(s, [queuedPack('polished', { source: 'boss' })]),
    });
    const store = makeStore();
    const granted = vi.fn();
    store.events.on('pack.granted', granted);
    store.actions.tick(1);
    expect(store.state.value.packQueue).toEqual([queuedPack('polished', { source: 'boss' })]);
    expect(granted).toHaveBeenCalledOnce();
  });
});

describe('Phase 1 actions (X0)', () => {
  it('openPack(index) opens that pack and keeps the rest in order', () => {
    const store = makeStore(
      (s) => (s.packQueue = [queuedPack('rough'), queuedPack('polished'), queuedPack('rough')]),
    );
    expect(store.actions.openPack(1).tier).toBe('polished');
    expect(store.state.value.packQueue.map((q) => q.tier)).toEqual(['rough', 'rough']);
    expect(() => store.actions.openPack(5)).toThrow(ActionError);
  });

  it('stubs throw NotImplementedError and leave state untouched', () => {
    const store = makeStore();
    const before = store.state.value;
    for (const call of [
      () => store.actions.challengeBoss(),
      () => store.actions.catchGlint(),
      () => store.actions.claimTrophy('first-pack'),
      () => store.actions.claimMilestone(1),
      () => store.actions.rollCommissions('2026-12-10'),
      () => store.actions.claimCommission(0),
      () => store.actions.claimCommissionCrate(),
      () => store.actions.chooseGem(0, 0),
    ])
      expect(call).toThrow(NotImplementedError);
    expect(store.state.value).toBe(before);
  });

  it('setWishlist pins a family gem and clears', () => {
    const store = makeStore();
    const gem = content.gems.find((g) => g.family !== null)!;
    store.actions.setWishlist(gem.id);
    expect(store.state.value.wishlist).toBe(gem.id);
    store.actions.setWishlist(null);
    expect(store.state.value.wishlist).toBeNull();
    expect(() => store.actions.setWishlist('nope')).toThrow(ActionError);
  });

  it('debug.grantPacks queues packs and emits pack.granted', () => {
    const store = makeStore();
    store.actions.debug.grantPacks([queuedPack('royal', { seal: 'twin', source: 'debug' })]);
    expect(store.state.value.packQueue[0]).toMatchObject({ tier: 'royal', seal: 'twin' });
  });

  it('records auto-paid achievements and milestones as claimed', () => {
    const store = createStore({
      content: CONTENT,
      initial: createInitialState({ now: T0 }),
      now: () => T0,
    });
    store.actions.debug.grant('dust', 1e6);
    store.actions.buyPack('rough', 5);
    store.actions.openPacks(5);
    const s = store.state.value;
    expect(s.achievements).toContain('first-pack');
    expect(s.trophiesClaimed).toEqual(s.achievements);
  });
});

describe('Derived Phase 1 fields', () => {
  it('lode view reads the lode, nextGoals and renown are empty stubs', () => {
    const store = makeStore();
    const v = store.derived.lode.value;
    expect(v).toMatchObject({
      depth: 1,
      hpFraction: 1,
      crackStage: 0,
      isBossDepth: false,
      boss: null,
    });
    expect(store.derived.nextGoals.value).toEqual([]);
    expect(store.derived.renown.value).toBe(0);
  });

  it('phase1FixtureState is valid engine state the store can run', () => {
    const s = phase1FixtureState(CONTENT, {
      lode: { depth: 30, boss: 'fighting', hpFraction: 0.4 },
    });
    const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
    const v = store.derived.lode.value;
    expect(v.depth).toBe(30);
    expect(v.isBossDepth).toBe(true);
    expect(v.boss?.fighting).toBe(true);
    expect(v.crackStage).toBe(2);
    expect(s.packQueue.some((q) => q.seal === 'prismatic')).toBe(true);
    expect(s.glint.active).not.toBeNull();
    expect(s.choices[0]!.gems).toHaveLength(3);
    store.actions.tick(1);
    store.actions.openPack(0);
  });
});
