import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId } from '@facet/content';
import { CONTENT, HARDPOINT_OPEN_DEPTH } from '@facet/content';
import { ActionError } from '../errors';
import { computeMods } from '../mods';
import { createInitialState } from '../state';
import { createStore } from '../store';
import type { GameState } from '../types';
import { lodeBaseHp } from './lode';
import { trophyCount } from './emplacements';

const T0 = 1_700_000_000_000;
const ULT_S = 15 * 60;

type Ring = (EmplacementTypeId | null)[];
const ALL: EmplacementTypeId[] = ['gatling', 'railgun', 'orbital', 'smelter', 'beacon', 'tesla'];

/** Put the run on a normal lode at `depth` (full HP). */
function atDepth(s: GameState, depth: number): void {
  const hp = lodeBaseHp(depth);
  s.run.lode = { ...s.run.lode, depth, hp, maxHp: hp, boss: null, farming: false, trait: 'plain' };
}

/** A ring with every slot open (run depth 301) unless `depth` says otherwise. */
function ringState(
  loadout: Ring,
  patch: (s: GameState) => void = () => {},
  depth = 301,
): GameState {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  atDepth(s, depth);
  const l = [...loadout];
  while (l.length < 6) l.push(null);
  s.emplacements = { loadout: l, unlocked: [...ALL] };
  s.run.battery.openSeen = HARDPOINT_OPEN_DEPTH.filter((d) => depth >= d).length;
  patch(s);
  return s;
}

const EVENTS = [
  'hardpoint.open',
  'emplacement.placed',
  'emplacement.unlocked',
  'ult.ready',
  'ult.fire',
  'ult.end',
  'boss.win',
] as const;

function makeStore(s: GameState) {
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  const log: { name: string; payload: unknown }[] = [];
  for (const name of EVENTS) store.events.on(name, (payload) => log.push({ name, payload }));
  return { store, log };
}

const dmg = (loadout: Ring, patch?: (s: GameState) => void) =>
  computeMods(ringState(loadout, patch), CONTENT).damage;

/** Fill a slot's ult charge. */
const charged = (slots: number[]) => (s: GameState) => {
  s.run.battery.ultCharge = s.emplacements.loadout.map((_, i) => (slots.includes(i) ? 1 : 0));
  s.run.battery.ultTypes = [...s.emplacements.loadout];
};

describe('slots open every 50 depths of the run', () => {
  it('opens slot i at depth 50 x (i + 1) and closes on Refine', () => {
    const open = (depth: number) => {
      const { store } = makeStore(ringState(['gatling'], () => {}, depth));
      return store.derived.emplacements.value.openCount;
    };
    expect(open(1)).toBe(0);
    expect(open(49)).toBe(0);
    expect(open(50)).toBe(1);
    expect(open(149)).toBe(2);
    expect(open(300)).toBe(6);
    const { store } = makeStore(ringState(['gatling'], () => {}, 120));
    expect(store.derived.emplacements.value.hardpoints.map((h) => h.opensAt)).toEqual([
      50, 100, 150, 200, 250, 300,
    ]);
  });

  it('emits hardpoint.open when the run reaches a slot depth', () => {
    const s = ringState(['gatling'], () => {}, 49);
    s.run.lode.hp = 1;
    const { store, log } = makeStore(s);
    store.actions.tick(0.5);
    store.actions.tick(0.1);
    expect(store.state.value.run.lode.depth).toBeGreaterThanOrEqual(50);
    expect(log.filter((e) => e.name === 'hardpoint.open').map((e) => e.payload)).toEqual([
      { slot: 0 },
    ]);
  });
});

describe('passives', () => {
  it('an empty ring is neutral', () => {
    const d = dmg([]);
    expect(d.mult).toBe(1);
    expect(d.coreDustMult).toBe(1);
  });

  it('Gatling: x2 at rest, x4 at full spin; spin kept through breaks', () => {
    expect(dmg(['gatling'], (s) => (s.run.battery.gatlingSpinS = 0)).mult).toBeCloseTo(2, 9);
    expect(dmg(['gatling'], (s) => (s.run.battery.gatlingSpinS = 10)).mult).toBeCloseTo(3, 9);
    expect(dmg(['gatling'], (s) => (s.run.battery.gatlingSpinS = 99)).mult).toBeCloseTo(4, 9);
    const { store } = makeStore(
      ringState(
        ['gatling'],
        (s) => {
          s.run.battery.gatlingSpinS = 0;
          s.run.lode.hp = 1;
        },
        51,
      ),
    );
    for (let i = 0; i < 25; i++) store.actions.tick(1);
    expect(store.state.value.stats.lodesBroken).toBeGreaterThan(0);
    expect(store.state.value.run.battery.gatlingSpinS).toBe(20);
  });

  it('copies add at 1 / 0.7 and Beacon boosts its neighbours by 50%', () => {
    const two = dmg(['gatling', 'gatling'], (s) => (s.run.battery.gatlingSpinS = 0)).mult;
    expect(two).toBeCloseTo(1 + 1 * 1.7, 9);
    const boosted = dmg(['gatling', 'beacon'], (s) => (s.run.battery.gatlingSpinS = 0)).mult;
    expect(boosted).toBeCloseTo(1 + 1 * 1.5, 9);
  });

  it('closed hardpoints do nothing', () => {
    const s = ringState([null, 'gatling'], () => {}, 60);
    expect(computeMods(s, CONTENT).damage.mult).toBe(1);
  });

  it('Orbital: x3 against bosses and overkill carry', () => {
    const d = dmg(['orbital']);
    expect(d.bossMult).toBeCloseTo(3, 9);
    expect(d.overkillCarry).toBe(true);
  });

  it('Smelter: lode Dust x3 and Shards x2', () => {
    const d = dmg(['smelter']);
    expect(d.coreDustMult).toBeCloseTo(3, 9);
    expect(d.shardMult).toBeCloseTo(2, 9);
  });

  it('Tesla Coil: +1% damage per turret this run', () => {
    expect(dmg(['tesla'], (s) => (s.run.mines = 40)).mult).toBeCloseTo(1.4, 9);
    expect(dmg(['tesla'], (s) => (s.run.mines = 300)).mult).toBeCloseTo(4, 9);
  });

  it('Railgun: a slug every 4 s removes 6% of max HP, 2% on a boss', () => {
    const s = ringState(['railgun'], (x) => {
      x.run.mines = 0;
      x.run.battery.railgunInS = 4;
    });
    const { store } = makeStore(s);
    const max = store.state.value.run.lode.maxHp;
    store.actions.tick(3.9);
    expect(store.state.value.run.lode.hp).toBe(max);
    store.actions.tick(0.2);
    expect(store.state.value.run.lode.hp).toBeCloseTo(max * 0.94, 3);
    expect(store.derived.emplacements.value.railgunInS).toBeCloseTo(3.9, 6);
  });
});

describe('ult charge', () => {
  it('charges in 15 min of open, manned run time; Beacon neighbours 50% faster', () => {
    const { store, log } = makeStore(
      ringState(['railgun', 'beacon', 'gatling', 'tesla'], (s) => (s.run.mines = 0)),
    );
    for (let i = 0; i < 10; i++) store.actions.tick(60);
    store.actions.tick(1);
    const hp = store.derived.emplacements.value.hardpoints;
    expect(hp[3]!.ultCharge).toBeCloseTo(601 / ULT_S, 6);
    expect(hp[0]!.ultCharge).toBeCloseTo(1, 6);
    expect(hp[0]!.ultReady).toBe(true);
    expect(hp[4]!.ultCharge).toBe(0);
    expect(hp[4]!.ultInS).toBeNull();
    const ready = log.filter((e) => e.name === 'ult.ready').map((e) => e.payload);
    expect(ready).toContainEqual({ slot: 0, type: 'railgun' });
    expect(ready).toContainEqual({ slot: 2, type: 'gatling' });
  });

  it('a new type in the slot starts empty', () => {
    const { store } = makeStore(ringState(['gatling', 'tesla'], charged([0])));
    expect(store.derived.emplacements.value.hardpoints[0]!.ultReady).toBe(true);
    store.actions.setHardpoint(0, 'orbital');
    expect(store.derived.emplacements.value.hardpoints[0]!.ultCharge).toBe(0);
    expect(store.derived.emplacements.value.hardpoints[1]!.ultCharge).toBe(0);
  });

  it('refuses an empty, closed or uncharged slot', () => {
    const { store } = makeStore(ringState(['gatling', null, 'tesla'], charged([0]), 60));
    expect(() => store.actions.fireUlt(1)).toThrow(ActionError);
    expect(() => store.actions.fireUlt(2)).toThrow(/not open/);
    expect(() => store.actions.fireUlt(9)).toThrow(ActionError);
    store.actions.fireUlt(0);
    expect(() => store.actions.fireUlt(0)).toThrow(/charging/);
  });
});

describe('ults', () => {
  it('Bullet Storm: 15 s of x40 damage, then ult.end', () => {
    const s = ringState(['gatling'], (x) => {
      charged([0])(x);
      x.run.battery.gatlingSpinS = 0;
    });
    const { store, log } = makeStore(s);
    const before = computeMods(store.state.value, CONTENT).damage.mult;
    store.actions.fireUlt(0);
    expect(computeMods(store.state.value, CONTENT).damage.mult).toBeCloseTo(before * 40, 6);
    expect(store.derived.emplacements.value.activeUlts).toEqual([
      { type: 'gatling', leftS: 15, durationS: 15 },
    ]);
    expect(log.find((e) => e.name === 'ult.fire')!.payload).toMatchObject({
      slot: 0,
      type: 'gatling',
      durationS: 15,
    });
    for (let i = 0; i < 16; i++) store.actions.tick(1);
    expect(store.derived.emplacements.value.activeUlts).toEqual([]);
    expect(log.filter((e) => e.name === 'ult.end')).toHaveLength(1);
  });

  it('Piercer: breaks 10 lodes at once with their drops', () => {
    const s = ringState(['railgun'], charged([0]), 51);
    const { store, log } = makeStore(s);
    const dust = store.state.value.currencies.dust;
    store.actions.fireUlt(0);
    expect(store.state.value.run.lode.depth).toBe(60);
    expect(store.state.value.currencies.dust).toBeGreaterThan(dust);
    expect(log.find((e) => e.name === 'ult.fire')!.payload).toMatchObject({ lodes: 9 });
  });

  it('Piercer on a boss takes 80% of its HP', () => {
    const s = ringState(['railgun'], charged([0]), 60);
    const { store } = makeStore(s);
    store.actions.fireUlt(0);
    const lode = store.state.value.run.lode;
    expect(lode.boss).not.toBeNull();
    expect(lode.hp / lode.maxHp).toBeCloseTo(0.2, 6);
  });

  it('Starfall wins a boss fight outright', () => {
    const s = ringState(['orbital'], charged([0]), 60);
    const { store, log } = makeStore(s);
    store.actions.fireUlt(0);
    expect(store.state.value.run.lode.depth).toBe(61);
    expect(log.some((e) => e.name === 'boss.win')).toBe(true);
    expect(log.find((e) => e.name === 'ult.fire')!.payload).toMatchObject({ bossWon: true });
  });

  it('Gold Rush: x10 lode Dust and Shards for 60 s', () => {
    const s = ringState(['smelter'], charged([0]));
    const { store } = makeStore(s);
    store.actions.fireUlt(0);
    const d = computeMods(store.state.value, CONTENT).damage;
    expect(d.coreDustMult).toBeCloseTo(30, 6);
    expect(d.shardMult).toBeCloseTo(20, 6);
  });

  it('Overdrive fills half of every other manned ult', () => {
    const s = ringState(['beacon', 'gatling', 'tesla'], charged([0]));
    const { store } = makeStore(s);
    store.actions.fireUlt(0);
    const hp = store.derived.emplacements.value.hardpoints;
    expect(hp[0]!.ultCharge).toBe(0);
    expect(hp[1]!.ultCharge).toBeCloseTo(0.5, 9);
    expect(hp[2]!.ultCharge).toBeCloseTo(0.5, 9);
    expect(hp[3]!.ultCharge).toBe(0);
  });

  it('Storm Cage stops the boss timer and multiplies damage x12', () => {
    const s = ringState(
      ['tesla'],
      (x) => {
        charged([0])(x);
        x.run.mines = 1;
      },
      60,
    );
    const { store } = makeStore(s);
    store.actions.tick(0.01);
    const fight = () => store.state.value.run.lode.boss!;
    const t0 = fight().timeLeftS;
    const base = computeMods(store.state.value, CONTENT).damage.mult;
    store.actions.fireUlt(0);
    expect(computeMods(store.state.value, CONTENT).damage.mult).toBeCloseTo(base * 12, 6);
    for (let i = 0; i < 20; i++) store.actions.tick(1);
    expect(fight().timeLeftS).toBeCloseTo(t0, 3);
    for (let i = 0; i < 10; i++) store.actions.tick(1);
    expect(fight().timeLeftS).toBeLessThan(t0 - 4);
  });
});

describe('unlocks', () => {
  it('a fresh game has Gatling and Railgun only', () => {
    const { store } = makeStore(createInitialState({ now: T0, seed: 1 }));
    expect(store.derived.emplacements.value.unlocked).toEqual(['gatling', 'railgun']);
    expect(store.derived.emplacements.value.locked.map((l) => l.progress)).toEqual([0, 0, 0, 0]);
  });

  it('depth record, trophies and Refines unlock types once', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 100;
    s.refines = 3;
    const trophies = CONTENT.achievements.filter((a) => a.track !== undefined).slice(0, 15);
    s.achievements = trophies.map((a) => a.id);
    expect(trophyCount(s, CONTENT)).toBe(15);
    const { store, log } = makeStore(s);
    store.actions.tick(0.1);
    store.actions.tick(0.1);
    expect(store.state.value.emplacements.unlocked).toEqual([
      'gatling',
      'railgun',
      'orbital',
      'smelter',
      'beacon',
    ]);
    expect(log.filter((e) => e.name === 'emplacement.unlocked')).toHaveLength(3);
  });

  it('Tesla Coil is bought once with 6 Prisms after depth record 150', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    s.records.bestDepth = 149;
    s.currencies.prisms = 10;
    const { store, log } = makeStore(s);
    expect(() => store.actions.unlockEmplacement('tesla')).toThrow(ActionError);
    expect(() => store.actions.unlockEmplacement('railgun')).toThrow(/not bought/);
    store.actions.replaceState({
      ...store.state.value,
      records: { ...store.state.value.records, bestDepth: 150 },
    });
    store.actions.unlockEmplacement('tesla');
    expect(store.state.value.currencies.prisms).toBe(4);
    expect(log.at(-1)).toEqual({ name: 'emplacement.unlocked', payload: { id: 'tesla' } });
    expect(() => store.actions.unlockEmplacement('tesla')).toThrow(/already/);
  });
});

describe('hardpoints', () => {
  it('setHardpoint places unlocked types, keeps picks for closed slots and emits once', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    atDepth(s, 50);
    const { store, log } = makeStore(s);
    store.actions.setHardpoint(0, 'railgun');
    store.actions.setHardpoint(0, 'railgun');
    store.actions.setHardpoint(3, 'gatling');
    expect(store.state.value.emplacements.loadout).toEqual([
      'railgun',
      null,
      null,
      'gatling',
      null,
      null,
    ]);
    expect(log.filter((e) => e.name === 'emplacement.placed')).toHaveLength(2);
    expect(store.derived.emplacements.value.hardpoints[3]!.strength).toBe(0);
    expect(() => store.actions.setHardpoint(1, 'orbital')).toThrow(/not unlocked/);
    expect(() => store.actions.setHardpoint(6, 'railgun')).toThrow(ActionError);
    store.actions.setHardpoint(0, null);
    expect(store.state.value.emplacements.loadout[0]).toBeNull();
  });

  it('Next-up names an empty open hardpoint, then a buyable Prism unlock', () => {
    const s = createInitialState({ now: T0, seed: 1 });
    atDepth(s, 51);
    const { store } = makeStore(s);
    const hp = () => store.derived.nextGoals.value.find((g) => g.kind === 'hardpoint');
    expect(hp()).toMatchObject({ reachable: true, screen: 'mine' });
    expect(hp()!.label).toMatch(/Hardpoint 1/);
    store.actions.setHardpoint(0, 'railgun');
    expect(hp()).toBeUndefined();
    store.actions.replaceState({
      ...store.state.value,
      records: { ...store.state.value.records, bestDepth: 150 },
      currencies: { ...store.state.value.currencies, prisms: 6 },
    });
    expect(hp()!.label).toBe('Unlock Tesla Coil for 6 Prisms');
  });

  it('no hardpoint goal before depth 50', () => {
    const { store } = makeStore(createInitialState({ now: T0, seed: 1 }));
    expect(store.derived.nextGoals.value.some((g) => g.kind === 'hardpoint')).toBe(false);
  });
});
