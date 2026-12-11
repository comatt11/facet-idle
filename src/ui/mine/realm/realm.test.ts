import { describe, expect, it } from 'vitest';
import { CONTENT, LODE_TRAITS_DEF, REALM_RULES, REALMS, SIGIL_STRENGTH } from '@facet/content';
import { createStore, fixtureRealmContent, realmFixtureState } from '@facet/engine';
import { storeLodeSource } from '../lode-source';
import { createMockLode } from '../mock-lode';
import {
  backdropLevel,
  REALM_LOOKS,
  REALM_RULE,
  realmLabParams,
  realmOfFamily,
  ruleChips,
  RULE_REALM,
  seedGrowth,
} from './look';
import { createRuleFx, POOL } from './rule-fx';
import {
  createLabRealmSource,
  NO_RULES,
  realmActive,
  storeRealmSource,
  type RealmMineFrame,
} from './source';

const frame = (o: Partial<RealmMineFrame> = {}): RealmMineFrame => ({
  realm: 'fire',
  realmLayer: true,
  strengths: { ...NO_RULES, burn: 1 },
  burnStacks: 0,
  carry: 0,
  maxHp: 100,
  seeds: [],
  frozenS: 0,
  bossFighting: false,
  chevrons: [0, 0, 0, 0, 0, 0],
  ...o,
});

/** A canvas context that accepts every call (counts fills). */
function fakeCtx(): CanvasRenderingContext2D & { fills: number } {
  const grad = { addColorStop() {} };
  const ctx = {
    fills: 0,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    arc() {},
    stroke() {},
    fillRect() {
      ctx.fills++;
    },
    rect() {
      ctx.fills++;
    },
    fill() {},
    createRadialGradient: () => grad,
  };
  return ctx as unknown as CanvasRenderingContext2D & { fills: number };
}

describe('realm looks', () => {
  it('every realm has a look and a rule; rules map back to realms', () => {
    for (const r of REALMS) {
      expect(REALM_LOOKS[r].fx.length).toBeGreaterThanOrEqual(3);
      expect(RULE_REALM[REALM_RULE[r]]).toBe(r);
    }
    expect(REALM_RULE.metal).toBe('temper');
    expect(realmOfFamily('blaze')).toBe('fire');
    expect(realmOfFamily('ember')).toBeNull();
  });
  it('backdrop: full in a realm layer, a tint in surface layers, none on the surface', () => {
    expect(backdropLevel('ice', true)).toBe(1);
    expect(backdropLevel('ice', false)).toBeGreaterThan(0);
    expect(backdropLevel('ice', false)).toBeLessThan(0.5);
    expect(backdropLevel(null, false)).toBe(0);
  });
  it('rule chips: realm rule first with its live value, Sigils after at their strength', () => {
    const chips = ruleChips({
      strengths: { ...NO_RULES, erosion: 1, burn: SIGIL_STRENGTH, temper: SIGIL_STRENGTH },
      burnStacks: 12.4,
      carryFrac: 0,
      frozenS: 0,
    });
    expect(chips.map((c) => c.rule)).toEqual(['erosion', 'burn', 'temper']);
    expect(chips[0]).toMatchObject({ text: 'Erosion -1%/s', sigil: false });
    expect(chips[1]!.text).toBe('Burn x12');
    expect(chips[2]).toMatchObject({ text: 'Temper x1.25', sigil: true });
    const frozen = ruleChips({
      strengths: { ...NO_RULES, freeze: 1, flow: SIGIL_STRENGTH },
      burnStacks: 0,
      carryFrac: 0.234,
      frozenS: 1.26,
    });
    expect(frozen.map((c) => c.text)).toEqual(['Frozen 1.3s', 'Flow +23%']);
    expect(ruleChips({ strengths: NO_RULES, burnStacks: 0, carryFrac: 0, frozenS: 0 })).toEqual([]);
  });
  it('Seeds grow over 10 min', () => {
    expect(seedGrowth(600)).toBe(0);
    expect(seedGrowth(300)).toBeCloseTo(0.5);
    expect(seedGrowth(0)).toBe(1);
  });
  it('lab params need ?debug&lab=mine and a realm or Sigils', () => {
    expect(realmLabParams('?lab=mine&realm=fire')).toBeNull();
    expect(realmLabParams('?debug&lab=mine')).toBeNull();
    expect(realmLabParams('?debug&lab=mine&realm=lava')).toBeNull();
    expect(realmLabParams('?debug&lab=mine&realm=ice&boss=1')).toMatchObject({
      realm: 'ice',
      sigils: [],
      seeds: [],
      stacks: null,
      surfaceLayer: false,
    });
    expect(realmLabParams('?debug&lab=mine&realm=nature')!.seeds.length).toBeGreaterThan(0);
    expect(
      realmLabParams('?debug&lab=mine&sigils=fire,bogus,sand&seeds=0,30&stacks=40&layer=0'),
    ).toEqual({
      realm: null,
      sigils: ['fire', 'sand'],
      seeds: [0, 30],
      stacks: 40,
      surfaceLayer: true,
    });
  });
});

describe('realm rule FX', () => {
  it('stays inside the pool with every rule at full strength for a long run', () => {
    const fx = createRuleFx(mulberry(7));
    const all = Object.fromEntries(REALM_RULES.map((r) => [r, 1])) as typeof NO_RULES;
    fx.setFrame(
      frame({
        strengths: all,
        burnStacks: 500,
        bossFighting: true,
        frozenS: 1,
        chevrons: [4, 4, 4, 4, 4, 4],
      }),
    );
    const ctx = fakeCtx();
    for (let i = 0; i < 600; i++) {
      if (i % 30 === 0) fx.carry(1);
      if (i % 50 === 0) fx.seed(-140, -60);
      fx.draw(ctx, 1 / 60);
      expect(fx.live()).toBeLessThanOrEqual(POOL);
    }
    expect(fx.live()).toBeGreaterThan(40);
    expect(ctx.fills).toBeGreaterThan(1000);
  });
  it('a Sigil draws a fraction of the realm rule', () => {
    const run = (s: number) => {
      const fx = createRuleFx(mulberry(3));
      fx.setFrame(frame({ strengths: { ...NO_RULES, erosion: s } }));
      const ctx = fakeCtx();
      for (let i = 0; i < 60; i++) fx.draw(ctx, 1 / 60);
      return fx.live();
    };
    expect(run(SIGIL_STRENGTH)).toBeLessThan(run(1) * 0.5);
    expect(run(SIGIL_STRENGTH)).toBeGreaterThan(0);
  });
  it('long frames shed particles', () => {
    const run = (dt: number) => {
      const fx = createRuleFx(mulberry(5));
      fx.setFrame(frame({ strengths: { ...NO_RULES, erosion: 1 } }));
      const ctx = fakeCtx();
      for (let k = 0; k < 2 / dt; k++) fx.draw(ctx, dt);
      return fx.live();
    };
    // Same 2 s of time: at 25 fps the trickle runs at well under the 60 fps density.
    expect(run(0.04)).toBeLessThan(run(1 / 60) * 0.6);
  });
  it('nothing in play, nothing drawn', () => {
    const fx = createRuleFx(mulberry(1));
    fx.setFrame(frame({ realm: null, strengths: NO_RULES }));
    const ctx = fakeCtx();
    for (let i = 0; i < 30; i++) fx.draw(ctx, 1 / 60);
    expect(fx.live()).toBe(0);
    expect(ctx.fills).toBe(0);
    expect(realmActive(frame({ realm: null, strengths: NO_RULES }))).toBe(false);
    expect(
      realmActive(frame({ realm: null, strengths: { ...NO_RULES, flow: SIGIL_STRENGTH } })),
    ).toBe(true);
  });
});

describe('realm lab source', () => {
  it('Growth plants Seeds on breaks; collect takes only the ripe ones; Sigils at 25%', () => {
    const lode = createMockLode({ depth: 5, breakS: 1, traits: LODE_TRAITS_DEF, family: 'bloom' });
    const src = createLabRealmSource(
      { realm: 'nature', sigils: ['fire'], seeds: [0, 100], stacks: null, surfaceLayer: false },
      lode,
    );
    const f0 = src.frame.value;
    expect(f0.strengths.growth).toBe(1);
    expect(f0.strengths.burn).toBe(SIGIL_STRENGTH);
    expect(f0.realmLayer).toBe(true);
    expect(lode.view.value.realmLayer).toBe(true);
    let planted = 0;
    src.events.on('seed.planted', () => planted++);
    let breaks = 0;
    lode.events.on('lode.break', () => breaks++);
    for (let i = 0; i < 60 && breaks < 4; i++) lode.step(0.25);
    expect(breaks).toBeGreaterThanOrEqual(4);
    expect(planted).toBe(Math.floor(breaks / 2));
    expect(src.frame.value.seeds).toHaveLength(2 + planted);
    src.collectSeeds();
    expect(src.frame.value.seeds.every((s) => s.ripensInS > 0)).toBe(true);
    src.step(1);
    expect(src.frame.value.burnStacks).toBeGreaterThan(0);
    src.destroy();
    lode.destroy();
  });
});

describe('store realm source', () => {
  it('reads the attuned realm, rule strengths, Seeds and chevrons from the store', () => {
    const content = fixtureRealmContent(CONTENT);
    const initial = realmFixtureState(content, { state: 'sand', sigils: ['fire'], seeds: [0, 40] });
    const store = createStore({ content, initial, now: () => 0 });
    const src = storeRealmSource(store, storeLodeSource(store));
    const f = src.frame.value;
    expect(f.realm).toBe('sand');
    expect(f.strengths.erosion).toBe(1);
    expect(f.strengths.burn).toBe(SIGIL_STRENGTH);
    expect(f.seeds).toHaveLength(2);
    // No Temper in play: the ring is not read.
    expect(f.chevrons).toEqual([]);
    expect(realmActive(f)).toBe(true);
    const metal = createStore({
      content,
      initial: realmFixtureState(content, { state: 'metal' }),
      now: () => 0,
    });
    expect(storeRealmSource(metal, storeLodeSource(metal)).frame.value.chevrons).toHaveLength(6);
  });
  it('a fresh save draws nothing', () => {
    const store = createStore({
      content: CONTENT,
      initial: realmFixtureState(CONTENT, { state: 'locked' }),
      now: () => 0,
    });
    expect(realmActive(storeRealmSource(store, storeLodeSource(store)).frame.value)).toBe(false);
  });
});

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
