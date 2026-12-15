import { describe, expect, it } from 'vitest';
import { CONTENT, TROPHY_TIER_SHARDS, TROPHY_TRACKS, isElementalFamily } from '@facet/content';
import {
  achievementProgress,
  ActionError,
  claimableMilestones,
  claimableTrophies,
  createInitialState,
  createStore,
  milestoneReward,
  milestoneSteps,
  milestoneStepsFor,
  NotImplementedError,
  RENOWN_CAP,
  isSurfaceSet,
} from './index';

const make = (patch: (s: ReturnType<typeof createInitialState>) => void = () => {}) => {
  const initial = createInitialState({ now: 0, seed: 7 });
  patch(initial);
  const store = createStore({ content: CONTENT, initial, now: () => 0 });
  const unlocked: string[] = [];
  const claimed: string[] = [];
  store.events.on('trophy.unlocked', ({ id }) => unlocked.push(id));
  store.events.on('trophy.claimed', ({ id }) => claimed.push(id));
  return { store, unlocked, claimed };
};

const own = (s: ReturnType<typeof createInitialState>, n: number) => {
  // Every other gem, so owning n gems completes no set (a set would add booster cards).
  for (const g of CONTENT.gems.filter((_, i) => i % 2 === 0).slice(0, n))
    s.collection[g.id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
};

describe('trophy catalog', () => {
  it('has 70 trophies: 14 tracks of 5 tiers with rising goals', () => {
    expect(CONTENT.achievements).toHaveLength(70);
    for (const track of TROPHY_TRACKS) {
      const tiers = CONTENT.achievements.filter((a) => a.track === track);
      expect(
        tiers.map((a) => a.tier),
        track,
      ).toEqual([1, 2, 3, 4, 5]);
      for (let i = 1; i < tiers.length; i++)
        expect(tiers[i]!.goal!, track).toBeGreaterThan(tiers[i - 1]!.goal!);
    }
  });

  it('pays TROPHY_TIER_SHARDS by tier and 8 Keys on top tiers', () => {
    const keys = CONTENT.achievements.filter((a) => a.reward?.currency === 'keys');
    expect(keys.reduce((n, a) => n + a.reward!.amount, 0)).toBe(8);
    expect(keys.every((a) => a.tier === 5)).toBe(true);
    const shardsByTier = TROPHY_TIER_SHARDS;
    for (const a of CONTENT.achievements)
      if (a.reward?.currency === 'shards') expect(a.reward.amount).toBe(shardsByTier[a.tier! - 1]);
  });

  it('every trophy has an engine rule', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    for (const a of CONTENT.achievements)
      expect(achievementProgress(a.id, s, CONTENT), a.id).not.toBeNull();
  });

  it('the full-catalog goals match the catalog', () => {
    const goal = (id: string) => CONTENT.achievements.find((a) => a.id === id)!.goal;
    // Launch tracks top out at the surface catalog; the Elemental gems track covers the realms.
    const surface = CONTENT.gems.filter((g) => !isElementalFamily(g.family));
    expect(goal('gems-132')).toBe(surface.length);
    expect(goal('all-relics')).toBe(CONTENT.gems.filter((g) => g.family === null).length);
    expect(goal('sets-20')).toBe(CONTENT.sets.filter(isSurfaceSet).length);
    expect(goal('five-star-120')).toBe(surface.filter((g) => g.family !== null).length);
    // Schema 8 (R7): 720 elemental gems, tiers 60/180/360/540/720.
    expect(CONTENT.gems.length - surface.length).toBe(720);
    expect(
      ['elemental-60', 'elemental-180', 'elemental-360', 'elemental-540', 'elemental-720'].map(
        goal,
      ),
    ).toEqual([60, 180, 360, 540, 720]);
  });
});

describe('trophies', () => {
  it('a fresh game has earned nothing', () => {
    const { store, unlocked } = make();
    store.actions.tick(0.1);
    expect(unlocked).toEqual([]);
    expect(store.state.value.achievements).toEqual([]);
    expect(store.derived.renown.value).toBe(0);
  });

  it('the first pack unlocks First Tear once; Shards and Renown wait for the claim', () => {
    const { store, unlocked, claimed } = make((s) => (s.currencies.dust = 1e6));
    // Unsealed packs: a seal can lift a card into a rarity with its own trophy.
    const plain = { tier: 'rough', seal: null, family: null, source: 'bought' } as const;
    store.actions.debug.grantPacks([{ ...plain }, { ...plain }]);
    const result = store.actions.openPack();
    expect(unlocked).toEqual(['first-pack']);
    expect(store.state.value.currencies.shards).toBe(result.shards);
    expect(claimableTrophies(store.state.value, CONTENT)).toEqual(['first-pack']);

    const income = store.derived.incomePerSecond.value;
    store.actions.claimTrophy('first-pack');
    expect(claimed).toEqual(['first-pack']);
    expect(store.state.value.currencies.shards).toBe(result.shards + TROPHY_TIER_SHARDS[0]);
    expect(store.derived.renown.value).toBeCloseTo(0.01);
    expect(store.derived.incomePerSecond.value).toBeCloseTo(income * 1.01);

    expect(() => store.actions.claimTrophy('first-pack')).toThrow(ActionError);
    store.actions.openPack();
    expect(unlocked.filter((id) => id === 'first-pack')).toHaveLength(1);
    expect(store.state.value.achievements.filter((id) => id === 'first-pack')).toHaveLength(1);
  });

  it('refuses unknown and unearned trophies without touching state', () => {
    const { store } = make();
    const before = store.state.value;
    expect(() => store.actions.claimTrophy('nope')).toThrow(ActionError);
    expect(() => store.actions.claimTrophy('packs-10')).toThrow(ActionError);
    expect(store.state.value).toBe(before);
  });

  it('taps past 50 keep counting', () => {
    const { store, unlocked } = make((s) => (s.stats.totalTaps = 495));
    store.actions.tick(0.1);
    for (let i = 0; i < 5; i++) store.actions.tap();
    expect(unlocked).toEqual(expect.arrayContaining(['taps-50', 'taps-500']));
  });

  it('Dust earned unlocks during play', () => {
    const { store, unlocked } = make((s) => (s.stats.totalDustEarned = 99_999.5));
    store.actions.debug.grant('dust', 1e6);
    store.actions.buyMine();
    store.actions.tick(1);
    expect(unlocked).toContain('dust-1e5');
  });

  it('a loaded save is credited within 5 s of play and paid only on claim', () => {
    const { store, unlocked } = make((s) => {
      s.stats.totalPacksOpened = 120;
      s.refines = 1;
      own(s, 12);
    });
    for (let i = 0; i < 6; i++) store.actions.tick(1);
    expect(unlocked).toEqual(
      expect.arrayContaining(['first-pack', 'packs-10', 'packs-100', 'first-refine', 'gems-10']),
    );
    expect(store.state.value.currencies.shards).toBe(0);
  });

  it('never pays a trophy the v1 migration marked as paid, but counts its Renown', () => {
    const { store } = make((s) => {
      s.stats.totalPacksOpened = 12;
      s.achievements = ['first-pack', 'packs-10', 'turrets-5'];
      s.trophiesClaimed = ['first-pack', 'packs-10', 'turrets-5'];
    });
    expect(() => store.actions.claimTrophy('packs-10')).toThrow(ActionError);
    // turrets-5 is a retired launch achievement: no Renown.
    expect(store.derived.renown.value).toBeCloseTo(0.02);
  });

  it('Renown caps at +60%', () => {
    const { store } = make((s) => {
      s.achievements = CONTENT.achievements.map((a) => a.id);
      s.trophiesClaimed = [...s.achievements];
    });
    expect(store.derived.renown.value).toBeCloseTo(RENOWN_CAP);
  });
});

describe('milestone track', () => {
  it('steps every 10 gems to 250, then every 30, with Choices at 3/6/9 and Keys at 4/8/12', () => {
    // 853 gems (schema 8): 25 steps to 250, then 20 more to 850.
    expect(milestoneSteps(CONTENT)).toBe(45);
    expect(milestoneReward(25).gems).toBe(250);
    expect(milestoneReward(26).gems).toBe(280);
    expect(milestoneReward(45).gems).toBe(850);
    for (const n of [0, 9, 10, 249, 250, 279, 280, 853])
      expect(milestoneStepsFor(n), String(n)).toBe(
        n <= 250 ? Math.floor(n / 10) : 25 + Math.floor((n - 250) / 30),
      );
    expect(milestoneReward(1)).toEqual({ step: 1, gems: 10, shards: 10, keys: 0, choice: false });
    expect(milestoneReward(3).choice).toBe(true);
    expect(milestoneReward(4).keys).toBe(1);
    expect(milestoneReward(12)).toMatchObject({ shards: 120, keys: 1 });
  });

  it('steps are claimed by hand, in any order, once', () => {
    const { store } = make((s) => own(s, 45));
    const events: number[] = [];
    store.events.on('milestone.claimed', ({ step }) => events.push(step));
    expect(claimableMilestones(store.state.value, CONTENT)).toEqual([1, 2, 3, 4]);
    store.actions.claimMilestone(4);
    store.actions.claimMilestone(1);
    const s = store.state.value;
    expect(s.currencies.shards).toBe(40 + 10);
    expect(s.currencies.keys).toBe(1);
    expect(events).toEqual([4, 1]);
    expect(claimableMilestones(s, CONTENT)).toEqual([2, 3]);
    expect(() => store.actions.claimMilestone(1)).toThrow(ActionError);
    expect(() => store.actions.claimMilestone(5)).toThrow(ActionError);
    expect(() => store.actions.claimMilestone(0)).toThrow(ActionError);
  });

  it('a Choice step pays nothing unless the Choice is offered', () => {
    const { store } = make((s) => own(s, 30));
    const before = store.state.value;
    try {
      store.actions.claimMilestone(3);
    } catch (e) {
      // Jeweler's Choice (X4) not merged yet: the step stays claimable.
      expect(e).toBeInstanceOf(NotImplementedError);
      expect(store.state.value).toBe(before);
      return;
    }
    const s = store.state.value;
    expect(s.milestonesClaimed).toEqual([3]);
    expect(s.choices.at(-1)?.source).toBe('milestone');
    expect(s.currencies.shards).toBe(30);
  });
});
