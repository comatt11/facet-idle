import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId } from '@facet/content';
import { CONTENT, HARDPOINT_OPEN_DEPTH } from '@facet/content';
import { computeMods } from '../mods';
import { freshBattery, createInitialState } from '../state';
import type { GameState } from '../types';
import {
  VETERANCY,
  chevronsFor,
  emplacementView,
  ringChevrons,
  tickVeterancy,
} from './emplacements';

const T0 = 1_700_000_000_000;
const ALL: EmplacementTypeId[] = ['railgun', 'gatling', 'orbital', 'smelter', 'beacon', 'tesla'];

function ring(loadout: (EmplacementTypeId | null)[], depth = 300): GameState {
  const s = createInitialState({ now: T0, seed: 3 });
  s.run.mines = 30;
  s.run.lode.depth = depth;
  const l = [...loadout];
  while (l.length < 6) l.push(null);
  s.emplacements = { loadout: l, unlocked: [...ALL] };
  return s;
}

const breakLodes = (s: GameState, n: number) => {
  s.stats.lodesBroken += n;
  tickVeterancy(s);
};

describe('hardpoint veterancy', () => {
  it('chevrons follow the thresholds', () => {
    expect(chevronsFor(0)).toBe(0);
    const t = VETERANCY.thresholds;
    expect(chevronsFor(t[0]! - 1)).toBe(0);
    expect(chevronsFor(t[0]!)).toBe(1);
    expect(chevronsFor(t[t.length - 1]!)).toBe(t.length);
    expect(chevronsFor(1e9)).toBe(t.length);
  });

  it('counts lodes broken only in open, manned slots', () => {
    // Two slots open: slot 2 holds a type but is closed.
    const s = ring(['railgun', null, 'orbital'], HARDPOINT_OPEN_DEPTH[1]);
    tickVeterancy(s);
    breakLodes(s, 20);
    const v = emplacementView(s, CONTENT, computeMods(s, CONTENT));
    expect(v.hardpoints[0]!.vetLodes).toBe(20);
    expect(v.hardpoints[0]!.chevrons).toBe(chevronsFor(20));
    expect(v.hardpoints[1]!.vetLodes).toBe(0);
    expect(v.hardpoints[1]!.nextChevronAt).toBeNull();
    expect(v.hardpoints[2]!.vetLodes).toBe(0);
  });

  it('swapping the type restarts the slot; keeping it does not', () => {
    const s = ring(['railgun', 'gatling']);
    tickVeterancy(s);
    breakLodes(s, 50);
    s.emplacements = { ...s.emplacements, loadout: ['orbital', 'gatling', null, null, null, null] };
    breakLodes(s, 5);
    const v = emplacementView(s, CONTENT, computeMods(s, CONTENT));
    expect(v.hardpoints[0]!.vetLodes).toBe(5);
    expect(v.hardpoints[1]!.vetLodes).toBe(55);
  });

  it('each chevron on the ring adds damage; a fresh run has none', () => {
    const s = ring(['railgun', 'gatling']);
    const base = computeMods(s, CONTENT).damage.mult;
    tickVeterancy(s);
    breakLodes(s, VETERANCY.thresholds[1]!);
    expect(ringChevrons(s)).toBe(4);
    const up = computeMods(s, CONTENT).damage.mult;
    expect(up / base).toBeCloseTo(1 + 4 * VETERANCY.damagePerChevron, 6);
    s.run.battery = freshBattery();
    expect(ringChevrons(s)).toBe(0);
  });

  it('a save without veterancy fields starts at zero, the first tick counts nothing', () => {
    const s = ring(['railgun']);
    s.stats.lodesBroken = 400;
    expect(ringChevrons(s)).toBe(0);
    tickVeterancy(s);
    expect(s.run.battery.vetLodes?.[0]).toBe(0);
    expect(s.run.battery.vetBroken).toBe(400);
  });
});
