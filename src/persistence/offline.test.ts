import { describe, expect, it } from 'vitest';
import type { Content, GemDef } from '@facet/content';
import { CUTS, FAMILIES, RARITIES } from '@facet/content';
import { createInitialState, queuedPack } from '@facet/engine';
import {
  computeOffline,
  computeOfflineBudget,
  OFFLINE_BASE_CAP_S,
  OFFLINE_BASE_RATE,
  offlineParams,
} from './index';

const H = 3600;
const gem = (id: string, family: GemDef['family'], extra: Partial<GemDef> = {}): GemDef => ({
  id,
  name: id,
  family,
  rarity: 'common',
  cut: CUTS[0],
  colors: ['#fff', '#000'],
  flavor: '',
  ...extra,
});

const tideGems = [1, 2, 3].map((i) => gem(`tide-${i}`, 'tide'));
const content: Content = {
  gems: [
    ...tideGems,
    gem('ember-1', 'ember'),
    gem('hourglass-shard', null, { rarity: 'mythic', relicEffect: 'offline-full-rate' }),
    gem('sleepers-pillow', null, { rarity: 'mythic', relicEffect: 'offline-cap-plus-8h' }),
    gem('tinkers-gear', null, { rarity: 'mythic', relicEffect: 'auto-opener-half-interval' }),
  ],
  packs: [],
  upgrades: [],
  prismPerks: [
    {
      id: 'long-shift',
      name: 'Long Shift',
      description: '',
      maxLevel: 4,
      costPerLevel: 3,
      effect: { kind: 'offlineCapHours', perLevel: 4 },
    },
    {
      id: 'night-crew',
      name: 'Night Crew',
      description: '',
      maxLevel: 5,
      costPerLevel: 3,
      effect: { kind: 'offlineRatePoints', perLevel: 10 },
    },
    {
      id: 'auto-opener-mk2',
      name: 'Auto-Opener Mk II',
      description: '',
      maxLevel: 1,
      costPerLevel: 15,
      effect: { kind: 'offlineAutoOpener', intervalS: 10 },
    },
  ],
  sets: [
    {
      id: 'tide-complete',
      name: 'Tide',
      description: '',
      condition: { kind: 'family', family: 'tide' },
      effect: 'tide-offline-cap-plus-4h',
    },
  ],
  relicEffects: [],
  achievements: [],
  lodeTraits: [],
  seals: [],
  commissions: [],
  emplacements: [],
  focusElements: [],
  realms: [],
  essencePerks: [],
};

const T0 = 1_700_000_000_000;
const away = (state = createInitialState({ now: T0 }), income = 100) => {
  state.lastSeen = T0;
  state.incomeAtSave = income;
  return state;
};

describe('offlineParams', () => {
  it('defaults to 8 h cap, 50% rate, no auto-opener', () => {
    expect(offlineParams(createInitialState({ now: 0 }), content)).toEqual({
      capS: OFFLINE_BASE_CAP_S,
      rate: OFFLINE_BASE_RATE,
      autoOpenIntervalS: null,
    });
  });

  it('Long Shift adds 4 h per level up to 24 h', () => {
    const s = createInitialState({ now: 0 });
    s.prismPerks['long-shift'] = 4;
    expect(offlineParams(s, content).capS).toBe(24 * H);
  });

  it('Night Crew adds 10 points per level, capped at 100%', () => {
    const s = createInitialState({ now: 0 });
    s.prismPerks['night-crew'] = 3;
    expect(offlineParams(s, content).rate).toBeCloseTo(0.8);
    s.prismPerks['night-crew'] = 9;
    expect(offlineParams(s, content).rate).toBe(1);
  });

  it('Tide family set adds 4 h; a partial family does not', () => {
    const s = createInitialState({ now: 0 });
    for (const g of tideGems.slice(0, 2))
      s.collection[g.id] = { stars: 0, overflow: 0, firstFound: 1, seen: true, radiant: false };
    expect(offlineParams(s, content).capS).toBe(8 * H);
    s.collection['tide-3'] = { stars: 0, overflow: 0, firstFound: 1, seen: true, radiant: false };
    expect(offlineParams(s, content).capS).toBe(12 * H);
  });

  it('Hourglass Sand relic sets rate to 100%', () => {
    const s = createInitialState({ now: 0 });
    s.collection['hourglass-shard'] = {
      stars: 0,
      overflow: 0,
      firstFound: 1,
      seen: true,
      radiant: false,
    };
    expect(offlineParams(s, content).rate).toBe(1);
  });

  it("Sleeper's Pillow adds 8 h to the cap", () => {
    const s = createInitialState({ now: 0 });
    s.collection['sleepers-pillow'] = {
      stars: 0,
      overflow: 0,
      firstFound: 1,
      seen: true,
      radiant: false,
    };
    expect(offlineParams(s, content).capS).toBe(16 * H);
  });

  it("Tinker's Gear halves the Mk II interval", () => {
    const s = createInitialState({ now: 0 });
    s.prismPerks['auto-opener-mk2'] = 1;
    s.collection['tinkers-gear'] = {
      stars: 0,
      overflow: 0,
      firstFound: 1,
      seen: true,
      radiant: false,
    };
    expect(offlineParams(s, content).autoOpenIntervalS).toBe(5);
  });

  it('Auto-Opener Mk II exposes its interval', () => {
    const s = createInitialState({ now: 0 });
    s.prismPerks['auto-opener-mk2'] = 1;
    expect(offlineParams(s, content).autoOpenIntervalS).toBe(10);
  });
});

describe('computeOffline', () => {
  it('dust = elapsed x incomeAtSave x rate', () => {
    const r = computeOffline(away(), T0 + 2 * H * 1000, content);
    expect(r.awayS).toBe(2 * H);
    expect(r.elapsedS).toBe(2 * H);
    expect(r.dust).toBe(2 * H * 100 * 0.5);
    expect(r.opened).toEqual([]);
  });

  it('clamps elapsed to the cap but reports the real time away', () => {
    const r = computeOffline(away(), T0 + 30 * H * 1000, content);
    expect(r.awayS).toBe(30 * H);
    expect(r.elapsedS).toBe(8 * H);
    expect(r.dust).toBe(8 * H * 100 * 0.5);
    expect(computeOfflineBudget(away(), T0 + 30 * H * 1000, content).capped).toBe(true);
  });

  it('uses income sampled at save time, not the state income', () => {
    const s = away();
    s.run.mines = 999; // a recompute would use this; offline must not
    const r = computeOffline(s, T0 + 1000 * 1000, content);
    expect(r.dust).toBe(1000 * 100 * 0.5);
  });

  it('never goes negative when the clock moved backwards', () => {
    const r = computeOffline(away(), T0 - 5000, content);
    expect(r).toEqual({
      elapsedS: 0,
      awayS: 0,
      dust: 0,
      opened: [],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });
  });

  it('zero income yields zero dust', () => {
    expect(computeOffline(away(undefined, 0), T0 + H * 1000, content).dust).toBe(0);
  });

  it('applies the full perk and relic stack', () => {
    const s = away();
    s.prismPerks['long-shift'] = 2; // 16 h cap
    s.collection['hourglass-shard'] = {
      stars: 0,
      overflow: 0,
      firstFound: 1,
      seen: true,
      radiant: false,
    };
    const r = computeOffline(s, T0 + 20 * H * 1000, content);
    expect(r.elapsedS).toBe(16 * H);
    expect(r.dust).toBe(16 * H * 100 * 1);
  });

  it('counts offline packs only with Auto-Opener Mk II, bounded by the queue', () => {
    const s = away();
    s.packQueue = [queuedPack('rough'), queuedPack('rough'), queuedPack('rough')];
    expect(computeOfflineBudget(s, T0 + 100_000, content).packsToOpen).toBe(0);
    s.prismPerks['auto-opener-mk2'] = 1;
    expect(computeOfflineBudget(s, T0 + 25_000, content).packsToOpen).toBe(2);
    expect(computeOfflineBudget(s, T0 + 100_000, content).packsToOpen).toBe(3);
  });

  it('works with the empty placeholder catalog', () => {
    const empty: Content = { ...content, gems: [], prismPerks: [] };
    const r = computeOffline(away(), T0 + H * 1000, empty);
    expect(r.dust).toBe(H * 100 * 0.5);
  });

  it('family and rarity constants referenced by the fixtures exist', () => {
    expect(FAMILIES).toContain('tide');
    expect(RARITIES).toContain('mythic');
  });
});

describe('Return Haul preview (X7)', () => {
  it('lists one unsealed pack per 2 h away, capped, one tier under the best unlocked', async () => {
    const { CONTENT } = await import('@facet/content');
    const s = createInitialState({ now: 0 });
    s.run.unlockedTiers = ['rough', 'polished', 'brilliant'];
    const r = computeOffline(s, 5 * H * 1000, CONTENT);
    expect(r.haul).toEqual([
      { tier: 'polished', seal: null, family: null, source: 'haul' },
      { tier: 'polished', seal: null, family: null, source: 'haul' },
    ]);
    expect(computeOffline(s, 100 * H * 1000, CONTENT).haul).toHaveLength(4);
  });
});
