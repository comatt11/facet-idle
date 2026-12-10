import { describe, expect, it } from 'vitest';
import { BARREL, BARREL_TWIN, BASE, PALETTE, spriteSize } from './sprites';
import {
  barrelSprite,
  basePalette,
  baseRows,
  heatStep,
  PLATINGS,
  RANK_COUNT,
  rankStyle,
} from './ranks';
import { dropOffset, DROP_S, recoilPx, RECOIL_S, waveDelay } from './render/base-layer';
import { layoutTurrets } from './layout';

describe('Seam ranks', () => {
  it('maps 18 ranks to 6 platings x 1-3 pips; rank 0 is the starting battery', () => {
    expect(rankStyle(0)).toEqual({ plating: 0, pips: 0 });
    expect(rankStyle(1)).toEqual({ plating: 0, pips: 1 });
    expect(rankStyle(3)).toEqual({ plating: 0, pips: 3 });
    expect(rankStyle(4)).toEqual({ plating: 1, pips: 1 });
    expect(rankStyle(18)).toEqual({ plating: 5, pips: 3 });
    expect(rankStyle(40)).toEqual(rankStyle(RANK_COUNT));
    expect(rankStyle(-2)).toEqual({ plating: 0, pips: 0 });
    expect(PLATINGS).toHaveLength(6);
  });

  it('rank 0 draws today’s sprite and palette, pixel for pixel', () => {
    expect(baseRows(0)).toBe(BASE);
    expect(basePalette(0)).toEqual(PALETTE);
    expect(barrelSprite(0, 'single', 0).rows).toBe(BARREL);
  });

  it('every rank has its own look, in the same sprite box', () => {
    const seen = new Set<string>();
    for (let r = 0; r <= RANK_COUNT; r++) {
      const rows = baseRows(r);
      expect(spriteSize(rows)).toEqual(spriteSize(BASE));
      const pal = basePalette(r);
      seen.add(rows.map((row) => [...row].map((c) => pal[c] ?? '.').join(',')).join('|'));
    }
    expect(seen.size).toBe(RANK_COUNT + 1);
  });

  it('twin barrel fits the single barrel box; heat recolours the muzzle end', () => {
    expect(spriteSize(BARREL_TWIN)).toEqual(spriteSize(BARREL));
    expect(heatStep(0)).toBe(0);
    expect(heatStep(0.2)).toBe(1);
    expect(heatStep(0.5)).toBe(2);
    expect(heatStep(1)).toBe(3);
    const hot = barrelSprite(6, 'twin', 1);
    expect(hot.rows).not.toEqual(BARREL_TWIN);
    for (const row of hot.rows) {
      for (const c of row) if (c !== '.') expect(hot.palette[c]).toBeDefined();
    }
  });
});

describe('battery motion', () => {
  it('recoil snaps back then eases home', () => {
    expect(recoilPx(0)).toBe(1);
    expect(recoilPx(RECOIL_S / 2)).toBeLessThan(1);
    expect(recoilPx(RECOIL_S)).toBe(0);
    expect(recoilPx(-1)).toBe(0);
  });

  it('drop-in falls from above and lands in its slot', () => {
    expect(dropOffset(0)).toBeLessThan(-30);
    expect(dropOffset(DROP_S)).toBe(0);
    expect(dropOffset(DROP_S * 2)).toBe(0);
  });

  it('the rank-up wave reaches every turret within the sweep', () => {
    const { places } = layoutTurrets(60);
    const maxR = Math.max(...places.map((t) => Math.hypot(t.x, t.y)));
    const d = places.map((t) => waveDelay(t, maxR));
    expect(Math.min(...d)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...d)).toBeLessThanOrEqual(1);
    // Starts on the left of the gem.
    expect(d[0]).toBeLessThan(0.3);
  });
});
