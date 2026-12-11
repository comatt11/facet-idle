/**
 * Essence perks with engine effects: Sixth Star (star cap 6, Radiant after the
 * 6th) and Seventh Hardpoint (a 7th ring slot opening at 35 turrets).
 */
import { describe, expect, it } from 'vitest';
import { CONTENT, HARDPOINT_COUNT, MAX_STARS } from '@facet/content';
import { starCapOf } from '../economy';
import { computeMods } from '../mods';
import { fixtureRealmContent, realmFixtureState } from '../realm-fixtures';
import { createStore } from '../store';
import type { GameState } from '../types';
import {
  EXTRA_HARDPOINT_OPEN_DEPTH,
  emplacementView,
  hardpointCount,
  hardpointStrengths,
  neighbours,
  openHardpoints,
} from './emplacements';
import { pastCapCards } from './fusion';
import { RADIANT_DUPES, radiantReadyIds, radiantView } from './radiant';

const T0 = 1_765_000_000_000;
const RC = fixtureRealmContent(CONTENT);
const store = (s: GameState) => createStore({ content: RC, initial: s, now: () => T0 });
const gem = RC.gems.find((g) => g.family !== null && g.rarity === 'rare')!;

const base = (perks: string[] = []): GameState => {
  const s = realmFixtureState(RC, { state: 'ready' });
  s.realm = { ...s.realm, perks };
  return s;
};

describe('Sixth Star', () => {
  it('raises the star cap from 5 to 6 only when owned', () => {
    expect(starCapOf(base(), RC)).toBe(MAX_STARS);
    expect(computeMods(base(), RC).starCap).toBe(MAX_STARS);
    expect(starCapOf(base(['sixth-star']), RC)).toBe(MAX_STARS + 1);
    expect(computeMods(base(['sixth-star']), RC).starCap).toBe(MAX_STARS + 1);
  });

  it("a Jeweler's Choice duplicate adds the 6th star instead of shattering", () => {
    for (const [perks, stars, overflow] of [
      [[], 5, 1],
      [['sixth-star'], 6, 0],
    ] as const) {
      const s = base([...perks]);
      s.collection[gem.id] = { stars: 5, overflow: 0, firstFound: T0, seen: true, radiant: false };
      s.choices = [{ gems: [gem.id], source: 'debug' }];
      const st = store(s);
      st.actions.chooseGem(0, 0);
      expect(st.state.value.collection[gem.id]).toMatchObject({ stars, overflow });
    }
  });

  it('Radiant waits for the 6th star', () => {
    const cost = RADIANT_DUPES[gem.rarity];
    const s = base(['sixth-star']);
    s.collection[gem.id] = { stars: 5, overflow: cost, firstFound: T0, seen: true, radiant: false };
    expect(radiantView(gem, s.collection[gem.id], 6).status).toBe('locked');
    expect(radiantReadyIds(s, RC)).not.toContain(gem.id);
    expect(() => store(s).actions.makeRadiant(gem.id)).toThrow(/needs 6 stars/);
    s.collection[gem.id] = { ...s.collection[gem.id]!, stars: 6 };
    expect(radiantReadyIds(s, RC)).toContain(gem.id);
    const st = store(s);
    st.actions.makeRadiant(gem.id);
    expect(st.state.value.collection[gem.id]!.radiant).toBe(true);
  });

  it('fusion only takes cards past the 6-star cap', () => {
    const card = (starsAfter: number) => ({
      gemId: gem.id,
      isNew: false,
      starsAfter,
      shards: 5,
      dust: 0,
      forced: false,
    });
    const r = [
      { tier: 'rough', cards: [card(6), card(6)], starsGained: 1 },
    ] as unknown as Parameters<typeof pastCapCards>[0];
    const coll = {
      [gem.id]: { stars: 6, overflow: 1, firstFound: T0, seen: true, radiant: false },
    };
    // Cap 6: the first card added the 6th star, the second shattered.
    expect(pastCapCards(r, coll, 6)).toEqual([{ pack: 0, card: 1 }]);
  });
});

describe('Seventh Hardpoint', () => {
  it('buying it adds an empty 7th slot that opens at depth 350', () => {
    const s = base();
    s.realm = { ...s.realm, essence: 10 };
    s.run = { ...s.run, lode: { ...s.run.lode, depth: 349 } };
    const st = store(s);
    expect(hardpointCount(st.state.value)).toBe(HARDPOINT_COUNT);
    st.actions.buyEssencePerk('seventh-hardpoint');
    const after = st.state.value;
    expect(after.emplacements.loadout).toHaveLength(7);
    expect(after.emplacements.loadout[6]).toBeNull();
    expect(hardpointCount(after)).toBe(7);
    expect(openHardpoints(after)).toBe(6);
    const view = emplacementView(after, RC, computeMods(after, RC));
    expect(view.hardpoints).toHaveLength(7);
    expect(view.hardpoints[6]).toMatchObject({ slot: 6, open: false, opensAt: 350 });
    expect(EXTRA_HARDPOINT_OPEN_DEPTH).toEqual([350]);
    const open35 = { ...after, run: { ...after.run, lode: { ...after.run.lode, depth: 350 } } };
    expect(openHardpoints(open35)).toBe(7);
  });

  it('a save that bought the perk before it worked gets its slot on the next tick', () => {
    const s = base(['seventh-hardpoint']);
    expect(s.emplacements.loadout).toHaveLength(6);
    const st = store(s);
    st.actions.tick(0.1);
    expect(st.state.value.emplacements.loadout).toHaveLength(7);
  });

  it('the 7th slot holds a type and wraps the ring for neighbours', () => {
    const s = base(['seventh-hardpoint']);
    s.run = { ...s.run, lode: { ...s.run.lode, depth: 350 } };
    s.emplacements = {
      unlocked: ['railgun', 'beacon'],
      loadout: [null, null, null, null, null, null, null],
    };
    const st = store(s);
    st.actions.tick(0.1);
    st.actions.setHardpoint(6, 'beacon');
    st.actions.setHardpoint(0, 'railgun');
    expect(neighbours(6, 7)).toEqual([5, 0]);
    expect(neighbours(0, 7)).toEqual([6, 1]);
    const { boostedBy } = hardpointStrengths(st.state.value, RC);
    expect(boostedBy[0]).toEqual([6]);
    expect(() => st.actions.setHardpoint(7, 'railgun')).toThrow(/no hardpoint 7/);
  });

  it('without the perk the ring stays six', () => {
    const s = base();
    s.run = { ...s.run, lode: { ...s.run.lode, depth: 900 } };
    expect(openHardpoints(s)).toBe(6);
    expect(() => store(s).actions.setHardpoint(6, 'railgun')).toThrow(/no hardpoint 6/);
  });
});
