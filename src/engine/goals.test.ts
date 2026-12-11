import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { computeMods } from './mods';
import { createInitialState, queuedPack } from './index';
import { nextGoals } from './systems/goals';
import { lodeView } from './systems/lode';
import type { GameState, Goal, LodeView } from './types';

const T0 = 1_700_000_000_000;

const fresh = (patch: (s: GameState) => void = () => {}): GameState => {
  const s = createInitialState({ now: T0, seed: 5 });
  patch(s);
  return s;
};

const goals = (s: GameState, lode?: Partial<LodeView>): Goal[] => {
  const m = computeMods(s, CONTENT);
  return nextGoals(s, CONTENT, m, { ...lodeView(s, CONTENT, m), ...lode });
};

const kinds = (g: Goal[]) => g.map((x) => x.kind);

describe('nextGoals', () => {
  it('a fresh save shows the Seam and the next tier, nothing unreachable', () => {
    const g = goals(fresh());
    expect(kinds(g)).toEqual(['tierUnlock', 'seam']);
    expect(g[0]!.label).toBe('11 more Rough packs unlock Polished');
    expect(g[1]!.label).toBe('4 turrets to next Seam (x2.1)');
    expect(g.every((x) => x.progress >= 0 && x.progress <= 1)).toBe(true);
  });

  it('reachable goals sort first', () => {
    const g = goals(fresh((s) => (s.currencies.dust = 1e9)));
    expect(g[0]!.kind).toBe('seam');
    expect(g[0]!.reachable).toBe(true);
  });

  it('tier unlock turns reachable when enough packs are queued', () => {
    const s = fresh((s) => {
      s.run.packsOpened.rough = 9;
      s.packQueue = [queuedPack('rough'), queuedPack('rough')];
    });
    const t = goals(s).find((x) => x.kind === 'tierUnlock')!;
    expect(t.reachable).toBe(true);
    expect(t.label).toBe('2 more Rough packs unlock Polished');
  });

  it('only the nearest locked tier, never a refine-locked one', () => {
    const s = fresh((s) => (s.run.unlockedTiers = ['rough', 'polished', 'brilliant', 'royal']));
    expect(goals(s).some((x) => x.kind === 'tierUnlock')).toBe(false);
  });

  it('boss goal only when idle damage would win', () => {
    const boss = { fighting: false, timeLeftS: 0, projectedWin: true, readyInS: 0 };
    expect(kinds(goals(fresh(), { boss, depth: 10 }))[0]).toBe('bossReady');
    expect(
      kinds(goals(fresh(), { boss: { ...boss, projectedWin: false, readyInS: 90 } })),
    ).not.toContain('bossReady');
    expect(kinds(goals(fresh(), { boss: { ...boss, fighting: true } }))).not.toContain('bossReady');
  });

  it('a family set one gem short appears; craftable only with the bench and Shards', () => {
    const set = CONTENT.sets.find((x) => x.condition.kind === 'familyRarity')!;
    const c = set.condition as { family: string; rarity: string };
    const members = CONTENT.gems.filter((g) => g.family === c.family && g.rarity === c.rarity);
    const s = fresh((s) => {
      for (const g of members.slice(1))
        s.collection[g.id] = { count: 1, stars: 0, firstFound: T0 } as never;
    });
    const g = goals(s).find((x) => x.kind === 'setNearlyDone')!;
    expect(g.reachable).toBe(false);
    expect(g.label).toContain(members[0]!.name);
    s.run.upgrades['crafting-bench'] = 1;
    s.currencies.shards = 1e9;
    const g2 = goals(s).find((x) => x.kind === 'setNearlyDone')!;
    expect(g2.reachable).toBe(true);
    expect(g2.label).toBe(`Craft ${members[0]!.name} to complete ${set.name}`);
  });

  it('wishlist goal needs the Crafting Bench; reachable when Shards cover it', () => {
    const gem = CONTENT.gems.find((g) => g.family !== null && g.rarity === 'rare')!;
    const s = fresh((s) => (s.wishlist = gem.id));
    expect(kinds(goals(s))).not.toContain('wishlistCraft');
    s.run.upgrades['crafting-bench'] = 1;
    const w = goals(s).find((x) => x.kind === 'wishlistCraft')!;
    expect(w.reachable).toBe(false);
    expect(w.progress).toBe(0);
    s.currencies.shards = 1e9;
    expect(goals(s)[0]!.kind).toBe('wishlistCraft');
  });

  it('trophies to claim and pending choices come first', () => {
    const s = fresh((s) => {
      s.achievements = ['first-pack'];
      s.trophiesClaimed = [];
      s.choices = [{ gems: ['a', 'b', 'c'], source: 'debug' }];
      s.currencies.dust = 1e9;
    });
    expect(kinds(goals(s)).slice(0, 3)).toEqual(['trophyClaim', 'choicePending', 'seam']);
  });

  it('refine goal only at 2+ Prisms', () => {
    const s = fresh();
    for (const g of CONTENT.gems)
      s.collection[g.id] = { count: 1, stars: 5, firstFound: T0 } as never;
    const r = goals(s).find((x) => x.kind === 'refine')!;
    expect(r.reachable).toBe(true);
    expect(r.screen).toBe('prisms');
    expect(r.label).toMatch(/^Refine for \d+ Prisms?$/);
    s.prismsEarnedFromScore = 1e15; // every gem incl. elemental (5x weights) is ~e^23 Prisms
    expect(kinds(goals(s))).not.toContain('refine');
  });

  it('commission: done ones are reachable, unknown ids ignored', () => {
    const def = CONTENT.commissions[0];
    if (!def) return; // X7 fills the pool
    const s = fresh((s) => {
      s.commissions.slots = [
        { id: def.id, progress: def.goal, claimed: false },
        { id: 'nope', progress: 1, claimed: false },
      ];
    });
    const c = goals(s).find((x) => x.kind === 'commission')!;
    expect(c.reachable).toBe(true);
  });
});
