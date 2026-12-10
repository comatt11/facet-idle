import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { achievementProgress, createInitialState, createStore } from './index';

const make = (patch: (s: ReturnType<typeof createInitialState>) => void = () => {}) => {
  const initial = createInitialState({ now: 0, seed: 7 });
  patch(initial);
  const store = createStore({ content: CONTENT, initial, now: () => 0 });
  const unlocked: string[] = [];
  store.events.on('achievement.unlocked', ({ id }) => unlocked.push(id));
  return { store, unlocked };
};

describe('achievements', () => {
  it('every achievement in the catalog has an engine rule', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    for (const a of CONTENT.achievements)
      expect(achievementProgress(a.id, s, CONTENT), a.id).not.toBeNull();
  });

  it('a fresh game has earned nothing', () => {
    const { store, unlocked } = make();
    store.actions.tick(0.1);
    expect(unlocked).toEqual([]);
    expect(store.state.value.achievements).toEqual([]);
  });

  it('the first pack unlocks First Tear once and pays its Shards', () => {
    const { store, unlocked } = make((s) => (s.currencies.dust = 1e6));
    // Unsealed packs: a seal can lift a card into a rarity with its own achievement.
    const plain = { tier: 'rough', seal: null, family: null, source: 'bought' } as const;
    store.actions.debug.grantPacks([{ ...plain }, { ...plain }]);
    const result = store.actions.openPack();
    expect(unlocked).toContain('first-pack');
    const reward = CONTENT.achievements.find((a) => a.id === 'first-pack')!.reward!;
    expect(store.state.value.currencies.shards).toBe(result.shards + reward.amount);
    store.actions.openPack();
    expect(unlocked.filter((id) => id === 'first-pack')).toHaveLength(1);
    expect(store.state.value.achievements.filter((id) => id === 'first-pack')).toHaveLength(1);
  });

  it('taps, turrets and upgrades count', () => {
    const { store, unlocked } = make((s) => {
      s.currencies.dust = 1e9;
      s.currencies.shards = 100;
    });
    for (let i = 0; i < 50; i++) store.actions.tap();
    expect(unlocked).toContain('taps-50');
    for (let i = 0; i < 4; i++) store.actions.buyMine();
    expect(unlocked).toContain('turrets-5');
    expect(unlocked).not.toContain('turrets-10');
    const dust = store.state.value.currencies.dust;
    store.actions.buyUpgrade('deeper-shafts');
    expect(unlocked).toContain('first-upgrade');
    expect(store.state.value.currencies.dust).toBeGreaterThan(dust);
    expect(achievementProgress('turrets-10', store.state.value, CONTENT)).toEqual({
      value: 5,
      goal: 10,
    });
  });

  it('a loaded save is credited on the first tick for what it already did', () => {
    const { store, unlocked } = make((s) => {
      s.stats.totalPacksOpened = 120;
      s.refines = 1;
    });
    store.actions.tick(0.1);
    expect(unlocked).toEqual(
      expect.arrayContaining(['first-pack', 'packs-10', 'packs-100', 'first-refine']),
    );
    const before = store.state.value.currencies.shards;
    store.actions.tick(0.1);
    expect(store.state.value.currencies.shards).toBe(before);
  });
});
