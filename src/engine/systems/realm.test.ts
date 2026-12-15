/**
 * Realm engine (E2): Attune, Essence, Essence perks, Sigils, cycle Prisms, the
 * realm card slot and Elemental tier, the 6-layer realm cycle and the realm boss.
 * Schema 8 (R7): every realm system reads the realm's six families.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RealmId } from '@facet/content';
import {
  CONTENT,
  ELEMENTAL_FAMILIES,
  ELEMENTAL_WEIGHT_MULT,
  LODE_TUNING,
  REALM_FAMILIES,
  SEAL_TUNING,
  realmOfFamily,
} from '@facet/content';
import {
  computeBaseMods,
  cyclePrismsForScore,
  collectionScore,
  guaranteedMinRarity,
  realmFamilyScore,
  refinePrisms,
  ruleStrengths,
  tiersMeetingUnlock,
} from '../economy';
import { computeMods } from '../mods';
import { rollPack } from '../packs';
import { fixtureLode } from '../phase1-fixtures';
import { fixtureRealmContent, realmFixtureState } from '../realm-fixtures';
import { createRng } from '../rng';
import { createInitialState } from '../state';
import { createStore } from '../store';
import { ActionError } from '../errors';
import { REALM_TUNING } from '../tuning';
import type { GameState } from '../types';
import { bossDurationS, bossPacks, layerFamily, lodeFamily } from './lode';
import { essenceForPrisms, essenceGainNow, planAttune } from './realm';

const T0 = 1_765_000_000_000;
const RC = fixtureRealmContent(CONTENT);
const store = (s: GameState, content = RC) => createStore({ content, initial: s, now: () => T0 });

/** A 20/20 save that has earned 60 Prisms from score (the surface ceiling). */
const ready = (): GameState => {
  const s = realmFixtureState(RC, { state: 'ready' });
  s.prismsEarnedFromScore = 60;
  return s;
};

const ctxFor = (s: GameState) =>
  ({ content: RC, mods: computeMods(s, RC) }) as unknown as Parameters<typeof planAttune>[2];

describe('planAttune', () => {
  it('is locked before every surface set is complete', () => {
    const s = realmFixtureState(RC, { state: 'near' });
    expect(() => planAttune(s, 'fire', ctxFor(s))).toThrow(ActionError);
    expect(() => store(s).actions.attune('fire')).toThrow(/Attune unlocks at 20 sets/);
  });

  it('first Attune pays floor(sqrt(surface Prisms / 12)): 2 at 60', () => {
    const s = ready();
    expect(planAttune(s, 'fire', ctxFor(s)).essence).toBe(2);
    expect(essenceForPrisms(50)).toBe(2);
    expect(essenceForPrisms(108)).toBe(3);
    expect(essenceForPrisms(192)).toBe(4);
  });

  it('first Attune is allowed with 0 Essence; later ones need at least 1', () => {
    const s = ready();
    s.prismsEarnedFromScore = 0;
    expect(planAttune(s, 'fire', ctxFor(s)).essence).toBe(0);
    const later = realmFixtureState(RC, { state: 'fire' });
    later.realm.cyclePrisms = 11;
    expect(() => planAttune(later, 'water', ctxFor(later))).toThrow(/no Essence/);
    later.realm.cyclePrisms = 12;
    expect(planAttune(later, 'water', ctxFor(later)).essence).toBe(1);
    // Re-entering the same realm is allowed too.
    expect(planAttune(later, 'fire', ctxFor(later)).essence).toBe(1);
  });

  it('unpaid Sigils add ESSENCE_PER_FIRST_SIGIL each', () => {
    const s = realmFixtureState(RC, { state: 'fire', sigils: ['water'] });
    s.realm.sigilsPaid = [];
    s.realm.cyclePrisms = 0;
    expect(essenceGainNow(s)).toBe(1);
    expect(planAttune(s, 'ice', ctxFor(s)).essence).toBe(1);
  });

  it('Standing Orders keeps only the automation Prism perks', () => {
    const s = ready();
    s.prismPerks = {
      foreman: 1,
      quartermaster: 1,
      'auto-challenge': 1,
      'deep-start': 2,
      'prism-light': 5,
    };
    expect(planAttune(s, 'fire', ctxFor(s)).keepPrismPerks).toEqual({});
    s.realm.perks = ['standing-orders'];
    expect(planAttune(s, 'fire', ctxFor(s)).keepPrismPerks).toEqual({
      foreman: 1,
      quartermaster: 1,
      'auto-challenge': 1,
      'deep-start': 2,
    });
  });
});

describe('attune action', () => {
  it('resets run, Prisms and Prism perks; keeps the collection; grants Essence and an Elemental pack', () => {
    const s = ready();
    s.currencies.prisms = 40;
    s.currencies.keys = 3;
    s.prismPerks = { 'prism-light': 4 };
    s.run.mines = 50;
    const owned = Object.keys(s.collection).length;
    const st = store(s);
    const events: string[] = [];
    st.events.on('attune.start', () => events.push('start'));
    st.events.on('attune.done', () => events.push('done'));
    const r = st.actions.attune('fire');
    const after = st.state.value;
    expect(events).toEqual(['start', 'done']);
    expect(r).toMatchObject({
      realm: 'fire',
      from: null,
      essence: 2,
      prismsReset: 40,
      firstVisit: true,
    });
    expect(after.realm).toMatchObject({
      current: 'fire',
      attunes: 1,
      essence: 2,
      essenceEarned: 2,
      visited: ['fire'],
      cyclePrisms: 0,
      cycleRefines: 0,
    });
    // Cycle score counts only the realm family: the base is its score at the Attune.
    expect(after.realm.cycleScoreBase).toBeCloseTo(realmFamilyScore(after, RC), 6);
    expect(after.currencies).toMatchObject({ prisms: 0, dust: 0, keys: 3 });
    expect(after.prismPerks).toEqual({});
    expect(after.run.mines).toBe(1);
    expect(Object.keys(after.collection)).toHaveLength(owned);
    expect(r.packs).toEqual([{ tier: 'elemental', seal: null, family: null, source: 'attune' }]);
    expect(after.packQueue.some((q) => q.tier === 'elemental' && q.source === 'attune')).toBe(true);
  });

  it('the Attune pack is queued first, ahead of kept Key packs', () => {
    const s = ready();
    s.packQueue = [{ tier: 'relic', seal: null, family: null, source: 'bought' }];
    const st = store(s);
    st.actions.attune('fire');
    expect(st.state.value.packQueue[0]).toMatchObject({ tier: 'elemental', source: 'attune' });
  });

  it('the Elemental pack from the Attune is all realm families', () => {
    const st = store(ready());
    st.actions.attune('ice');
    const i = st.state.value.packQueue.findIndex((q) => q.tier === 'elemental');
    const res = st.actions.openPack(i);
    expect(res.cards.length).toBeGreaterThanOrEqual(5);
    for (const c of res.cards)
      expect(realmOfFamily(RC.gems.find((g) => g.id === c.gemId)!.family)).toBe('ice');
    expect(st.state.value.stats.elementalPacksOpened).toBe(1);
  });

  it('Head of the Line grants the realm commons (six families) on a first visit only', () => {
    const s = ready();
    s.realm.perks = ['head-of-the-line'];
    s.realm.essence = 0;
    const st = store(s);
    st.actions.attune('nature');
    const commons = RC.gems.filter(
      (g) => realmOfFamily(g.family) === 'nature' && g.rarity === 'common',
    );
    expect(commons).toHaveLength(36);
    for (const g of commons) expect(st.state.value.collection[g.id]).toBeDefined();
  });

  it('a second Attune moves realms and marks unpaid Sigils paid', () => {
    const s = realmFixtureState(RC, { state: 'fire', sigils: ['fire'] });
    s.realm.sigilsPaid = [];
    s.realm.cyclePrisms = 50;
    const st = store(s);
    const r = st.actions.attune('water');
    expect(r).toMatchObject({ from: 'fire', realm: 'water', essence: 3, firstVisit: true });
    expect(st.state.value.realm.sigilsPaid).toEqual(['fire']);
    expect(st.state.value.realm.essence).toBe(2 + 3);
  });
});

describe('buyEssencePerk', () => {
  it('spends Essence once and emits essence.perk', () => {
    const s = ready();
    s.realm.essence = 3;
    const st = store(s);
    const seen: string[] = [];
    st.events.on('essence.perk', (e) => seen.push(e.id));
    st.actions.buyEssencePerk('seal-sense');
    expect(st.state.value.realm).toMatchObject({ essence: 1, perks: ['seal-sense'] });
    expect(seen).toEqual(['seal-sense']);
    expect(() => st.actions.buyEssencePerk('seal-sense')).toThrow(/owned/);
    expect(() => st.actions.buyEssencePerk('auto-refine')).toThrow(/Need 2 more Essence/);
    expect(() => st.actions.buyEssencePerk('nope')).toThrow(ActionError);
  });

  it('Seal Sense doubles the total seal chance', () => {
    const s = ready();
    const before = computeMods(s, RC).sealChance;
    expect(before).toBeGreaterThanOrEqual(SEAL_TUNING.baseChance);
    s.realm.perks = ['seal-sense'];
    expect(computeMods(s, RC).sealChance).toBeCloseTo(before * 2, 9);
  });
});

describe('unlock flag and Sigils', () => {
  it('a tick sets realm.unlocked at 20/20 surface sets', () => {
    const s = realmFixtureState(RC, { state: 'ready' });
    s.realm.unlocked = false;
    const st = store(s);
    st.actions.tick(0.1);
    expect(st.state.value.realm.unlocked).toBe(true);
  });

  it('completing a realm family earns its Sigil and 1 Essence, once', () => {
    const s = realmFixtureState(RC, { state: 'metal', realmOwned: 1 });
    const st = store(s);
    const got: { realm: RealmId; essence: number }[] = [];
    st.events.on('sigil.earned', (e) => got.push(e));
    st.actions.tick(0.1);
    st.actions.tick(0.1);
    expect(got).toEqual([{ realm: 'metal', essence: 1 }]);
    expect(st.state.value.realm).toMatchObject({
      sigils: ['metal'],
      sigilsPaid: ['metal'],
      essence: 3,
    });
    expect(st.derived.realm.value.rules.temper).toBe(1);
  });

  it('no Sigil for a realm never visited, even with its family complete', () => {
    const s = ready();
    for (const g of RC.gems)
      if (g.family === 'blaze')
        s.collection[g.id] = { stars: 0, overflow: 0, firstFound: T0, seen: true, radiant: false };
    const st = store(s);
    st.actions.tick(0.1);
    expect(st.state.value.realm.sigils).toEqual([]);
  });
});

describe('Atlas and boss duration', () => {
  it('Atlas complete: every Sigil runs at 50%', () => {
    const s = realmFixtureState(RC, { state: 'fire', sigils: ['water'] });
    expect(ruleStrengths(s, RC).flow).toBe(0.25);
    for (const g of RC.gems)
      if (g.family && (ELEMENTAL_FAMILIES as readonly string[]).includes(g.family))
        s.collection[g.id] ??= {
          stars: 0,
          overflow: 0,
          firstFound: T0,
          seen: true,
          radiant: false,
        };
    expect(ruleStrengths(s, RC)).toMatchObject({ burn: 1, flow: 0.5, freeze: 0 });
  });

  it('a negative bossTimeS shortens fights, floored at minBossDurationS', () => {
    const m = computeBaseMods(createInitialState(), RC);
    m.damage.bossTimeS = -5;
    expect(bossDurationS(m)).toBe(LODE_TUNING.bossDurationS - 5);
    m.damage.bossTimeS = -1000;
    expect(bossDurationS(m)).toBe(REALM_TUNING.minBossDurationS);
  });
});

describe('Prisms inside a realm', () => {
  it('come from cycle score: a complete realm pays tens of Prisms', () => {
    expect(cyclePrismsForScore(0)).toBe(0);
    expect(cyclePrismsForScore(REALM_TUNING.cyclePrismFirstScore)).toBe(1);
    // Schema 8 (R7): six families at 1x weights; the curve is E9's scaled by 6.
    const realm = 6 * (6 * 1 + 5 * 2 + 4 * 5 + 3 * 12 + 30 + 75) * (1 + 5 * 0.2);
    // E9 tuning: ~33 at exactly 5 stars; the balance player had ~60 at its Sigil
    // (Radiants and Sixth Star push past 5 stars, Prism gain x1.2).
    expect(cyclePrismsForScore(realm)).toBeGreaterThanOrEqual(25);
    expect(cyclePrismsForScore(realm)).toBeLessThanOrEqual(65);
    // One family alone pays nothing: the realm is the unit.
    expect(cyclePrismsForScore(realm / 6)).toBe(0);
  });

  it('elemental gems score at surface weights (schema 8: ELEMENTAL_WEIGHT_MULT 1)', () => {
    const s = createInitialState({ now: T0 });
    const blaze = RC.gems.find((g) => g.family === 'blaze' && g.rarity === 'mythic')!;
    const ember = RC.gems.find((g) => g.family === 'ember' && g.rarity === 'mythic')!;
    const entry = { stars: 0, overflow: 0, firstFound: T0, seen: true, radiant: false };
    s.collection = { [blaze.id]: entry };
    const a = collectionScore(s, RC);
    s.collection = { [ember.id]: entry };
    expect(a).toBe(collectionScore(s, RC) * ELEMENTAL_WEIGHT_MULT);
    expect(ELEMENTAL_WEIGHT_MULT).toBe(1);
  });

  it('refine pays cycle Prisms and records the cycle total and count', () => {
    const s = realmFixtureState(RC, { state: 'fire', realmOwned: 1 });
    s.realm.cyclePrisms = 0;
    s.realm.cycleRefines = 0;
    const m = computeBaseMods(s, RC);
    const score = collectionScore(s, RC);
    const expected = cyclePrismsForScore(
      realmFamilyScore(s, RC) - s.realm.cycleScoreBase,
      m.prismGainMult,
    );
    expect(refinePrisms(s, score, m, RC)).toBe(expected);
    expect(expected).toBeGreaterThan(0);
    const st = store(s);
    const r = st.actions.refine();
    expect(r.prisms).toBe(expected);
    expect(st.state.value.realm).toMatchObject({ cyclePrisms: expected, cycleRefines: 1 });
    expect(st.actions.refine().prisms).toBe(0);
    expect(st.state.value.realm.cycleRefines).toBe(2);
  });

  it('the surface formula is unchanged on the surface', () => {
    const s = ready();
    s.prismsEarnedFromScore = 0;
    const m = computeBaseMods(s, RC);
    expect(refinePrisms(s, 3924, m, RC)).toBe(
      Math.floor(Math.exp((3924 - 640) / 600) * m.prismGainMult),
    );
  });
});

describe('packs while attuned', () => {
  // Mechanism tests run at slot / boss chance 1 (E9 tunes both far lower).
  const tuned = { ...REALM_TUNING };
  beforeEach(() => {
    REALM_TUNING.realmSlotChance = 1;
    REALM_TUNING.bossElementalChance = 1;
  });
  afterEach(() => Object.assign(REALM_TUNING, tuned));
  const roll = (s: GameState, tier: string, n: number) => {
    const m = computeBaseMods(s, RC);
    const rng = createRng(s.rng);
    const pack = RC.packs.find((p) => p.id === tier)!;
    return Array.from({ length: n }, () => rollPack(s, RC, m, pack, rng).slots);
  };

  it('the first card of every pack is a realm card, from any of the six families', () => {
    const s = realmFixtureState(RC, { state: 'water' });
    const seen = new Set<string | null>();
    for (const slots of roll(s, 'polished', 200)) {
      expect(realmOfFamily(slots[0]!.gem.family)).toBe('water');
      seen.add(slots[0]!.gem.family);
    }
    expect([...seen].sort()).toEqual([...REALM_FAMILIES.water].sort());
  });

  it('the realm slot draws no extra RNG: a surface roll is unchanged', () => {
    const s = ready();
    const a = roll(s, 'royal', 20).map((x) => x.map((y) => y.gem.id));
    const t = structuredClone(s);
    const b = roll(t, 'royal', 20).map((x) => x.map((y) => y.gem.id));
    expect(a).toEqual(b);
    for (const slots of roll(s, 'royal', 50))
      for (const sl of slots)
        expect(ELEMENTAL_FAMILIES as readonly string[]).not.toContain(sl.gem.family);
  });

  it('an Elemental pack is all realm families', () => {
    const s = realmFixtureState(RC, { state: 'sand' });
    for (const slots of roll(s, 'elemental', 30))
      for (const sl of slots) expect(realmOfFamily(sl.gem.family)).toBe('sand');
  });

  it('Concord: Elemental packs guarantee a Legendary', () => {
    const s = realmFixtureState(RC, { state: 'sand' });
    const m = computeBaseMods(s, RC);
    const pack = RC.packs.find((p) => p.id === 'elemental')!;
    const royal = RC.packs.find((p) => p.id === 'royal')!;
    const before = guaranteedMinRarity(pack, m, RC);
    m.sets = new Set([...m.sets, 'concord']);
    expect(guaranteedMinRarity(pack, m, RC)).toBe('legendary');
    expect(before).not.toBe('legendary');
    expect(guaranteedMinRarity(royal, m, RC)).toBe(
      guaranteedMinRarity(royal, computeBaseMods(s, RC), RC),
    );
  });

  it('a Family seal wins over the realm slot', () => {
    const s = realmFixtureState(RC, { state: 'sand' });
    const m = computeBaseMods(s, RC);
    const rng = createRng(s.rng);
    const pack = RC.packs.find((p) => p.id === 'polished')!;
    const queued = {
      tier: 'polished' as const,
      seal: 'family' as const,
      family: 'ember' as const,
      source: 'bought' as const,
    };
    for (let i = 0; i < 20; i++)
      for (const sl of rollPack(s, RC, m, pack, rng, { queued }).slots)
        expect(sl.gem.family).toBe('ember');
  });
});

describe('Mine: the 6-layer realm cycle', () => {
  // Mechanism tests run at slot / boss chance 1 (E9 tunes both far lower).
  const tuned = { ...REALM_TUNING };
  beforeEach(() => {
    REALM_TUNING.realmSlotChance = 1;
    REALM_TUNING.bossElementalChance = 1;
  });
  afterEach(() => Object.assign(REALM_TUNING, tuned));
  it('on the surface the cycle is the six surface families', () => {
    expect([1, 10, 11, 60, 61].map((d) => layerFamily(d))).toEqual([
      'ember',
      'ember',
      'tide',
      'lumen',
      'ember',
    ]);
  });

  it("attuned, the Mine cycles the realm's six families, 10 depths each", () => {
    const at = (d: number) => layerFamily(d, 'ice');
    expect([1, 10, 11, 20, 51, 60, 61, 70].map(at)).toEqual([
      'thaw',
      'thaw',
      'snowdrift',
      'snowdrift',
      'rime',
      'rime',
      'thaw',
      'thaw',
    ]);
    for (let d = 1; d <= 600; d++) expect(realmOfFamily(at(d))).toBe('ice');
    expect(lodeFamily(fixtureLode({ depth: 10, boss: 'farming' }), 'ice')).toBe('thaw');
  });

  it('every realm boss pays an Elemental pack; surface bosses keep the family pack', () => {
    const s = realmFixtureState(RC, { state: 'fire' });
    for (const depth of [10, 20, 60]) {
      const realm = bossPacks(s, RC, depth);
      expect(realm.filter((p) => p.tier === 'elemental')).toHaveLength(1);
      expect(realm.every((p) => p.seal !== 'family')).toBe(true);
    }
    const surface = bossPacks(ready(), RC, 20);
    expect(surface.some((p) => p.seal === 'family' && p.family === 'tide')).toBe(true);
    expect(surface.some((p) => p.tier === 'elemental')).toBe(false);
  });

  it('realm-layer breaks count realmLodesBroken and report realmLayer', () => {
    const s = realmFixtureState(RC, { state: 'fire' });
    s.run.lode = fixtureLode({ depth: 3, trait: 'plain', hpFraction: 0.0001 });
    const st = store(s);
    expect(st.derived.lode.value).toMatchObject({ family: 'blaze', realmLayer: true });
    const before = st.state.value.stats.realmLodesBroken;
    st.actions.tap();
    // The maxed fixture's tap carries through several lodes; at least this one counts.
    expect(st.state.value.stats.realmLodesBroken).toBeGreaterThan(before);
  });

  it('the Elemental tier unlocks past the realm boss (depth > bossEvery) while attuned', () => {
    const s = realmFixtureState(RC, { state: 'fire' });
    const m = computeBaseMods(s, RC);
    s.run.lode = fixtureLode({ depth: LODE_TUNING.bossEvery });
    expect(tiersMeetingUnlock(s, RC, m)).not.toContain('elemental');
    s.run.lode = fixtureLode({ depth: LODE_TUNING.bossEvery + 1 });
    expect(tiersMeetingUnlock(s, RC, m)).toContain('elemental');
    const surface = ready();
    surface.run.lode = fixtureLode({ depth: 500 });
    expect(tiersMeetingUnlock(surface, RC, m)).not.toContain('elemental');
  });

  it('the first realm boss win is saved: the Elemental tier unlocks every later run', () => {
    const s = realmFixtureState(RC, { state: 'fire' });
    s.realm.bossWins = [];
    s.run.lode = fixtureLode({
      depth: LODE_TUNING.bossEvery,
      boss: 'fighting',
      hpFraction: 0.000001,
    });
    const st = store(s);
    st.actions.tap();
    expect(st.state.value.realm.bossWins).toEqual(['fire']);
    st.actions.refine();
    expect(st.state.value.run.lode.depth).toBeLessThanOrEqual(LODE_TUNING.bossEvery);
    expect(st.state.value.run.unlockedTiers).toContain('elemental');
    // Another realm still needs its own first win.
    const other = {
      ...st.state.value,
      realm: { ...st.state.value.realm, current: 'water' as RealmId },
    };
    other.run = { ...other.run, lode: fixtureLode({ depth: 1 }) };
    expect(tiersMeetingUnlock(other, RC, computeBaseMods(other, RC))).not.toContain('elemental');
  });

  it("each realm's cycle runs its families in column order", () => {
    for (const [realm, fams] of Object.entries(REALM_FAMILIES))
      fams.forEach((f, i) =>
        expect(layerFamily(1 + i * LODE_TUNING.bossEvery, realm as RealmId)).toBe(f),
      );
  });
});

describe('Auto-Refine (Essence perk)', () => {
  const owning = (at: number, on = true): GameState => {
    const s = realmFixtureState(RC, { state: 'fire', realmOwned: 1 });
    s.realm.cyclePrisms = 0;
    s.realm.perks = ['auto-refine'];
    s.settings.automation = { ...s.settings.automation, autoRefine: on, autoRefineAt: at };
    return s;
  };
  const gainOf = (s: GameState) =>
    refinePrisms(s, collectionScore(s, RC), computeBaseMods(s, RC), RC);

  it('refines on the next tick once the gain reaches the threshold', () => {
    const s = owning(1);
    expect(gainOf(s)).toBeGreaterThanOrEqual(1);
    const st = store(s);
    const before = st.state.value.refines;
    st.actions.tick(1);
    expect(st.state.value.refines).toBe(before + 1);
    // Nothing left to gain: no second Refine.
    st.actions.tick(1);
    expect(st.state.value.refines).toBe(before + 1);
  });

  it('waits below the threshold, and does nothing switched off or unowned', () => {
    const s = owning(1);
    const gain = gainOf(s);
    for (const st of [
      store(owning(gain + 1)),
      store(owning(1, false)),
      store({ ...owning(1), realm: { ...owning(1).realm, perks: [] } }),
    ]) {
      const before = st.state.value.refines;
      st.actions.tick(1);
      expect(st.state.value.refines).toBe(before);
    }
  });
});

describe('cycle score counts only the realm families', () => {
  it('surface stars and Radiants after the Attune add no realm Prisms', () => {
    const s = realmFixtureState(RC, { state: 'fire', realmOwned: 0.9 });
    s.realm.cycleScoreBase = 0;
    s.realm.cyclePrisms = 0;
    const m = computeBaseMods(s, RC);
    const before = refinePrisms(s, collectionScore(s, RC), m, RC);
    const surface = RC.gems.find((g) => g.family === 'ember')!;
    s.collection[surface.id] = { ...s.collection[surface.id]!, stars: 5, radiant: true };
    expect(refinePrisms(s, collectionScore(s, RC), m, RC)).toBe(before);
    // Any of the six Fire families counts (schema 8).
    const steam = RC.gems.find((g) => g.family === 'steam' && g.rarity === 'mythic')!;
    s.collection[steam.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
    expect(refinePrisms(s, collectionScore(s, RC), m, RC)).toBeGreaterThan(before);
  });
});
