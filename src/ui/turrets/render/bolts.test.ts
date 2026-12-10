import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutTurrets } from '../layout';
import { DEFAULT_LOOK } from '../look';
import {
  BURST_MAX,
  isCrit,
  muzzleAgeS,
  shotPlan,
  turretCycle,
  VISIBLE_MIN_PERIOD_S,
} from './bolts';
import { createTurretRenderer } from './index';

const CAP = BURST_MAX / VISIBLE_MIN_PERIOD_S;

describe('shotPlan', () => {
  it('draws the engine rate as is below 3.3/s, bursts above, thicker bolts past the cap', () => {
    expect(shotPlan(1)).toMatchObject({ burst: 1, periodS: 1, thick: 1 });
    expect(shotPlan(1 / 0.3).burst).toBe(1);
    const ten = shotPlan(10);
    expect(ten.burst).toBe(3);
    expect(ten.drawnPerS).toBeCloseTo(10, 6);
    expect(ten.thick).toBe(1);
    const hundred = shotPlan(100);
    expect(hundred.burst).toBe(BURST_MAX);
    expect(hundred.periodS).toBeCloseTo(VISIBLE_MIN_PERIOD_S, 6);
    expect(hundred.thick).toBeGreaterThan(2);
    for (const r of [0.5, 1, 2, 3.3, 3.4, 5, 7, 10, 13]) {
      const p = shotPlan(r);
      expect(p.periodS).toBeGreaterThanOrEqual(VISIBLE_MIN_PERIOD_S - 1e-9);
      expect(p.drawnPerS).toBeCloseTo(r, 6);
    }
  });

  it('falls back to the base rate for nonsense input', () => {
    expect(shotPlan(0).periodS).toBeCloseTo(1.4, 6);
    expect(shotPlan(Number.NaN).periodS).toBeCloseTo(1.4, 6);
  });
});

describe('crits and muzzle timing', () => {
  it('crit bolts follow the crit chance', () => {
    let n = 0;
    for (let i = 0; i < 200; i++) for (let c = 0; c < 50; c++) if (isCrit(i, c, 0, 0.3)) n++;
    expect(n / 10_000).toBeGreaterThan(0.27);
    expect(n / 10_000).toBeLessThan(0.33);
    expect(isCrit(1, 2, 0, 0)).toBe(false);
  });

  it('muzzleAgeS restarts for every bolt of a burst', () => {
    const p = shotPlan(10);
    // Bolt j = 0 fires at FIRE_AT, earlier bolts gapU apart before it.
    expect(muzzleAgeS(0.7 + 0.001, p)).toBeCloseTo(0.001 * p.periodS, 6);
    expect(muzzleAgeS(0.7 - p.gapU + 0.001, p)).toBeCloseTo(0.001 * p.periodS, 6);
    expect(turretCycle(0, 1, 1)).toBe(1);
  });
});

describe('renderer fire rate', () => {
  let rafs: ((t: number) => void)[] = [];
  beforeEach(() => {
    rafs = [];
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => {
      rafs.push(cb);
      return rafs.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal(
      'Path2D',
      class {
        moveTo() {}
        lineTo() {}
        rect() {}
        ellipse() {}
        closePath() {}
      },
    );
    const ctx = new Proxy(
      {},
      {
        get: (_t, k) =>
          k === 'canvas'
            ? null
            : k === 'getTransform'
              ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
              : () => undefined,
        set: () => true,
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  /** Landed bolts per turret per second over `secs` simulated seconds at 60 fps. */
  function landedPerS(rate: number, crit = 0) {
    const turrets = 24;
    const hits: boolean[] = [];
    const r = createTurretRenderer(
      document.createElement('canvas'),
      document.createElement('canvas'),
      (_p, _x, _y, c) => hits.push(c),
    );
    r.setLook({ ...DEFAULT_LOOK, critChance: crit, boltColors: ['#f00'], boltElements: ['ember'] });
    r.update(layoutTurrets(turrets), rate, false);
    const secs = 20;
    for (let f = 0; f <= secs * 60; f++) {
      const cb = rafs.shift();
      cb?.(1000 + (f * 1000) / 60);
    }
    r.destroy();
    return { perS: hits.length / turrets / secs, crits: hits.filter(Boolean).length / hits.length };
  }

  it.each([1, 3.3, 10, 100])(
    'lands bolts at the engine rate %s/s (within 10%, up to the cap)',
    (rate) => {
      const want = Math.min(rate, CAP);
      const { perS } = landedPerS(rate);
      expect(Math.abs(perS - want) / want).toBeLessThan(0.1);
    },
  );

  it('reports crits at the crit chance', () => {
    const { crits } = landedPerS(10, 0.3);
    expect(crits).toBeGreaterThan(0.25);
    expect(crits).toBeLessThan(0.35);
  });
});
