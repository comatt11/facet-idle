/**
 * T10 balance guardrails for the turret expansion that hold without a long
 * simulation (plan: "Balance guardrails"). Lode HP grows x1.25 per depth, so a
 * damage multiplier x is worth log(x) / log(1.25) depths.
 */
import { describe, expect, it } from 'vitest';
import type { EmplacementTypeId, Family } from '@facet/content';
import { CONTENT, EMPLACEMENT_TYPES, LODE_TUNING } from '@facet/content';
import { plannedLoadout } from './balance';
import { computeMods } from './mods';
import { critBonusFactor, layerFamily, lodeDps } from './systems/lode';
import { turretFixtureState } from './turret-fixtures';
import type { GameState } from './types';

const depths = (x: number) => Math.log(x) / Math.log(1.25);

/** The maxed battery with the balance player's full ring, Gatling ramp and Lance stacks at cap. */
function ring(marks: number): GameState {
  const s = turretFixtureState(CONTENT, { preset: 'maxed', marks, sockets: [], volley: 'none' });
  const all = [...EMPLACEMENT_TYPES] as EmplacementTypeId[];
  s.emplacements = { unlocked: all, loadout: plannedLoadout(all) };
  s.run.battery.gatlingRampS = 1e6;
  s.run.battery.lanceStacks = 1e3;
  return s;
}

describe('Armory guardrail', () => {
  it('a full Mark V ring deals at most 3x the lode damage of the same ring at Mark I', () => {
    const dps = (mark: number) => {
      const s = ring(mark);
      return lodeDps(s, CONTENT, computeMods(s, CONTENT));
    };
    const ratio = dps(5) / dps(1);
    expect(ratio).toBeGreaterThan(2);
    expect(ratio).toBeLessThanOrEqual(3);
    expect(depths(ratio)).toBeLessThanOrEqual(5);
  });
});

describe('Socket guardrail', () => {
  // Three Radiant Mythics (24 points each) in the three damage elements, one of
  // them on its own layer (x1.5 points), against the same save with sockets empty.
  const families: Family[] = ['storm', 'lumen', 'umbra'];
  it.each(families)('three 24-point sockets are worth at most 4 depths (layer: %s)', (layer) => {
    const s = turretFixtureState(CONTENT, { preset: 'maxed', sockets: families, volley: 'ready' });
    for (const id of s.sockets.gems) if (id) s.collection[id]!.radiant = true;
    let d = 1;
    while (layerFamily(d) !== layer) d++;
    s.run.lode.depth = d;
    const empty = structuredClone(s);
    empty.sockets.gems = empty.sockets.gems.map(() => null);
    const m = computeMods(s, CONTENT);
    const m0 = computeMods(empty, CONTENT);
    const crit = critBonusFactor(m) / critBonusFactor(m0);
    const volley = m.damage.volleyMult / m0.damage.volleyMult;
    const v = m.volley!;
    // Ordinary lodes: Volleys on the Auto-Volley cycle.
    const lode = crit * (1 + (v.durationS / (v.intervalS + v.durationS)) * (volley - 1));
    // Boss walls: two banked Volleys inside a fight lengthened by Umbra.
    const fightS = LODE_TUNING.bossDurationS + m.damage.bossTimeS;
    const boss =
      crit *
      (1 + Math.min(1, (v.bank * v.durationS) / fightS) * (volley - 1)) *
      (fightS / (LODE_TUNING.bossDurationS + m0.damage.bossTimeS));
    expect(depths(lode)).toBeLessThanOrEqual(4);
    expect(depths(boss)).toBeLessThanOrEqual(4);
  });
});
