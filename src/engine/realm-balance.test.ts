/**
 * E9 realm balance levers: where realm cards come from, and the drops that
 * must never hand out Elemental packs.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, LODE_TUNING, realmOfFamily } from '@facet/content';
import { computeMods } from './mods';
import { rollPack } from './packs';
import { realmFixtureState } from './realm-fixtures';
import { createRng } from './rng';
import { quartermasterTier } from './systems/automation';
import { glintPackTier } from './systems/glint';
import { bestDustTier, bossPacks, geodeTier } from './systems/lode';
import { attuneOpen, essenceGainNow, familyScoreCeiling, planAttune } from './systems/realm';
import { createStore } from './store';
import { REALM_TUNING } from './tuning';
import type { GameState } from './types';

const saved = { ...REALM_TUNING };
afterEach(() => Object.assign(REALM_TUNING, saved));

/** Attuned to Fire with every tier, the Elemental one included, unlocked. */
const attuned = (): GameState => {
  const s = realmFixtureState(CONTENT, { state: 'fire' });
  s.run.unlockedTiers = ['rough', 'polished', 'brilliant', 'royal', 'relic', 'elemental'];
  return s;
};
// Schema 8: realm cards come from any of Fire's six families.
const blaze = new Set(
  CONTENT.gems.filter((g) => realmOfFamily(g.family) === 'fire').map((g) => g.id),
);
const royal = CONTENT.packs.find((p) => p.id === 'royal')!;

const realmCards = (s: GameState, n: number): number => {
  const m = computeMods(s, CONTENT);
  const rng = createRng(s.rng);
  let count = 0;
  for (let i = 0; i < n; i++)
    for (const slot of rollPack(s, CONTENT, m, royal, rng).slots)
      if (blaze.has(slot.gem.id)) count++;
  return count;
};

describe('realm cards', () => {
  it('open slots draw surface families only: no realm slot, no realm cards', () => {
    REALM_TUNING.realmSlotChance = 0;
    expect(realmCards(attuned(), 200)).toBe(0);
  });

  it('the realm slot fires on realmSlotChance of packs', () => {
    REALM_TUNING.realmSlotChance = 1;
    expect(realmCards(attuned(), 200)).toBe(200);
    REALM_TUNING.realmSlotChance = 0.25;
    const n = realmCards(attuned(), 400);
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(140);
  });

  it('with every rolled rarity owned, a biased realm card fills the nearest lower unowned rarity', () => {
    REALM_TUNING.newGemBias = 1;
    const s = attuned();
    const elemental = CONTENT.packs.find((p) => p.id === 'elemental')!;
    // Own every Fire gem but its Commons: Luck may roll any rarity, every card lands on a Common.
    for (const g of CONTENT.gems)
      if (realmOfFamily(g.family) !== 'fire') continue;
      else if (g.rarity === 'common') delete s.collection[g.id];
      else
        s.collection[g.id] = { stars: 0, overflow: 0, firstFound: 0, seen: true, radiant: false };
    const m = computeMods(s, CONTENT);
    const rng = createRng(s.rng);
    // Guaranteed-rarity slots (Concord) replace slot 0 without a new draw: count the rest.
    let commons = 0;
    let cards = 0;
    for (let i = 0; i < 50; i++)
      for (const slot of rollPack(s, CONTENT, m, elemental, rng).slots.slice(1)) {
        cards++;
        if (blaze.has(slot.gem.id) && slot.gem.rarity === 'common') commons++;
      }
    expect(commons).toBe(cards);
  });

  it('on the surface no pack holds an elemental gem', () => {
    const s = realmFixtureState(CONTENT, { state: 'ready' });
    expect(realmCards(s, 100)).toBe(0);
  });
});

describe('drops never hand out Elemental packs', () => {
  it('best Dust tier, Geodes, Glints and Quartermaster skip the Elemental tier', () => {
    const s = attuned();
    expect(bestDustTier(s, CONTENT)).toBe('royal');
    expect(geodeTier(s, CONTENT)).toBe('brilliant');
    expect(glintPackTier(s)).toBe('brilliant');
    expect(quartermasterTier(s, CONTENT)).toBe('royal');
  });

  it('a realm boss pays its Elemental pack on bossElementalChance; Deep Start skips never do', () => {
    const s = attuned();
    const depth = LODE_TUNING.bossEvery;
    REALM_TUNING.bossElementalChance = 1;
    expect(bossPacks(s, CONTENT, depth).some((p) => p.tier === 'elemental')).toBe(true);
    expect(bossPacks(s, CONTENT, depth, true).some((p) => p.tier === 'elemental')).toBe(false);
    REALM_TUNING.bossElementalChance = 0;
    const packs = bossPacks(s, CONTENT, depth);
    expect(packs.some((p) => p.tier === 'elemental')).toBe(false);
    expect(packs.some((p) => p.seal === 'family' && p.family === 'blaze')).toBe(false);
  });
});

describe('Attune after a finished realm', () => {
  it('is open with 0 Essence gain once the attuned realm has its Sigil', () => {
    const s = realmFixtureState(CONTENT, { state: 'water', sigils: ['fire'] });
    s.realm.cyclePrisms = 0;
    expect(essenceGainNow(s)).toBe(0);
    expect(attuneOpen(s, 0)).toBe(false);
    s.realm.sigils = ['fire', 'water'];
    s.realm.sigilsPaid = ['fire', 'water'];
    expect(attuneOpen(s, 0)).toBe(true);
    expect(() =>
      planAttune(s, 'ice', { content: CONTENT, mods: computeMods(s, CONTENT) } as never),
    ).not.toThrow();
  });
});

describe('schema 6 saves attuned before cycle score counted only the realm family', () => {
  it('a base above the family ceiling is rebased to 0 on the next tick', () => {
    const s = realmFixtureState(CONTENT, { state: 'fire' });
    s.realm.cycleScoreBase = familyScoreCeiling(CONTENT, 'fire') + 1000;
    const st = createStore({ content: CONTENT, initial: s, now: () => 1_765_000_000_000 });
    st.actions.tick(1);
    expect(st.state.value.realm.cycleScoreBase).toBe(0);
  });
});
