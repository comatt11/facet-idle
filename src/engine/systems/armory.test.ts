import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId } from '@facet/content';
import { CONTENT, EMPLACEMENT_TYPES, MARK_COSTS, PACK_TIERS } from '@facet/content';
import { ActionError } from '../errors';
import { computeMods } from '../mods';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import { markBehaviours, markCost, markOf, markScale } from './armory';
import { hardpointStrengths, tickBattery } from './emplacements';
import { bestDustTier, geodePack, geodeTier, traitDamageMult, traitDef } from './lode';
import type { SystemContext } from './types';

const T0 = 1_700_000_000_000;
const MARKS = [1, 2, 3, 4, 5] as const;
type Ring = (EmplacementTypeId | null)[];

function ringState(
  loadout: Ring,
  marks: Partial<Record<EmplacementTypeId, number>> = {},
  patch: (s: GameState) => void = () => {},
): GameState {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  const l = [...loadout];
  while (l.length < 6) l.push(null);
  s.emplacements = { loadout: l, unlocked: [...EMPLACEMENT_TYPES] };
  s.armory = { marks: { ...s.armory.marks, ...marks } };
  patch(s);
  return s;
}

const dmg = (
  loadout: Ring,
  marks: Partial<Record<EmplacementTypeId, number>> = {},
  patch?: (s: GameState) => void,
) => computeMods(ringState(loadout, marks, patch), CONTENT).damage;

const scale = (type: EmplacementTypeId, mark: number) =>
  1 + CONTENT.emplacements.find((e) => e.id === type)!.marks.perMark * (mark - 1);

describe('Mark scale and costs', () => {
  it('Mark I is x1, Mark V is 1 + 4 steps; costs follow MARK_COSTS', () => {
    const def = CONTENT.emplacements[0]!;
    expect(markScale(def, 1)).toBe(1);
    expect(markScale(def, 5)).toBeCloseTo(1 + 4 * def.marks.perMark, 12);
    expect([1, 2, 3, 4, 5, 6].map(markCost)).toEqual([null, ...MARK_COSTS.slice(2), null]);
  });

  it('no behaviour is on at Mark I or II', () => {
    for (const t of EMPLACEMENT_TYPES)
      for (const m of [1, 2])
        expect(markBehaviours(t, m)).toEqual({
          lancerPierce: false,
          lancerColossus: false,
          gatlingKeep: 0,
          mortarChip: 0,
          geodeBestTier: false,
          geodeSealed: false,
          resonatorFar: 0,
          resonatorNoCopyPenalty: false,
        });
  });
});

describe('Mark I ring matches schema 3', () => {
  it('a mixed ring at Mark I gives the Y1 numbers (Prospector gains Geode +2 only)', () => {
    const s = ringState(
      ['lancer', 'resonator', 'mortar', 'gatling', 'prospector', 'lancer'],
      {},
      (x) => {
        x.run.battery.gatlingRampS = 4;
      },
    );
    const d = computeMods(s, CONTENT).damage;
    // Lancer slot 0 boosted (x1.5), Lancer slot 5 second copy 0.7; Mortar slot 2 boosted.
    const lancerK = 1.5 + 0.7;
    const gatling = 1 + 0.4;
    expect(d.mult).toBeCloseTo((1 + 0.2 * lancerK) * gatling, 9);
    expect(d.bossMult).toBeCloseTo(1 + 2 * lancerK, 9);
    expect(d.lowHpBelow).toBe(0.25);
    expect(d.lowHpMult).toBeCloseTo(1 + 0.5 * 1.5, 9);
    expect(d.shardMult).toBeCloseTo(2, 9);
    expect(d.traitWeightBonus).toEqual({ rich: 0.05, shardbearing: 0.05, geode: 0.02 });
    expect(d.armorPierce).toBe(0);
    expect(d.nextLodeChip).toBe(0);
    expect(d.geodeBestTier).toBe(false);
    expect(d.geodeSealed).toBe(false);
    expect(d.colossusBossMult).toBe(false);
  });
});

describe('per type per Mark', () => {
  it.each(MARKS)('Lancer Mark %i', (mark) => {
    const k = scale('lancer', mark);
    const d = dmg(['lancer'], { lancer: mark });
    expect(d.mult).toBeCloseTo(1 + 0.2 * k, 9);
    expect(d.bossMult).toBeCloseTo(1 + 2 * k, 9);
    // III: its damage share ignores Armored.
    expect(d.armorPierce).toBeCloseTo(mark >= 3 ? 1 - 1 / (1 + 0.2 * k) : 0, 9);
    // V: the boss multiplier reaches the Colossus.
    expect(d.colossusBossMult).toBe(mark >= 5);
  });

  it('Lancer III pierce counts the boss multiplier during a fight and lifts Armored damage', () => {
    const s = ringState(['lancer'], { lancer: 3 }, (x) => {
      x.run.lode.boss = { timeLeftS: 30, durationS: 30, weakInS: 3 } as never;
    });
    const m = computeMods(s, CONTENT);
    const k = scale('lancer', 3);
    expect(m.damage.armorPierce).toBeCloseTo(1 - 1 / ((1 + 0.2 * k) * (1 + 2 * k)), 9);
    const armored = traitDef(CONTENT, 'armored');
    const m1 = computeMods(ringState(['lancer'], { lancer: 1 }), CONTENT);
    expect(traitDamageMult(armored, m)).toBeGreaterThan(traitDamageMult(armored, m1));
  });

  it.each(MARKS)('Gatling Mark %i', (mark) => {
    const k = scale('gatling', mark);
    const speed = mark >= 5 ? 2 : 1;
    const d = dmg(['gatling'], { gatling: mark }, (s) => (s.run.battery.gatlingRampS = 3));
    expect(d.mult).toBeCloseTo(1 + Math.min(k, 3 * 0.1 * speed), 9);
    const capped = dmg(['gatling'], { gatling: mark }, (s) => (s.run.battery.gatlingRampS = 1e3));
    expect(capped.mult).toBeCloseTo(1 + k, 9);
    // III keeps half the ramp through a break.
    const s = ringState(['gatling'], { gatling: mark }, (x) => {
      x.run.battery.gatlingRampS = 6;
      x.run.battery.gatlingLode = x.stats.lodesBroken - 1;
    });
    tickBattery(s, 0.5, ctxFor(s));
    expect(s.run.battery.gatlingRampS).toBeCloseTo((mark >= 3 ? 3 : 0) + 0.5, 9);
  });

  it.each(MARKS)('Mortar Mark %i', (mark) => {
    const d = dmg(['mortar'], { mortar: mark });
    expect(d.overkillCarry).toBe(true);
    expect(d.lowHpMult).toBeCloseTo(1 + 0.5 * scale('mortar', mark), 9);
    expect(d.lowHpBelow).toBe(mark >= 3 ? 0.35 : 0.25);
    expect(d.nextLodeChip).toBe(mark >= 5 ? 0.1 : 0);
    expect(d.mult).toBe(1);
  });

  it.each(MARKS)('Prospector Mark %i', (mark) => {
    const k = scale('prospector', mark);
    const s = ringState(['prospector'], { prospector: mark }, (x) => {
      x.run.unlockedTiers = [...PACK_TIERS.slice(0, 3)];
    });
    const m = computeMods(s, CONTENT);
    const d = m.damage;
    expect(d.shardMult).toBeCloseTo(1 + k, 9);
    expect(d.traitWeightBonus.rich).toBeCloseTo(0.05 * k, 9);
    expect(d.traitWeightBonus.shardbearing).toBeCloseTo(0.05 * k, 9);
    expect(d.traitWeightBonus.geode).toBeCloseTo(0.02 * k, 9);
    expect(d.mult).toBe(1);
    // III: Geode packs at the best unlocked tier; V: sealed.
    const pack = geodePack(s, CONTENT, m);
    expect(pack.tier).toBe(mark >= 3 ? bestDustTier(s, CONTENT) : geodeTier(s, CONTENT));
    expect(bestDustTier(s, CONTENT)).not.toBe(geodeTier(s, CONTENT));
    if (mark >= 5) expect(pack.seal).not.toBeNull();
    else expect(pack.seal).toBeNull();
  });

  it.each(MARKS)('Resonator Mark %i', (mark) => {
    const k = scale('resonator', mark);
    // Slot 0 Resonator; Lancers at 1 (neighbour, 1st copy), 2 (two away, 2nd copy), 3 (three away).
    const s = ringState(['resonator', 'lancer', 'lancer', 'lancer'], { resonator: mark });
    const { strength, boostedBy } = hardpointStrengths(s, CONTENT);
    const near = 1 + 0.5 * k;
    const far = mark >= 3 ? 1 + 0.5 * k * 0.5 : 1;
    const second = mark >= 5 ? 1 : 0.7; // V lifts boosted copies to 1
    expect(strength[1]).toBeCloseTo(1 * near, 9);
    expect(strength[2]).toBeCloseTo(second * far, 9);
    expect(strength[3]).toBeCloseTo(0.5, 9);
    expect(boostedBy[2]).toEqual(mark >= 3 ? [0] : []);
    // Slot 5 (neighbour, empty) and slot 4 (two away, empty) stay 0.
    expect(strength[4]).toBe(0);
    expect(strength[5]).toBe(0);
  });

  it.each(MARKS)('Prism Lance Mark %i', (mark) => {
    const k = scale('prism-lance', mark);
    const maxStacks = mark >= 5 ? 40 : 25;
    const stackS = mark >= 3 ? 20 : 10;
    const patch = (s: GameState) => {
      s.run.upgrades['crit-cores'] = 5; // 15% crit at x4
      s.run.battery.lanceStacks = 100;
    };
    const d = dmg(['prism-lance'], { 'prism-lance': mark }, patch);
    const c = 0.15;
    const base = 1 - c + c * 4;
    expect(d.mult).toBeCloseTo((base + c * maxStacks * 0.02 * k) / base, 9);
    // Stacks settle at min(cap, crit rate x duration); a long tick at a high crit rate hits the cap.
    const s = ringState(['prism-lance'], { 'prism-lance': mark }, (x) => {
      x.run.upgrades['crit-cores'] = 10;
      x.run.upgrades['deeper-shafts'] = 40;
      x.run.upgrades['twin-barrels'] = 1;
    });
    for (let i = 0; i < 200; i++) tickBattery(s, 1, ctxFor(s));
    expect(s.run.battery.lanceStacks).toBeLessThanOrEqual(maxStacks + 1e-9);
    expect(s.run.battery.lanceStacks).toBeGreaterThan(maxStacks - 0.1);
    expect(s.run.battery.lanceLeftS).toBe(stackS);
  });
});

function ctxFor(s: GameState): SystemContext {
  return { content: CONTENT, mods: computeMods(s, CONTENT) } as SystemContext;
}

describe('buyMark', () => {
  function storeWith(patch: (s: GameState) => void) {
    const s = ringState([], {}, patch);
    const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
    const bought: unknown[] = [];
    const granted: unknown[] = [];
    store.events.on('mark.bought', (p) => bought.push(p));
    store.events.on('pack.granted', (p) => granted.push(p));
    return { store, bought, granted };
  }

  it('pays Shards, counts stats, emits mark.bought; III pays a sealed pack and V a Key, once', () => {
    const total = MARK_COSTS.reduce((a, b) => a + b, 0);
    const { store, bought, granted } = storeWith((s) => {
      s.currencies.shards = total + 7;
      s.currencies.keys = 0;
    });
    const queue0 = store.state.value.packQueue.length;
    for (let m = 2; m <= 5; m++) store.actions.buyMark('mortar');
    const s = store.state.value;
    expect(s.currencies.shards).toBe(7);
    expect(markOf(s, 'mortar')).toBe(5);
    expect(s.stats.marksBought).toBe(4);
    expect(s.currencies.keys).toBe(1);
    expect(s.packQueue.length).toBe(queue0 + 1);
    const pack = s.packQueue[s.packQueue.length - 1]!;
    expect(pack.source).toBe('armory');
    expect(pack.seal).not.toBeNull();
    expect(pack.tier).toBe(bestDustTier(s, CONTENT));
    expect(granted).toEqual([{ packs: [pack] }]);
    expect(bought.map((b) => (b as { mark: number }).mark)).toEqual([2, 3, 4, 5]);
    expect(bought[0]).toEqual({ type: 'mortar', mark: 2, reward: { packs: [], keys: 0 } });
    expect(bought[1]).toEqual({ type: 'mortar', mark: 3, reward: { packs: [pack], keys: 0 } });
    expect(bought[3]).toEqual({ type: 'mortar', mark: 5, reward: { packs: [], keys: 1 } });
    expect(store.derived.armory.value.totalMarks).toBe(4);
    // Past Mark V: nothing more.
    expect(() => store.actions.buyMark('mortar')).toThrow(ActionError);
    expect(store.state.value.currencies.keys).toBe(1);
  });

  it('refuses short Shards, locked and unknown types without changing state', () => {
    const { store, bought } = storeWith((s) => {
      s.currencies.shards = MARK_COSTS[2]! - 1;
      s.emplacements = { ...s.emplacements, unlocked: ['lancer'] };
    });
    const before = store.state.value;
    expect(() => store.actions.buyMark('lancer')).toThrow(new RegExp(String(MARK_COSTS[2])));
    expect(() => store.actions.buyMark('resonator')).toThrow(/not unlocked/);
    expect(() => store.actions.buyMark('nope' as EmplacementTypeId)).toThrow(/unknown/);
    expect(store.state.value).toBe(before);
    expect(bought).toEqual([]);
  });

  it('Marks survive Refine; the rewards do not pay again', () => {
    const { store } = storeWith((s) => {
      s.currencies.shards = MARK_COSTS[2]! + MARK_COSTS[3]!;
      for (const g of CONTENT.gems)
        s.collection[g.id] = { stars: 5, overflow: 0, firstFound: 0, seen: true, radiant: false };
    });
    store.actions.buyMark('lancer');
    store.actions.buyMark('lancer');
    const armoryPacks = () =>
      store.state.value.packQueue.filter((p) => p.source === 'armory').length;
    expect(armoryPacks()).toBe(1);
    const refines = store.state.value.refines;
    store.actions.refine();
    expect(store.state.value.refines).toBe(refines + 1);
    expect(markOf(store.state.value, 'lancer')).toBe(3);
    expect(store.state.value.stats.marksBought).toBe(2);
    expect(store.derived.armory.value.types.find((t) => t.id === 'lancer')?.nextCost).toBe(
      MARK_COSTS[4],
    );
  });
});
