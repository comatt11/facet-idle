import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createInitialState, phase1FixtureState, queuedPack, SCHEMA_VERSION } from '@facet/engine';
import type { GameState } from '@facet/engine';
import { createMemoryAdapter, deserialize, serialize, validateState } from './index';

const richState = (): GameState => {
  const s = createInitialState({ now: 1_700_000_000_000, seed: 42 });
  s.currencies.dust = 1234.5;
  s.currencies.keys = 2;
  s.packQueue = [queuedPack('rough'), queuedPack('polished')];
  s.collection['ember-ruby'] = {
    stars: 2,
    overflow: 0,
    firstFound: 1_700_000_001_000,
    seen: false,
    radiant: false,
  };
  s.collection['tide-sapphire'] = {
    stars: 5,
    overflow: 3,
    firstFound: 1_700_000_002_000,
    seen: true,
    radiant: false,
  };
  s.pity.royal = 7;
  s.prismPerks['long-shift'] = 2;
  s.prismsEarnedFromScore = 3;
  s.refines = 1;
  s.achievements = ['first-pack'];
  s.run.upgrades['deeper-shafts'] = 4;
  s.run.bonusSlotUsed['ember'] = true;
  s.run.unlockedTiers = ['rough', 'polished'];
  s.settings.reducedMotion = true;
  s.stats.playTimeS = 3600;
  return s;
};

describe('serialize / deserialize', () => {
  it('round-trips a fresh state', () => {
    const s = createInitialState({ now: 1 });
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state).toEqual(s);
      expect(r.migratedFrom).toBeNull();
    }
  });

  it('round-trips a populated state exactly, including RNG state and fractional dust', () => {
    const s = richState();
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toEqual(s);
  });

  it('serialized output is plain JSON with the schema version', () => {
    const parsed = JSON.parse(serialize(createInitialState({ now: 1 }))) as {
      schemaVersion: number;
    };
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('reports corrupt on bad JSON and keeps the raw text', () => {
    const r = deserialize('{not json');
    expect(r).toMatchObject({ ok: false, reason: 'corrupt', raw: '{not json' });
  });

  it('reports corrupt on non-object JSON', () => {
    expect(deserialize('[1,2]')).toMatchObject({ ok: false, reason: 'corrupt' });
    expect(deserialize('null')).toMatchObject({ ok: false, reason: 'corrupt' });
  });

  it('reports invalid with a path when a field is wrong', () => {
    const s = richState() as unknown as Record<string, unknown>;
    (s.currencies as Record<string, unknown>).dust = 'lots';
    const r = deserialize(JSON.stringify(s));
    expect(r.ok).toBe(false);
    if (!r.ok && r.reason === 'invalid') expect(r.error).toContain('currencies.dust');
  });

  it('refuses a save from a newer schema', () => {
    const s = { ...createInitialState({ now: 1 }), schemaVersion: SCHEMA_VERSION + 5 };
    const r = deserialize(JSON.stringify(s));
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
    if (!r.ok && r.reason === 'invalid') expect(r.error).toContain('newer');
  });
});

describe('validateState', () => {
  it('accepts a valid state', () => {
    expect(validateState(richState())).toEqual([]);
  });

  it('accepts a 7-slot ring (Seventh Hardpoint), rejects 5 and 8', () => {
    const ring = (n: number) => {
      const s = richState();
      s.emplacements = { ...s.emplacements, loadout: Array.from({ length: n }, () => null) };
      return validateState(s);
    };
    expect(ring(7)).toEqual([]);
    expect(ring(5)).toEqual([expect.stringContaining('emplacements.loadout')]);
    expect(ring(8)).toEqual([expect.stringContaining('emplacements.loadout')]);
  });

  it('rejects non-objects', () => {
    expect(validateState(null)).toEqual(['root: not an object']);
    expect(validateState('x')).toEqual(['root: not an object']);
  });

  it('lists every broken field', () => {
    const s = richState() as unknown as Record<string, unknown>;
    delete s.stats;
    (s.run as Record<string, unknown>).mines = -1;
    (s.rng as Record<string, unknown>).s = [1, 2, 3];
    s.packQueue = [queuedPack('rough'), { ...queuedPack('rough'), tier: 'golden' as 'rough' }];
    const errors = validateState(s);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('stats'),
        expect.stringContaining('run.mines'),
        expect.stringContaining('rng.s'),
        expect.stringContaining('packQueue[1]'),
      ]),
    );
  });

  it('rejects NaN and Infinity', () => {
    const s = richState() as unknown as Record<string, unknown>;
    (s.currencies as Record<string, unknown>).dust = Number.NaN;
    s.incomeAtSave = Number.POSITIVE_INFINITY;
    const errors = validateState(s);
    expect(errors.some((e) => e.startsWith('currencies.dust'))).toBe(true);
    expect(errors.some((e) => e.startsWith('incomeAtSave'))).toBe(true);
  });

  it('tolerates unknown gem and upgrade ids (catalog may grow)', () => {
    const s = richState();
    s.collection['future-gem'] = {
      stars: 0,
      overflow: 0,
      firstFound: 1,
      seen: true,
      radiant: false,
    };
    s.run.upgrades['future-node'] = 1;
    expect(validateState(s)).toEqual([]);
  });
});

describe('memory adapter', () => {
  it('round-trips', () => {
    const a = createMemoryAdapter();
    a.set('k', 'v');
    expect(a.get('k')).toBe('v');
    a.remove('k');
    expect(a.get('k')).toBeNull();
  });
});

describe('Phase 1 fields', () => {
  it('a fully populated Phase 1 state validates and round-trips', () => {
    const s = phase1FixtureState(CONTENT, { lode: { depth: 30, boss: 'fighting' } });
    expect(validateState(s)).toEqual([]);
    const r = deserialize(serialize(s));
    expect(r.ok && r.state).toEqual(s);
  });
});
