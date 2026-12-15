/**
 * Elemental Realms contract (E0, schema 5): stubs, the realm view, rule
 * strengths, the drop pool, surface-only sets, the rule fields of Mods.damage
 * the lode system applies, the lodeBroken hook and the fixtures. E1-E3 add their
 * own tests next to their files.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { RealmId } from '@facet/content';
import {
  CONTENT,
  ELEMENTAL_FAMILIES,
  isElementalFamily,
  LODE_TUNING,
  REALM_FAMILIES,
  REALMS,
  SIGIL_STRENGTH,
  SURFACE_FAMILIES,
} from '@facet/content';
import type { DamageMods } from './economy';
import { completedSets, computeBaseMods } from './economy';
import {
  ActionError,
  createInitialState,
  createStore,
  EVENT_NAMES,
  fixtureLode,
  fixtureRealmContent,
  inPlayFamilies,
  REALM_FIXTURE_STATES,
  realmFixtureState,
  isSurfaceSet,
  SCHEMA_VERSION,
} from './index';
import { createRng } from './rng';
import { rollPack } from './packs';
import type { EngineSystem } from './systems';
import { SYSTEMS } from './systems';
import { bossHp } from './systems/lode';
import { realmRulesSystem } from './systems/realm-rules';
import type { LodeBreak } from './systems/types';
import type { GameState } from './types';

const T0 = 1_765_000_000_000;
const RC = fixtureRealmContent(CONTENT);

const REAL: Partial<EngineSystem>[] = SYSTEMS.map((sys) => ({ ...sys }));
afterEach(() => {
  SYSTEMS.forEach((sys, i) => {
    for (const k of ['mods', 'tick', 'lodeBroken', 'attune'] as const)
      delete (sys as Partial<EngineSystem>)[k];
    Object.assign(sys, REAL[i]);
  });
});

/** Stand-in for E3's mods hook. */
const withDamage = (d: Partial<DamageMods>) =>
  Object.assign(realmRulesSystem, {
    mods: (_s: Readonly<GameState>, _c: unknown, m: { damage: DamageMods }) => {
      Object.assign(m.damage, d);
    },
  });

const store = (s: GameState, content = CONTENT) =>
  createStore({ content, initial: s, now: () => T0 });

describe('schema 5 state and stubs', () => {
  it('a fresh save is on the surface with nothing unlocked', () => {
    const s = createInitialState({ now: T0 });
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(8);
    expect(s.realm).toMatchObject({ current: null, attunes: 0, essence: 0, unlocked: false });
    expect(s.run.rules).toEqual({ burnStacks: 0, burnDps: 0, carry: 0 });
    expect(s.pity.elemental).toBe(0);
    expect(s.settings.automation).toMatchObject({ autoRefine: true, autoRefineAt: 5 });
  });

  it('attune rejects an unknown realm (attune and buyEssencePerk: E2, systems/realm.test.ts)', () => {
    const st = store(realmFixtureState(RC, { state: 'ready' }), RC);
    expect(() => st.actions.attune('lava' as RealmId)).toThrow(ActionError);
  });

  it('declares the realm events', () => {
    for (const e of [
      'attune.start',
      'attune.done',
      'sigil.earned',
      'seed.planted',
      'seed.ripe',
      'essence.perk',
    ])
      expect(EVENT_NAMES).toContain(e);
  });

  it('registers realm and realm-rules before emplacements and lode', () => {
    const ids = SYSTEMS.map((x) => x.id);
    expect(ids.indexOf('realm')).toBeLessThan(ids.indexOf('emplacements'));
    expect(ids.indexOf('realm-rules')).toBeLessThan(ids.indexOf('emplacements'));
  });
});

describe('content', () => {
  it('six realms, each with its fixed family, a surface pair and a rule', () => {
    expect(CONTENT.realms.map((r) => r.id)).toEqual([...REALMS]);
    for (const r of CONTENT.realms) expect(r.families).toEqual(REALM_FAMILIES[r.id]);
    expect(new Set(CONTENT.realms.map((r) => r.pairedFamily)).size).toBe(6);
    expect(new Set(CONTENT.realms.map((r) => r.rule)).size).toBe(6);
  });

  it('the launch catalog has the 720 elemental gems and 122 elemental sets (schema 8)', () => {
    expect(CONTENT.gems.filter((g) => isElementalFamily(g.family))).toHaveLength(720);
    expect(CONTENT.sets.filter((s) => !isSurfaceSet(s))).toHaveLength(122);
  });

  it('the fixture content keeps the real catalog once E1 has landed', () => {
    expect(RC.gems.filter((g) => isElementalFamily(g.family))).toHaveLength(720);
    expect(RC.gems).toHaveLength(CONTENT.gems.length);
    expect(RC.sets).toHaveLength(CONTENT.sets.length);
  });
});

describe('realm view', () => {
  it('fresh: locked, six empty gates, segment hidden', () => {
    const st = store(createInitialState({ now: T0 }));
    const v = st.derived.realm.value;
    expect(v).toMatchObject({
      current: null,
      unlocked: false,
      surfaceSets: 0,
      surfaceSetsNeeded: 20,
      segmentVisible: false,
      canAttune: false,
      essenceGain: 0,
    });
    expect(v.gates.map((g) => g.id)).toEqual([...REALMS]);
    expect(v.perks).toHaveLength(6);
  });

  it('ready fixture: all 20 surface sets, Attune open; elemental sets do not count', () => {
    const st = store(realmFixtureState(RC, { state: 'ready' }), RC);
    const v = st.derived.realm.value;
    expect(v).toMatchObject({ unlocked: true, surfaceSets: 20, segmentVisible: true });
    expect(v.canAttune).toBe(true);
    // Rainbow and Museum read the surface only, so placeholder elemental gems leave them complete.
    const done = completedSets(st.state.value, RC);
    expect(done.has('rainbow')).toBe(true);
    expect(done.has('museum')).toBe(true);
    expect(done.has('concord')).toBe(false);
  });

  it('near fixture: segment visible, not unlocked', () => {
    const v = store(realmFixtureState(RC, { state: 'near' }), RC).derived.realm.value;
    expect(v.segmentVisible).toBe(true);
    expect(v.unlocked).toBe(false);
    expect(v.surfaceSets).toBeLessThan(20);
  });

  it.each(REALMS)('attuned to %s: its rule at 1, its gate current, some family owned', (realm) => {
    const st = store(realmFixtureState(RC, { state: realm, sigils: [] }), RC);
    const v = st.derived.realm.value;
    const def = CONTENT.realms.find((r) => r.id === realm)!;
    expect(v.current).toBe(realm);
    expect(v.rules[def.rule]).toBe(1);
    const gate = v.gates.find((g) => g.id === realm)!;
    // Schema 8: a gate counts the realm's six families (120), 40% owned in the fixture.
    expect(gate).toMatchObject({ current: true, visited: true, total: 120, owned: 48 });
    expect(gate.families).toEqual(REALM_FAMILIES[realm]);
    expect(gate.spectrum).toBe(false);
    expect(v.cycleScore).toBeGreaterThan(0);
    // Schema 8 (R7): every layer of the realm Mine is a realm family.
    expect(st.derived.lode.value.realmLayer).toBe(true);
  });

  it('a Sigil runs its rule at SIGIL_STRENGTH elsewhere', () => {
    const s = realmFixtureState(RC, { state: 'fire', sigils: ['water', 'metal'] });
    const m = computeBaseMods(s, RC);
    expect(m.realm.current).toBe('fire');
    expect(m.realm.rules).toEqual({
      burn: 1,
      flow: SIGIL_STRENGTH,
      freeze: 0,
      growth: 0,
      erosion: 0,
      temper: SIGIL_STRENGTH,
    });
    expect(
      store(s, RC)
        .derived.realm.value.gates.filter((g) => g.sigil)
        .map((g) => g.id),
    ).toEqual(['water', 'metal']);
  });

  it('every fixture state builds', () => {
    for (const state of REALM_FIXTURE_STATES)
      expect(() => store(realmFixtureState(RC, { state }), RC).derived.realm.value).not.toThrow();
  });
});

describe('drop pool: realm switch', () => {
  const royal = RC.packs.find((p) => p.id === 'royal')!;
  const familiesFrom = (s: GameState, n: number) => {
    const m = computeBaseMods(s, RC);
    const rng = createRng(s.rng);
    const seen = new Set<string>();
    for (let i = 0; i < n; i++)
      for (const slot of rollPack(s, RC, m, royal, rng).slots)
        if (slot.gem.family) seen.add(slot.gem.family);
    return seen;
  };

  it('on the surface no elemental gem drops', () => {
    const s = realmFixtureState(RC, { state: 'ready' });
    expect(inPlayFamilies(s)).toEqual(SURFACE_FAMILIES);
    const seen = familiesFrom(s, 300);
    for (const f of ELEMENTAL_FAMILIES) expect(seen.has(f), f).toBe(false);
  });

  it("attuned, only that realm's six families join the pool", () => {
    const s = realmFixtureState(RC, { state: 'ice' });
    expect(inPlayFamilies(s)).toEqual([...SURFACE_FAMILIES, ...REALM_FAMILIES.ice]);
    const seen = familiesFrom(s, 300);
    expect(REALM_FAMILIES.ice.some((f) => seen.has(f))).toBe(true);
    for (const f of ELEMENTAL_FAMILIES.filter((x) => !REALM_FAMILIES.ice.includes(x)))
      expect(seen.has(f), f).toBe(false);
  });
});

describe('rule fields of Mods.damage (applied by the lode system)', () => {
  const bossState = () => {
    const s = createInitialState({ now: T0, seed: 3 });
    s.run.lode = fixtureLode({ depth: 10, trait: 'plain' });
    return s;
  };

  it('are neutral by default', () => {
    const d = computeBaseMods(createInitialState(), CONTENT).damage;
    expect(d).toMatchObject({
      bossHpMult: 1,
      weakTapPauseS: 0,
      armorShedS: 0,
      erosionPerS: 0,
      chevronRateMult: 1,
      chevronDamageMult: 1,
    });
  });

  it('bossHpMult scales a boss at fight start', () => {
    withDamage({ bossHpMult: 1.5 });
    const st = store(bossState());
    st.actions.challengeBoss();
    const lode = st.state.value.run.lode;
    expect(lode.boss).not.toBeNull();
    expect(lode.maxHp).toBeCloseTo(bossHp(10) * 1.5, 6);
  });

  it('weakTapPauseS: a weak-point tap pauses the boss timer', () => {
    withDamage({ weakTapPauseS: 3 });
    const s = bossState();
    s.run.mines = 0; // no turret damage, so the fight runs on
    const st = store(s);
    st.actions.challengeBoss();
    const fight = () => st.state.value.run.lode.boss!;
    st.actions.tick(LODE_TUNING.weakPointEveryS / 2 + 0.01);
    const before = fight().timeLeftS;
    expect(fight().weakPointLeftS).toBeGreaterThan(0);
    st.actions.tap({ weak: true });
    expect(fight().pausedS).toBe(3);
    st.actions.tick(2);
    expect(fight().timeLeftS).toBeCloseTo(before, 6);
    st.actions.tick(2);
    expect(fight().timeLeftS).toBeCloseTo(before - 1, 6);
  });

  it('erosionPerS: a lode loses that share of max HP per second', () => {
    withDamage({ erosionPerS: 0.01 });
    const s = createInitialState({ now: T0, seed: 3 });
    s.run.mines = 0;
    s.run.lode = fixtureLode({ depth: 5, trait: 'plain' });
    const st = store(s);
    const max = st.state.value.run.lode.maxHp;
    const hp0 = st.state.value.run.lode.hp;
    st.actions.tick(10);
    expect(st.state.value.run.lode.hp).toBeCloseTo(hp0 - max * 0.1, 4);
  });

  it('lodeBroken runs after an online break with the broken lode', () => {
    const seen: LodeBreak[] = [];
    Object.assign(realmRulesSystem, { lodeBroken: (_s: GameState, b: LodeBreak) => seen.push(b) });
    const s = createInitialState({ now: T0, seed: 3 });
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain', hpFraction: 0.001 });
    const st = store(s);
    st.actions.tap();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ depth: 3, boss: false, farming: false, realmLayer: false });
    expect(seen[0]!.overkill).toBeGreaterThanOrEqual(0);
  });
});
