import { describe, expect, it } from 'vitest';
import type { Family, GemDef, Rarity } from '@facet/content';
import { CONTENT, FOCUS_SOCKET_COUNT } from '@facet/content';
import { neutralDamageMods } from '../economy';
import { ActionError } from '../errors';
import { createPlayerPolicy } from '../balance';
import { computeMods } from '../mods';
import { simulate } from '../simulator';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import {
  applySocketMods,
  currentLayerFamily,
  emptySocketGoal,
  LAYER_MATCH_MULT,
  socketFamilyPoints,
  socketRewardPack,
} from './sockets';

const T0 = 1_700_000_000_000;

const gemOf = (family: Family, rarity: Rarity = 'common', n = 0): GemDef =>
  CONTENT.gems.filter((g) => g.family === family && g.rarity === rarity)[n]!;
const relic = CONTENT.gems.find((g) => g.family === null)!;

function own(s: GameState, g: GemDef, stars = 0, radiant = false) {
  s.collection[g.id] = { stars, overflow: 0, firstFound: T0, seen: true, radiant };
}

/** All sockets open, the given gems owned and socketed in slot order. */
function socketed(gems: GemDef[], patch: (s: GameState) => void = () => {}): GameState {
  const s = createInitialState({ now: T0, seed: 5 });
  s.sockets = {
    gems: Array.from({ length: FOCUS_SOCKET_COUNT }, (_, i) => gems[i]?.id ?? null),
    open: Array.from({ length: FOCUS_SOCKET_COUNT }, () => true),
    rewarded: [],
  };
  for (const g of gems) own(s, g);
  patch(s);
  return s;
}

function makeStore(s: GameState) {
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  const log: { name: string; payload: unknown }[] = [];
  for (const name of ['socket.open', 'socket.set', 'pack.granted'] as const)
    store.events.on(name, (payload) => log.push({ name, payload }));
  return { store, log };
}

const dmg = (s: GameState) => computeMods(s, CONTENT).damage;
const base = () => dmg(socketed([]));

describe('socket elements (one common, 1 point)', () => {
  it('Ember Scorch: tap damage +10% (x1.5 points: depth 1 is the Ember layer)', () => {
    expect(dmg(socketed([gemOf('ember')])).tapMult).toBeCloseTo(base().tapMult * 1.15, 12);
  });
  it('Tide Undertow: offline lode damage +4%', () => {
    expect(dmg(socketed([gemOf('tide')])).offlineMult).toBeCloseTo(base().offlineMult * 1.04, 12);
  });
  it('Verdant Overgrowth: Geode weight +0.001', () => {
    const b = base().traitWeightBonus.geode ?? 0;
    expect(dmg(socketed([gemOf('verdant')])).traitWeightBonus.geode).toBeCloseTo(b + 0.001, 12);
  });
  it('Storm Arc: crit bonus +0.02', () => {
    expect(dmg(socketed([gemOf('storm')])).critBonus).toBeCloseTo(base().critBonus + 0.02, 12);
  });
  it('Umbra Eclipse: boss timer +0.25 s', () => {
    expect(dmg(socketed([gemOf('umbra')])).bossTimeS).toBeCloseTo(base().bossTimeS + 0.25, 12);
  });
  it('Lumen Flare: Volley damage +3.5%', () => {
    expect(dmg(socketed([gemOf('lumen')])).volleyMult).toBeCloseTo(base().volleyMult * 1.035, 12);
  });

  it('elements touch only their own field, never Dust', () => {
    const s = socketed([gemOf('ember'), gemOf('storm'), gemOf('lumen')]);
    const m = computeMods(s, CONTENT);
    const e = computeMods(socketed([]), CONTENT);
    expect({ ...m, damage: null }).toEqual({ ...e, damage: null });
    expect(m.damage.mult).toBe(e.damage.mult);
    expect(m.damage.offlineMult).toBe(e.damage.offlineMult);
    expect(m.damage.bossTimeS).toBe(e.damage.bossTimeS);
  });

  it('points scale with rarity, stars and Radiant', () => {
    const myth = gemOf('ember', 'mythic');
    const s = socketed([myth], (x) => own(x, myth, 3));
    expect(socketFamilyPoints(s, CONTENT, null).ember).toBeCloseTo(12 * 1.3, 12);
    own(s, myth, 5, true);
    expect(socketFamilyPoints(s, CONTENT, null).ember).toBe(24);
    expect(dmg(s).tapMult).toBeCloseTo(base().tapMult * (1 + 24 * LAYER_MATCH_MULT * 0.1), 12);
  });

  it('a closed socket or an unowned gem counts nothing', () => {
    const s = socketed([gemOf('ember')], (x) => {
      x.sockets.open = [false, true, true];
    });
    // Owning the gem still counts for its family's mastery; the socket adds nothing.
    expect({ ...dmg(s), mastery: base().mastery }).toEqual(base());
    const t = socketed([gemOf('ember')], (x) => {
      delete x.collection[gemOf('ember').id];
    });
    expect(dmg(t)).toEqual(base());
  });
});

describe('layer link', () => {
  it('follows the current lode layer: Ember at depth 1, Tide at depth 11', () => {
    const at = (depth: number) =>
      socketFamilyPoints(
        socketed([gemOf('ember'), gemOf('tide')], (s) => {
          s.run.lode = { ...s.run.lode, depth };
        }),
        CONTENT,
      );
    expect(at(1)).toEqual({ ember: LAYER_MATCH_MULT, tide: 1 });
    expect(at(11)).toEqual({ ember: 1, tide: LAYER_MATCH_MULT });
    expect(currentLayerFamily(socketed([]))).toBe('ember');
  });

  it('a gem matching the current layer counts x1.5 points', () => {
    const s = socketed([gemOf('ember', 'rare'), gemOf('tide')]);
    const p = socketFamilyPoints(s, CONTENT, 'ember');
    expect(p.ember).toBeCloseTo(3 * LAYER_MATCH_MULT, 12);
    expect(p.tide).toBe(1);
    const m = { ...computeMods(socketed([]), CONTENT), damage: neutralDamageMods() };
    applySocketMods(s, CONTENT, m, 'ember');
    expect(m.damage.tapMult).toBeCloseTo(1 + 4.5 * 0.1, 12);
    expect(m.damage.offlineMult).toBeCloseTo(1.04, 12);
  });
});

describe('setSocket', () => {
  it('sockets an owned family gem, empties with null', () => {
    const g = gemOf('storm');
    const { store, log } = makeStore(socketed([], (s) => own(s, g)));
    store.actions.setSocket(1, g.id);
    expect(store.state.value.sockets.gems).toEqual([null, g.id, null]);
    store.actions.setSocket(1, null);
    expect(store.state.value.sockets.gems).toEqual([null, null, null]);
    const sets = log.filter((e) => e.name === 'socket.set').map((e) => e.payload);
    expect(sets[1]).toEqual({ slot: 1, gemId: null, family: null, reward: [] });
  });

  it('rejects a second gem of a socketed family (same-family rule)', () => {
    const a = gemOf('ember');
    const b = gemOf('ember', 'common', 1);
    const { store } = makeStore(socketed([a], (s) => own(s, b)));
    const before = store.state.value;
    expect(() => store.actions.setSocket(2, b.id)).toThrow(ActionError);
    expect(store.state.value).toBe(before);
    // Replacing in the same slot is fine.
    store.actions.setSocket(0, b.id);
    expect(store.state.value.sockets.gems[0]).toBe(b.id);
  });

  it('rejects relics, unowned gems, closed and unknown sockets', () => {
    const g = gemOf('tide');
    const { store } = makeStore(
      socketed([], (s) => {
        own(s, relic);
        s.sockets.open = [true, false, true];
      }),
    );
    expect(() => store.actions.setSocket(0, relic.id)).toThrow(/relic/);
    expect(() => store.actions.setSocket(0, g.id)).toThrow(/not owned/);
    expect(() => store.actions.setSocket(0, 'nope')).toThrow(/unknown gem/);
    expect(() => store.actions.setSocket(1, g.id)).toThrow(/closed/);
    expect(() => store.actions.setSocket(3, g.id)).toThrow(/no socket/);
  });

  it('pays one Family-sealed pack one tier under the best Dust tier per family, once', () => {
    const a = gemOf('umbra');
    const b = gemOf('umbra', 'rare');
    const c = gemOf('verdant');
    const { store, log } = makeStore(
      socketed([], (s) => {
        for (const g of [a, b, c]) own(s, g);
        s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
      }),
    );
    const q0 = store.state.value.packQueue.length;
    store.actions.setSocket(0, a.id);
    store.actions.setSocket(0, null);
    store.actions.setSocket(2, a.id);
    store.actions.setSocket(2, b.id);
    store.actions.setSocket(1, c.id);
    const s = store.state.value;
    expect(s.sockets.rewarded).toEqual(['umbra', 'verdant']);
    expect(s.packQueue.length - q0).toBe(2);
    expect(s.packQueue.slice(q0)).toEqual([
      { tier: 'polished', seal: 'family', family: 'umbra', source: 'socket' },
      { tier: 'polished', seal: 'family', family: 'verdant', source: 'socket' },
    ]);
    const rewards = log
      .filter((e) => e.name === 'socket.set')
      .map((e) => (e.payload as { reward: unknown[] }).reward.length);
    expect(rewards).toEqual([1, 0, 0, 0, 1]);
    // Survives Refine: no second pay after a reset.
    expect(socketRewardPack(s, CONTENT, 'umbra').source).toBe('socket');
  });
});

describe('socket unlocks', () => {
  it('opens on depth record 30 and 130 and on 2 Refines, emitting socket.open once', () => {
    const at = (bestDepth: number, refines: number) => {
      const s = createInitialState({ now: T0, seed: 5 });
      s.records.bestDepth = bestDepth;
      s.refines = refines;
      const { store, log } = makeStore(s);
      store.actions.tick(1);
      store.actions.tick(1);
      const opened = log.filter((e) => e.name === 'socket.open').map((e) => e.payload);
      return { open: store.state.value.sockets.open, opened };
    };
    expect(at(29, 1)).toEqual({ open: [false, false, false], opened: [] });
    expect(at(30, 1)).toEqual({ open: [true, false, false], opened: [{ slot: 0 }] });
    expect(at(30, 2).open).toEqual([true, true, false]);
    expect(at(130, 0)).toEqual({ open: [true, false, true], opened: [{ slot: 0 }, { slot: 2 }] });
  });

  it('opens socket 2 on the second Refine itself', () => {
    const s = createInitialState({ now: T0, seed: 5 });
    s.refines = 1;
    for (const g of CONTENT.gems) if (g.family !== null) own(s, g, 5);
    const { store, log } = makeStore(s);
    store.actions.refine();
    expect(store.state.value.refines).toBe(2);
    expect(store.state.value.sockets.open[1]).toBe(true);
    expect(log.some((e) => e.name === 'socket.open')).toBe(true);
  });
});

describe('Next-up socket goal', () => {
  it('shows for an open empty socket only while a fitting gem is owned', () => {
    const e = gemOf('ember');
    const s = socketed([e]);
    expect(emptySocketGoal(s, CONTENT)).toEqual([]);
    own(s, gemOf('ember', 'common', 1));
    expect(emptySocketGoal(s, CONTENT)).toEqual([]);
    own(s, gemOf('tide'));
    expect(emptySocketGoal(s, CONTENT)[0]).toMatchObject({ kind: 'socket', reachable: true });
    s.sockets.open = [true, false, false];
    expect(emptySocketGoal(s, CONTENT)).toEqual([]);
  });
});

describe('empty sockets', () => {
  it('open empty sockets leave every modifier unchanged', () => {
    const closed = createInitialState({ now: T0, seed: 5 });
    const open = createInitialState({ now: T0, seed: 5 });
    open.sockets.open = [true, true, true];
    expect(computeMods(open, CONTENT)).toEqual(computeMods(closed, CONTENT));
  });

  it('a simulated run with sockets left empty has the same modifiers as closed sockets', () => {
    const r = simulate({
      content: CONTENT,
      seed: 1,
      durationS: 3600,
      sampleEveryS: 3600,
      // The player that never sockets (the pre-T10 balance player).
      policy: createPlayerPolicy({ sockets: false }),
    });
    const s = r.finalState;
    expect(s.sockets.open[0]).toBe(true);
    expect(s.sockets.gems).toEqual([null, null, null]);
    const closed = { ...s, sockets: { ...s.sockets, open: [false, false, false] } };
    expect(computeMods(s, CONTENT)).toEqual(computeMods(closed, CONTENT));
  }, 30_000); // Simulated run: 5 s default timed out on CI with the 253-gem catalog (main ac297b0).
});
