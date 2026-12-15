/**
 * Realm rules (E3): each rule alone at full strength and as a Sigil at
 * SIGIL_STRENGTH, the socket boosts, paired mastery, Seeds and Flow's haul.
 */
import { describe, expect, it } from 'vitest';
import {
  CONTENT,
  LODE_TUNING,
  PAIRED_MASTERY_DAMAGE,
  REALM_FAMILIES,
  SIGIL_STRENGTH,
  pairedSurfaceFamily,
  type Content,
  type RealmId,
} from '@facet/content';
import { createStore, fixtureLode, fixtureRealmContent, realmFixtureState } from '../index';
import { computeMods } from '../mods';
import type { GameState } from '../types';
import { createEmitter } from '../events';
import { createRng } from '../rng';
import { burnDps, realmRulesSystem, RULE_TUNING, ruleBoosts } from './realm-rules';
import { layerFamily } from './lode';
import type { SystemContext } from './types';

const T0 = 1_765_000_000_000;
const RC = fixtureRealmContent(CONTENT);

/** Attuned to `realm` (or on the surface with null), with the given Sigils. */
const state = (realm: RealmId | null, sigils: RealmId[] = [], seeds?: number[]): GameState => {
  const s = realmFixtureState(RC, { state: realm ?? 'ready', sigils, ...(seeds ? { seeds } : {}) });
  s.lastSeen = T0;
  return s;
};
const store = (s: GameState, content: Content = RC) =>
  createStore({ content, initial: s, now: () => T0 });
const dmg = (s: GameState, content: Content = RC) => computeMods(s, content).damage;
const weight = (id: string) => RC.lodeTraits.find((t) => t.id === id)!.weight;

describe('rule mods', () => {
  it('the surface with no Sigils changes nothing', () => {
    const m = computeMods(state(null), RC);
    expect(m.damage).toMatchObject({
      bossHpMult: 1,
      weakTapPauseS: 0,
      armorShedS: 0,
      erosionPerS: 0,
      chevronRateMult: 1,
      chevronDamageMult: 1,
    });
    expect(Object.values(m.realm.ruleBoost).every((v) => v === 0)).toBe(true);
  });

  it('Burn: boss timer 5 s shorter; a Sigil takes 1.25 s', () => {
    const base = dmg(state(null)).bossTimeS;
    expect(dmg(state('fire')).bossTimeS).toBeCloseTo(base - 5, 9);
    expect(dmg(state('water', ['fire'])).bossTimeS).toBeCloseTo(base - 5 * SIGIL_STRENGTH, 9);
  });

  it('Freeze: weak taps pause, boss HP +50%, Brittle 3x; Sigil at 25%', () => {
    const base = dmg(state(null));
    const d = dmg(state('ice'));
    expect(d.weakTapPauseS).toBe(RULE_TUNING.freeze.pauseS);
    expect(d.bossHpMult).toBeCloseTo(1.5, 9);
    const brittle = (x: typeof d) => weight('brittle') + (x.traitWeightBonus.brittle ?? 0);
    expect(brittle(d)).toBeCloseTo(3 * brittle(base), 9);
    const sig = dmg(state('fire', ['ice']));
    expect(sig.weakTapPauseS).toBeCloseTo(RULE_TUNING.freeze.pauseS * SIGIL_STRENGTH, 9);
    expect(sig.bossHpMult).toBeCloseTo(1.125, 9);
    expect(brittle(sig)).toBeCloseTo(1.5 * brittle(base), 9);
  });

  it('Growth: Geode lodes 2x', () => {
    // Sockets may add Geode weight too; Growth adds the trait's own weight once more.
    const geode = (s: GameState) => dmg(s).traitWeightBonus.geode ?? 0;
    const base = geode(state(null));
    expect(geode(state('nature')) - base).toBeCloseTo(weight('geode'), 9);
    expect(geode(state('fire', ['nature'])) - base).toBeCloseTo(
      weight('geode') * SIGIL_STRENGTH,
      9,
    );
  });

  it('Erosion: 1% max HP per second, armour sheds at 10 s; Sigil 0.25% and 40 s', () => {
    expect(dmg(state('sand'))).toMatchObject({ erosionPerS: 0.01, armorShedS: 10 });
    const sig = dmg(state('fire', ['sand']));
    expect(sig.erosionPerS).toBeCloseTo(0.0025, 9);
    expect(sig.armorShedS).toBeCloseTo(40, 9);
  });

  it('Temper: chevrons 2x as fast, chevron damage 2x, boss HP +25%', () => {
    expect(dmg(state('metal'))).toMatchObject({
      chevronRateMult: 2,
      chevronDamageMult: 2,
      bossHpMult: 1.25,
    });
    const sig = dmg(state('fire', ['metal']));
    expect(sig.chevronRateMult).toBeCloseTo(1.25, 9);
    expect(sig.chevronDamageMult).toBeCloseTo(1.25, 9);
    expect(sig.bossHpMult).toBeCloseTo(1.0625, 9);
  });

  it('Freeze and Temper boss HP stack', () => {
    expect(dmg(state('ice', ['metal'])).bossHpMult).toBeCloseTo(1.5 * 1.0625, 9);
  });

  it("paired mastery: each realm family gains PAIRED_MASTERY_DAMAGE x its column's mastery", () => {
    const s = state('fire');
    const surface = dmg({ ...s, realm: { ...s.realm, current: null } }).mastery;
    expect(surface.ember).toBeGreaterThan(0);
    const attuned = dmg(s).mastery;
    for (const f of REALM_FAMILIES.fire) {
      const pair = pairedSurfaceFamily(f);
      expect(attuned[f]).toBeCloseTo(
        surface[f] + (PAIRED_MASTERY_DAMAGE / LODE_TUNING.masteryDamage) * surface[pair],
        9,
      );
    }
    // Other realms' families and the surface families are untouched.
    expect(attuned.geyser).toBe(surface.geyser);
    expect(attuned.ember).toBe(surface.ember);
  });
});

describe('socket boosts', () => {
  const kindle: Content = {
    ...RC,
    focusElements: [
      ...RC.focusElements.filter((e) => e.realm !== 'fire'),
      {
        family: 'blaze',
        realm: 'fire',
        name: 'Kindle',
        description: 'Burn damage +10% per point.',
        effect: { kind: 'burnDamage', perPoint: 0.1 },
      },
    ],
  };
  const socketed = () => {
    const s = state('fire');
    const gem = RC.gems.find((g) => g.family === 'blaze' && s.collection[g.id])!;
    s.sockets = { ...s.sockets, open: [true, ...s.sockets.open.slice(1)] };
    s.sockets.gems = [gem.id, ...s.sockets.gems.slice(1)];
    return s;
  };

  // Baseline without a Blaze socket element (E1's content ships a real Kindle).
  const bare: Content = {
    ...RC,
    focusElements: RC.focusElements.filter((e) => e.realm !== 'fire'),
  };

  it('Kindle fills ruleBoost.burn and raises Burn damage', () => {
    const s = socketed();
    expect(ruleBoosts(s, bare).burn).toBe(0);
    const b = ruleBoosts(s, kindle).burn;
    expect(b).toBeGreaterThan(0);
    const m0 = computeMods(s, bare);
    const m1 = computeMods(s, kindle);
    expect(burnDps(s, kindle, m1, 10) / burnDps(s, bare, m0, 10)).toBeCloseTo(1 + b, 6);
  });

  it('schema 8: a socketed gem of any Fire family gives Kindle', () => {
    const s = socketed();
    const steam = RC.gems.find((g) => g.family === 'steam')!;
    s.collection = {
      ...s.collection,
      [steam.id]: { stars: 0, overflow: 0, firstFound: T0, seen: true, radiant: false },
    };
    s.sockets.gems = [steam.id, ...s.sockets.gems.slice(1)];
    expect(ruleBoosts(s, bare).burn).toBe(0);
    expect(ruleBoosts(s, kindle).burn).toBeGreaterThan(0);
  });
});

describe('Burn', () => {
  it('stacks build while turrets hit, deal damage, and reset on a break', () => {
    const s = state('fire');
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain' });
    s.run.lode.maxHp = s.run.lode.hp = 1e300;
    const st = store(s);
    st.actions.tick(1);
    const r = st.state.value.run.rules;
    expect(r.burnStacks).toBeCloseTo(RULE_TUNING.burn.stacksPerS, 9);
    expect(r.burnDps).toBeGreaterThan(0);
    st.actions.tick(60);
    expect(st.state.value.run.rules.burnStacks).toBe(RULE_TUNING.burn.maxStacks);
  });

  it('a break resets the stacks', () => {
    const s = state('fire');
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain' });
    s.run.lode.maxHp = s.run.lode.hp = 1e300;
    const st = store(s);
    st.actions.tick(5);
    expect(st.state.value.run.rules.burnStacks).toBeGreaterThan(0);
    const next = { ...st.state.value };
    next.run = { ...next.run, lode: fixtureLode({ depth: 3, trait: 'plain', hpFraction: 1e-9 }) };
    const st2 = store(next);
    st2.actions.tap();
    expect(st2.state.value.run.rules.burnStacks).toBe(0);
  });

  it('no stacks on the surface', () => {
    const st = store(state(null));
    st.actions.tick(5);
    expect(st.state.value.run.rules).toMatchObject({ burnStacks: 0, burnDps: 0 });
  });
});

describe('Flow', () => {
  it('a break with overkill banks the carry; the next tick deals it', () => {
    const s = state('water');
    s.run.mines = 0;
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain', hpFraction: 1e-9 });
    const st = store(s);
    st.actions.tap();
    const carry = st.state.value.run.rules.carry;
    expect(carry).toBeGreaterThan(0);
    const hp = st.state.value.run.lode.hp;
    const broken = st.state.value.stats.lodesBroken;
    st.actions.tick(0.01);
    const v = st.state.value;
    // The carry either chipped the lode or broke it (and banked a smaller carry).
    expect(v.stats.lodesBroken > broken || v.run.lode.hp < hp).toBe(true);
  });

  it('no carry on the surface', () => {
    const s = state(null);
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain', hpFraction: 1e-9 });
    const st = store(s);
    st.actions.tap();
    expect(st.state.value.run.rules.carry).toBe(0);
  });

  it('Return Haul +50% while away', () => {
    const haul = (realm: RealmId | null) => {
      const s = state(realm);
      s.lastSeen = T0 - 8 * 3600_000;
      return store(s).actions.collectOffline(T0).haul.length;
    };
    const base = haul(null);
    expect(base).toBeGreaterThan(0);
    expect(haul('water')).toBe(base + Math.floor(base * RULE_TUNING.flow.haulBonus));
  });
});

describe('Growth', () => {
  /** Run only this system's lodeBroken hook for `n` breaks; returns Seeds planted. */
  const plant = (s: GameState, n: number, boss = false, farming = false, reset = true): number => {
    const ctx = {
      content: RC,
      events: createEmitter(),
      mods: computeMods(s, RC),
      withRng: (st: GameState, fn: (r: ReturnType<typeof createRng>) => unknown) => {
        const rng = createRng(st.rng);
        const out = fn(rng);
        st.rng = rng.state();
        return out;
      },
    } as unknown as SystemContext;
    let planted = 0;
    ctx.events.on('seed.planted', () => planted++);
    for (let i = 0; i < n; i++) {
      if (reset) s.realm.seeds = [];
      const info = {
        depth: 3,
        trait: 'plain' as const,
        boss,
        farming,
        realmLayer: false,
        overkill: 0,
      };
      realmRulesSystem.lodeBroken!(s, info, ctx);
    }
    return planted;
  };

  it('breaks plant Seeds at seedChance, bosses at bossSeedChance, farm lodes never', () => {
    const n = 4000;
    const lode = plant(state('nature'), n) / n;
    expect(lode).toBeGreaterThan(RULE_TUNING.growth.seedChance * 0.7);
    expect(lode).toBeLessThan(RULE_TUNING.growth.seedChance * 1.3);
    const boss = plant(state('nature'), n, true) / n;
    expect(boss).toBeGreaterThan(RULE_TUNING.growth.bossSeedChance * 0.9);
    expect(boss).toBeLessThan(RULE_TUNING.growth.bossSeedChance * 1.1);
    expect(plant(state('nature'), 200, false, true)).toBe(0);
  });

  it('a Sigil plants at 25%; the surface never', () => {
    const n = 8000;
    const sig = plant(state('fire', ['nature']), n) / n;
    const want = RULE_TUNING.growth.seedChance * SIGIL_STRENGTH;
    expect(sig).toBeGreaterThan(want * 0.7);
    expect(sig).toBeLessThan(want * 1.3);
    expect(plant(state(null), 500)).toBe(0);
  });

  it('stops at maxSeeds', () => {
    const s = state('nature', [], Array(RULE_TUNING.growth.maxSeeds).fill(600));
    expect(plant(s, 200, true, false, false)).toBe(0);
    expect(s.realm.seeds).toHaveLength(RULE_TUNING.growth.maxSeeds);
  });

  it('Seeds ripen on ticks and while away', () => {
    const s = state('nature', [], [5, 10_000]);
    s.run.mines = 0; // no breaks, so no new Seeds
    const st = store(s);
    st.actions.tick(6);
    expect(st.state.value.realm.seeds.slice(0, 2).map((x) => x.ripensInS)).toEqual([0, 10_000 - 6]);
    const away = { ...st.state.value, lastSeen: T0 - 3 * 3600_000 };
    const st2 = store(away);
    st2.actions.collectOffline(T0);
    expect(st2.state.value.realm.seeds.every((x) => x.ripensInS === 0)).toBe(true);
  });

  it("collectSeeds turns ripe Seeds into packs sealed to the layer's Nature family", () => {
    const st = store(state('nature', [], [0, 0, 100]));
    const queued = st.state.value.packQueue.length;
    const ripe: unknown[] = [];
    st.events.on('seed.ripe', (p) => ripe.push(p));
    st.actions.collectSeeds();
    const v = st.state.value;
    expect(v.realm.seeds).toEqual([{ ripensInS: 100 }]);
    expect(v.stats.seedsCollected).toBe(2);
    const added = v.packQueue.slice(queued);
    expect(added).toHaveLength(2);
    for (const p of added)
      expect(p).toMatchObject({
        seal: 'family',
        family: layerFamily(v.run.lode.depth, 'nature'),
        source: 'seed',
      });
    expect(ripe).toHaveLength(1);
    st.actions.collectSeeds();
    expect(st.state.value.stats.seedsCollected).toBe(2);
  });
});
