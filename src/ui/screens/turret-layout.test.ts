import { describe, expect, it } from 'vitest';
import { PIXEL_STEPS, STAGE, capacityAt, layoutTurrets } from './turret-layout';
import { turretCycle } from './turret-render';
import { MIN_SHOT_S, shotPeriodS } from './Turrets';

describe('turret layout', () => {
  it('places every turret, with no cap', () => {
    for (const n of [0, 1, 7, 42, 180, 600, 2500]) {
      expect(layoutTurrets(n).places).toHaveLength(n);
    }
  });

  it('shrinks the pixel size only when the turrets stop fitting', () => {
    expect(layoutTurrets(1).pixel).toBe(PIXEL_STEPS[0]);
    let prev = Infinity;
    for (const n of [1, 20, 60, 150, 400, 900]) {
      const { pixel } = layoutTurrets(n);
      expect(pixel).toBeLessThanOrEqual(prev);
      prev = pixel;
    }
    const big = capacityAt(PIXEL_STEPS[0]);
    expect(layoutTurrets(big).pixel).toBe(PIXEL_STEPS[0]);
    expect(layoutTurrets(big + 1).pixel).toBeLessThan(PIXEL_STEPS[0]);
  });

  it('keeps turrets inside the stage and aims them at the gem', () => {
    for (const n of [1, 30, 300]) {
      const { places } = layoutTurrets(n);
      for (const p of places) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(STAGE.w / 2);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(STAGE.h / 2);
        // Aim vector points from the pivot toward the centre.
        expect(p.dx * -p.px + p.dy * -p.py).toBeGreaterThan(0);
        expect(p.hit).toBeGreaterThan(p.muzzle);
      }
    }
    // One turret stands on the left of the gem, two face each other.
    expect(layoutTurrets(1).places[0]!.x).toBeLessThan(0);
    const [a, b] = layoutTurrets(2).places;
    expect(Math.sign(a!.x)).toBe(-Math.sign(b!.x));
  });

  it('staggers shots and fires faster with Rapid Fire', () => {
    const phases = Array.from({ length: 12 }, (_, i) => turretCycle(i, 0, 1) % 1);
    expect(new Set(phases.map((p) => p.toFixed(3))).size).toBe(12);
    expect(shotPeriodS(5)).toBeLessThan(shotPeriodS(0));
    expect(shotPeriodS(1000)).toBe(MIN_SHOT_S);
  });
});
