import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId } from '@facet/content';
import { CONTENT } from '@facet/content';
import { ActionError } from '../errors';
import { computeMods } from '../mods';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import { trophyCount } from './emplacements';

const T0 = 1_700_000_000_000;

it('stack cap holds at a high crit rate', () => {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  s.emplacements = {
    loadout: ['prism-lance', null, null, null, null, null],
    unlocked: ['prism-lance'],
  };
  s.run.upgrades['crit-cores'] = 10;
  s.run.upgrades['deeper-shafts'] = 40;
  s.run.upgrades['twin-barrels'] = 1;
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  for (let i = 0; i < 100; i++) store.actions.tick(1);
  expect(store.state.value.run.battery.lanceStacks).toBeLessThanOrEqual(25);
  expect(store.state.value.run.battery.lanceStacks).toBeGreaterThan(24.9);
});

type Ring = (EmplacementTypeId | null)[];
const ALL: EmplacementTypeId[] = [
  'lancer',
  'gatling',
  'mortar',
  'prospector',
  'resonator',
  'prism-lance',
];

function ringState(loadout: Ring, patch: (s: GameState) => void = () => {}): GameState {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  const l = [...loadout];
  while (l.length < 6) l.push(null);
  s.emplacements = { loadout: l, unlocked: [...ALL] };
  patch(s);
  return s;
}

function makeStore(s: GameState) {
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  const log: { name: string; payload: unknown }[] = [];
  for (const name of ['hardpoint.open', 'emplacement.placed', 'emplacement.unlocked'] as const)
    store.events.on(name, (payload) => log.push({ name, payload }));
  return { store, log };
}

const dmg = (loadout: Ring, patch?: (s: GameState) => void) =>
  computeMods(ringState(loadout, patch), CONTENT).damage;

describe('emplacement damage mods', () => {
  it('an empty ring is neutral', () => {
    expect(dmg([])).toEqual(computeMods(createInitialState(), CONTENT).damage);
  });

  it('Lancer: +20% damage and x3 against bosses per full copy; copies add', () => {
    const one = dmg(['lancer']);
    expect(one.mult).toBeCloseTo(1.2, 9);
    expect(one.bossMult).toBeCloseTo(3, 9);
    const two = dmg(['lancer', 'lancer']);
    expect(two.mult).toBeCloseTo(1 + 0.2 * 1.7, 9);
    expect(two.bossMult).toBeCloseTo(1 + 2 * 1.7, 9);
  });

  it('closed hardpoints do nothing', () => {
    const d = dmg(['lancer', 'lancer'], (s) => (s.run.mines = 9));
    expect(d.mult).toBeCloseTo(1.2, 9);
  });

  it('Resonator boosts its neighbours by 50%', () => {
    const d = dmg(['lancer', 'resonator']);
    expect(d.mult).toBeCloseTo(1.3, 9);
    expect(d.bossMult).toBeCloseTo(4, 9);
  });

  it('Mortar: overkill carry and +50% under 25% HP', () => {
    const d = dmg(['mortar']);
    expect(d.overkillCarry).toBe(true);
    expect(d.lowHpBelow).toBe(0.25);
    expect(d.lowHpMult).toBeCloseTo(1.5, 9);
    expect(d.mult).toBe(1);
  });

  it('Prospector: lode Shards x2 and +5 points to Rich and Shardbearing', () => {
    const d = dmg(['prospector']);
    expect(d.shardMult).toBeCloseTo(2, 9);
    expect(d.traitWeightBonus.rich).toBeCloseTo(0.05, 9);
    expect(d.traitWeightBonus.shardbearing).toBeCloseTo(0.05, 9);
    expect(d.mult).toBe(1);
  });

  it('Gatling adds its live ramp, capped at +100%', () => {
    const half = dmg(['gatling'], (s) => (s.run.battery.gatlingRampS = 5));
    expect(half.mult).toBeCloseTo(1.5, 9);
    const capped = dmg(['gatling'], (s) => (s.run.battery.gatlingRampS = 60));
    expect(capped.mult).toBeCloseTo(2, 9);
  });

  it('Prism Lance stacks raise expected crit damage', () => {
    const patch = (s: GameState) => {
      s.run.upgrades['crit-cores'] = 5; // 15% crit at x4
      s.run.battery.lanceStacks = 25;
    };
    const d = dmg(['prism-lance'], patch);
    const c = 0.15;
    const base = 1 - c + c * 4;
    expect(d.mult).toBeCloseTo((base + c * 0.5) / base, 9);
    // No crit chance: stacks do nothing.
    expect(dmg(['prism-lance'], (s) => (s.run.battery.lanceStacks = 25)).mult).toBe(1);
  });
});

describe('battery tick', () => {
  it('Gatling ramps on one lode and restarts when a lode breaks', () => {
    const { store } = makeStore(ringState(['gatling']));
    store.actions.tick(3);
    store.actions.tick(1);
    const b = store.state.value.run.battery;
    const broken = store.state.value.stats.lodesBroken;
    if (b.gatlingLode === broken) expect(b.gatlingRampS).toBeGreaterThan(0);
    expect(store.derived.emplacements.value.gatlingBonus).toBeCloseTo(
      Math.min(1, b.gatlingRampS * 0.1),
      9,
    );
    // Force a "break" by moving the counter.
    store.actions.replaceState({
      ...store.state.value,
      stats: { ...store.state.value.stats, lodesBroken: broken + 1 },
      run: { ...store.state.value.run, battery: { ...b, gatlingRampS: 8 } },
    });
    store.actions.tick(0.5);
    expect(store.state.value.run.battery.gatlingRampS).toBeCloseTo(0.5, 9);
    expect(store.state.value.run.battery.gatlingLode).toBe(broken + 1);
  });

  it('Gatling ramp stops at the cap', () => {
    const { store } = makeStore(
      ringState(['gatling'], (s) => {
        s.run.mines = 5;
        s.currencies.dust = 0;
      }),
    );
    for (let i = 0; i < 30; i++) store.actions.tick(1);
    expect(store.state.value.run.battery.gatlingRampS).toBeLessThanOrEqual(10);
  });

  it('Prism Lance stacks settle at crit rate x 10 s, cap at 25 and clear when removed', () => {
    const { store } = makeStore(
      ringState(['prism-lance'], (s) => {
        s.run.upgrades['crit-cores'] = 5;
        s.run.upgrades['deeper-shafts'] = 10;
        s.run.upgrades['twin-barrels'] = 1;
      }),
    );
    store.actions.tick(0.1);
    const first = store.state.value.run.battery.lanceStacks;
    expect(first).toBeGreaterThan(0);
    expect(store.state.value.run.battery.lanceLeftS).toBe(10);
    for (let i = 0; i < 200; i++) store.actions.tick(1);
    const f = store.derived.turretFire.value;
    const settled = Math.min(25, f.shotsPerS * f.boltsPerShot * f.critChance * 10);
    expect(settled).toBeGreaterThan(1);
    expect(store.state.value.run.battery.lanceStacks).toBeCloseTo(settled, 6);
    expect(store.derived.emplacements.value.lanceStacks).toBeCloseTo(settled, 6);
    store.actions.setHardpoint(0, null);
    store.actions.tick(0.1);
    expect(store.state.value.run.battery.lanceStacks).toBe(0);
  });
});

describe('unlocks', () => {
  it('a fresh game has Lancer and Gatling only', () => {
    const { store } = makeStore(createInitialState({ now: T0, seed: 1 }));
    expect(store.derived.emplacements.value.unlocked).toEqual(['lancer', 'gatling']);
    expect(store.derived.emplacements.value.locked.map((l) => l.progress)).toEqual([0, 0, 0, 0]);
  });

  it('depth record, trophies and Refines unlock types once', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 50;
    s.refines = 3;
    const trophies = CONTENT.achievements.filter((a) => a.track !== undefined).slice(0, 15);
    s.achievements = trophies.map((a) => a.id);
    expect(trophyCount(s, CONTENT)).toBe(15);
    const { store, log } = makeStore(s);
    store.actions.tick(0.1);
    store.actions.tick(0.1);
    expect(store.state.value.emplacements.unlocked).toEqual([
      'lancer',
      'gatling',
      'mortar',
      'prospector',
      'resonator',
    ]);
    expect(log.filter((e) => e.name === 'emplacement.unlocked')).toHaveLength(3);
  });

  it('shows progress toward each unlock', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 25;
    s.refines = 1;
    const { store } = makeStore(s);
    const p = Object.fromEntries(
      store.derived.emplacements.value.locked.map((l) => [l.id, l.progress]),
    );
    expect(p.mortar).toBeCloseTo(0.5, 9);
    expect(p.resonator).toBeCloseTo(1 / 3, 9);
    expect(p['prism-lance']).toBeCloseTo(0.125, 9);
  });

  it('Prism Lance is bought once with 6 Prisms after depth record 100', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 99;
    s.currencies.prisms = 10;
    const { store, log } = makeStore(s);
    expect(() => store.actions.unlockEmplacement('prism-lance')).toThrow(ActionError);
    expect(() => store.actions.unlockEmplacement('lancer')).toThrow(/not bought/);
    store.actions.replaceState({
      ...store.state.value,
      records: { ...store.state.value.records, bestDepth: 100 },
    });
    const lance = store.derived.emplacements.value.locked.find((l) => l.id === 'prism-lance')!;
    expect(lance).toMatchObject({ progress: 1, buyable: true });
    store.actions.unlockEmplacement('prism-lance');
    expect(store.state.value.currencies.prisms).toBe(4);
    expect(store.state.value.emplacements.unlocked).toContain('prism-lance');
    expect(log.at(-1)).toEqual({ name: 'emplacement.unlocked', payload: { id: 'prism-lance' } });
    expect(() => store.actions.unlockEmplacement('prism-lance')).toThrow(/already/);
  });

  it('Prism Lance needs the Prisms in hand', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 120;
    s.currencies.prisms = 5;
    const { store } = makeStore(s);
    expect(() => store.actions.unlockEmplacement('prism-lance')).toThrow(/Prisms/);
    expect(store.state.value.currencies.prisms).toBe(5);
  });
});

describe('hardpoints', () => {
  it('setHardpoint places unlocked types, keeps picks for closed slots and emits once', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.run.mines = 5;
    const { store, log } = makeStore(s);
    store.actions.setHardpoint(0, 'lancer');
    store.actions.setHardpoint(0, 'lancer');
    store.actions.setHardpoint(3, 'gatling');
    expect(store.state.value.emplacements.loadout).toEqual([
      'lancer',
      null,
      null,
      'gatling',
      null,
      null,
    ]);
    expect(log.filter((e) => e.name === 'emplacement.placed')).toHaveLength(2);
    expect(store.derived.emplacements.value.hardpoints[3]!.strength).toBe(0);
    expect(() => store.actions.setHardpoint(1, 'mortar')).toThrow(/not unlocked/);
    expect(() => store.actions.setHardpoint(6, 'lancer')).toThrow(ActionError);
    store.actions.setHardpoint(0, null);
    expect(store.state.value.emplacements.loadout[0]).toBeNull();
  });

  it('emits hardpoint.open when a turret purchase reaches a Seam', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.run.mines = 4;
    s.currencies.dust = 1e12;
    const { store, log } = makeStore(s);
    for (let i = 0; i < 6; i++) store.actions.buyMine();
    expect(store.state.value.run.mines).toBe(10);
    expect(log.filter((e) => e.name === 'hardpoint.open').map((e) => e.payload)).toEqual([
      { slot: 0 },
      { slot: 1 },
    ]);
  });

  it('Next-up names an empty open hardpoint, then a buyable Prism unlock', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.run.mines = 5;
    const { store } = makeStore(s);
    const hp = () => store.derived.nextGoals.value.find((g) => g.kind === 'hardpoint');
    expect(hp()).toMatchObject({ reachable: true, screen: 'mine' });
    expect(hp()!.label).toMatch(/Hardpoint 1/);
    store.actions.setHardpoint(0, 'lancer');
    expect(hp()).toBeUndefined();
    store.actions.replaceState({
      ...store.state.value,
      records: { ...store.state.value.records, bestDepth: 100 },
      currencies: { ...store.state.value.currencies, prisms: 6 },
    });
    expect(hp()!.label).toBe('Unlock Prism Lance for 6 Prisms');
  });

  it('no hardpoint goal before the first Seam', () => {
    const { store } = makeStore(createInitialState({ now: T0, seed: 1 }));
    expect(store.derived.nextGoals.value.some((g) => g.kind === 'hardpoint')).toBe(false);
  });
});
