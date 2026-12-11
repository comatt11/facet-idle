import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { plannedLoadout, runBalance } from './balance';

// Regression guard for the Y7 (Phase 2) tuning: the balance player fills the
// hardpoint ring, follows the Prism plan and uses the Fusion Press.
// Full table: `npm run balance` (`--phase1` = the Phase 1 player).
describe('first-run pacing (seed 1, human-paced player with emplacements)', () => {
  const r = runBalance(CONTENT, 1, 1.6);
  const firstMinute = (tier: string) =>
    r.sim.samples.find((s) => s.highestTier === tier)?.elapsedS ?? Infinity;

  it('unlocks tiers near the design targets (Polished ~10, Brilliant ~25, Royal ~60 min)', () => {
    expect(firstMinute('polished') / 60).toBeLessThan(15);
    expect(firstMinute('brilliant') / 60).toBeGreaterThan(12);
    expect(firstMinute('brilliant') / 60).toBeLessThan(40);
    expect(firstMinute('royal') / 60).toBeGreaterThan(40);
    expect(firstMinute('royal') / 60).toBeLessThan(80);
  });

  it('first Refine lands between 45 and 100 minutes at depth 55-75 and grants 1 Prism', () => {
    const first = r.refines[0];
    expect(first).toBeDefined();
    expect(first!.hours * 60).toBeGreaterThan(45);
    expect(first!.hours * 60).toBeLessThan(100);
    expect(first!.prisms).toBe(1);
    expect(first!.depth).toBeGreaterThanOrEqual(55);
    // Lodes inside a layer are cheap, so a run sits at a boss wall: 60, or 70-ish past it.
    expect(first!.depth).toBeLessThanOrEqual(75);
  });

  it('opens 45-75 packs in the first hour, at least 15% of them free', () => {
    expect(r.firstHour.opens).toBeGreaterThanOrEqual(45);
    expect(r.firstHour.opens).toBeLessThanOrEqual(75);
    expect(r.firstHour.free / r.firstHour.opens).toBeGreaterThan(0.15);
  });

  it('45-minute income stays within 10x of the 50k target', () => {
    // The 60-minute row swings 10x with the minute Royal packs land; 45 is stable.
    const at45 = r.run.find((x) => x.minute === 45)!;
    expect(at45.income).toBeGreaterThan(5_000);
    expect(at45.income).toBeLessThan(500_000);
  });

  it('fills every open hardpoint', () => {
    const st = r.sim.finalState;
    expect(st.emplacements.loadout.filter((t) => t !== null).length).toBeGreaterThanOrEqual(4);
  });
});

describe('planned loadout', () => {
  it('one of each damage type before second copies; Resonator between the first two', () => {
    expect(plannedLoadout(['lancer', 'gatling'])).toEqual([
      'gatling',
      'lancer',
      'gatling',
      'lancer',
      null,
      null,
    ]);
    expect(plannedLoadout(['lancer', 'gatling', 'mortar', 'resonator'])).toEqual([
      'mortar',
      'resonator',
      'gatling',
      'lancer',
      'gatling',
      'lancer',
    ]);
  });
});
