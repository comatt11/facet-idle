import { describe, expect, it } from 'vitest';
import { CONTENT, COMMISSION_TUNING, HAUL_TUNING } from '@facet/content';
import type { Content } from '@facet/content';
import { ActionError, createInitialState, createStore } from './index';
import { haulSize, haulTier, previewHaul } from './systems/commissions';
import type { GameState } from './types';
import { PACK_SUPPLY } from './tuning';

// These tests buy packs in bulk: open the pack supply so the price stays at base.
PACK_SUPPLY.bank = PACK_SUPPLY.start = 1e9;

const T0 = 1_700_000_000_000;
const H = 3600;

function makeStore(patch: (s: GameState) => void = () => {}, content: Content = CONTENT) {
  const s = createInitialState({ now: T0, seed: 42 });
  patch(s);
  return createStore({ content, initial: s, now: () => T0 });
}

const defOf = (id: string) => CONTENT.commissions.find((c) => c.id === id)!;

/** A pool of exactly three jobs, so draws are deterministic. */
const fixedPool = (ids: string[]): Content => ({
  ...CONTENT,
  commissions: CONTENT.commissions.filter((c) => ids.includes(c.id)),
});

describe('commission pool', () => {
  it('has 19 jobs with unique ids: 15 surface, 4 realm jobs', () => {
    expect(CONTENT.commissions).toHaveLength(19);
    expect(new Set(CONTENT.commissions.map((c) => c.id)).size).toBe(19);
    expect(CONTENT.commissions.filter((c) => c.realm)).toHaveLength(4);
  });
});

describe('rollCommissions', () => {
  it('draws three distinct jobs once per day key', () => {
    const store = makeStore();
    store.actions.rollCommissions('2026-12-10');
    const c = store.state.value.commissions;
    expect(c.dayKey).toBe('2026-12-10');
    expect(c.daysPlayed).toBe(1);
    expect(c.slots).toHaveLength(COMMISSION_TUNING.perDay);
    expect(new Set(c.slots.map((x) => x.id)).size).toBe(3);
    const kinds = c.slots.map((x) => defOf(x.id).kind);
    expect(new Set(kinds).size).toBe(3);

    const before = store.state.value;
    store.actions.rollCommissions('2026-12-10');
    expect(store.state.value.commissions).toEqual(before.commissions);
  });

  it('skips jobs the save cannot do yet', () => {
    for (let seed = 0; seed < 30; seed++) {
      const s = createInitialState({ now: T0, seed });
      const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
      store.actions.rollCommissions('2026-12-10');
      for (const slot of store.state.value.commissions.slots) {
        const d = defOf(slot.id);
        expect(d.kind).not.toBe('craftGems');
        expect(d.kind).not.toBe('beatBosses');
        expect(d.rarity).not.toBe('legendary');
      }
    }
  });

  it('counts days played, not streaks: every 7th distinct day pays a Key, gaps cost nothing', () => {
    const store = makeStore();
    const days = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-05',
      '2026-12-09',
      '2026-12-20',
      '2027-01-03',
    ];
    for (const d of days) store.actions.rollCommissions(d);
    expect(store.state.value.commissions.daysPlayed).toBe(6);
    expect(store.state.value.currencies.keys).toBe(0);
    store.actions.rollCommissions('2027-02-14');
    expect(store.state.value.commissions.daysPlayed).toBe(7);
    expect(store.state.value.currencies.keys).toBe(COMMISSION_TUNING.keysPerWeek);
  });

  it('rejects an empty day key', () => {
    expect(() => makeStore().actions.rollCommissions('')).toThrow(ActionError);
  });
});

describe('progress and claims', () => {
  const content = fixedPool(['open-8', 'turrets-5', 'upgrades-3']);

  it('tracks packs (counter), turrets and upgrades (actions); claims pay best-tier packs', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e12;
      s.currencies.shards = 1e9;
      s.run.unlockedTiers = ['rough', 'polished'];
    }, content);
    const done: string[] = [];
    store.events.on('commission.done', (e) => done.push(e.id));
    store.actions.rollCommissions('2026-12-10');
    const slotOf = (id: string) =>
      store.state.value.commissions.slots.findIndex((x) => x.id === id);

    expect(() => store.actions.claimCommission(slotOf('open-8'))).toThrow(ActionError);
    store.actions.buyPack('rough', 8);
    store.actions.openPacks(8);
    for (let i = 0; i < 5; i++) store.actions.buyMine();
    const up = CONTENT.upgrades.find((u) => !u.requires && u.maxLevel >= 3)!;
    for (let i = 0; i < 3; i++) store.actions.buyUpgrade(up.id);

    const slots = store.state.value.commissions.slots;
    for (const x of slots) expect(x.progress).toBe(defOf(x.id).goal);
    expect(done.sort()).toEqual(['open-8', 'turrets-5', 'upgrades-3']);

    const queued = store.state.value.packQueue.length;
    let crate = 0;
    store.events.on('crate.ready', () => crate++);
    for (let i = 0; i < 3; i++) store.actions.claimCommission(i);
    const q = store.state.value.packQueue;
    expect(q.length).toBe(queued + 3);
    expect(q.slice(-3).every((p) => p.tier === 'polished' && p.source === 'commission')).toBe(true);
    expect(crate).toBe(1);
    expect(() => store.actions.claimCommission(0)).toThrow(ActionError);

    store.actions.claimCommissionCrate();
    expect(store.state.value.packQueue.at(-1)).toMatchObject({ source: 'crate', tier: 'polished' });
    expect(store.state.value.commissions.crateClaimed).toBe(true);
    expect(() => store.actions.claimCommissionCrate()).toThrow(ActionError);
  });

  it('progress counts only from the draw, and stops at the goal', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e12;
      s.stats.totalPacksOpened = 500;
    }, content);
    store.actions.rollCommissions('2026-12-10');
    store.actions.buyPack('rough', 12);
    store.actions.openPacks(3);
    const slot = store.state.value.commissions.slots.find((x) => x.id === 'open-8')!;
    expect(slot.progress).toBe(3);
    store.actions.openPacks(9);
    expect(store.state.value.commissions.slots.find((x) => x.id === 'open-8')!.progress).toBe(8);
  });

  it('rebuilds a missing base from progress (older saves)', () => {
    const store = makeStore((s) => {
      s.currencies.dust = 1e12;
      s.stats.totalPacksOpened = 40;
      s.commissions = {
        dayKey: '2026-12-10',
        slots: [{ id: 'open-8', progress: 2, claimed: false }],
        crateClaimed: false,
        daysPlayed: 1,
      };
    }, content);
    store.actions.buyPack('rough', 1);
    store.actions.openPack();
    expect(store.state.value.commissions.slots[0]!.progress).toBe(3);
  });

  it('a new day pays finished-but-unclaimed jobs and an unopened crate: nothing is lost', () => {
    const store = makeStore((s) => (s.currencies.dust = 1e12), content);
    store.actions.rollCommissions('2026-12-10');
    for (let i = 0; i < 5; i++) store.actions.buyMine();
    const before = store.state.value.packQueue.length;
    store.actions.rollCommissions('2026-12-14');
    const q = store.state.value.packQueue;
    expect(q.length).toBe(before + 1);
    expect(q.at(-1)!.source).toBe('commission');
    expect(store.state.value.commissions.slots.every((x) => !x.claimed && x.progress === 0)).toBe(
      true,
    );

    // All three claimed, crate left shut: the next day opens it.
    store.actions.buyPack('rough', 8);
    store.actions.openPacks(8);
    for (let i = 0; i < 5; i++) store.actions.buyMine();
    store.actions.debug.grant('shards', 1e9);
    const up = CONTENT.upgrades.find((u) => !u.requires && u.maxLevel >= 3)!;
    for (let i = 0; i < 3; i++) store.actions.buyUpgrade(up.id);
    for (let i = 0; i < 3; i++) store.actions.claimCommission(i);
    const n = store.state.value.packQueue.length;
    store.actions.rollCommissions('2026-12-15');
    expect(store.state.value.packQueue.length).toBe(n + 1);
    expect(store.state.value.packQueue.at(-1)!.source).toBe('crate');
  });
});

describe('Return Haul', () => {
  it('one pack per 2 h away, cap 4 + 1 per Long Shift level', () => {
    const s = createInitialState({ now: T0 });
    expect(haulSize(s, 1.99 * H)).toBe(0);
    expect(haulSize(s, 2 * H)).toBe(1);
    expect(haulSize(s, 7 * H)).toBe(3);
    expect(haulSize(s, 100 * H)).toBe(HAUL_TUNING.baseCap);
    s.prismPerks['long-shift'] = 2;
    expect(haulSize(s, 100 * H)).toBe(6);
  });

  it('tier is one under the best unlocked Dust tier', () => {
    const s = createInitialState({ now: T0 });
    s.run.unlockedTiers = ['rough'];
    expect(haulTier(s, CONTENT)).toBe('rough');
    s.run.unlockedTiers = ['rough', 'polished', 'brilliant', 'relic'];
    expect(haulTier(s, CONTENT)).toBe('polished');
  });

  it('collectOffline queues the haul, rolls seals, and matches the preview count and tier', () => {
    const store = makeStore((s) => {
      s.lastSeen = T0;
      s.run.unlockedTiers = ['rough', 'polished'];
    });
    const preview = previewHaul(store.state.value, 9 * H, CONTENT);
    expect(preview).toHaveLength(4);
    const r = store.actions.collectOffline(T0 + 9 * H * 1000);
    expect(r.haul).toHaveLength(4);
    expect(r.haul.every((p) => p.tier === 'rough' && p.source === 'haul')).toBe(true);
    expect(store.state.value.packQueue.filter((p) => p.source === 'haul')).toHaveLength(4);
  });

  it('seals about 25% of hauled packs', () => {
    let sealed = 0;
    let total = 0;
    for (let seed = 0; seed < 200; seed++) {
      const s = createInitialState({ now: T0, seed });
      const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
      const r = store.actions.collectOffline(T0 + 8 * H * 1000);
      total += r.haul.length;
      sealed += r.haul.filter((p) => p.seal !== null).length;
      for (const p of r.haul) expect(p.family !== null).toBe(p.seal === 'family');
    }
    expect(sealed / total).toBeGreaterThan(0.18);
    expect(sealed / total).toBeLessThan(0.32);
  });

  it('a short absence hauls nothing', () => {
    const store = makeStore();
    expect(store.actions.collectOffline(T0 + 3600_000).haul).toEqual([]);
  });
});
