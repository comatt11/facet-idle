import { describe, expect, it } from 'vitest';
import { EMPLACEMENT_TYPES } from '@facet/content';
import { PLINTH, markGemSprite, plinthSprite } from './plinth';
import { silhouette, spriteSize } from './sprites';

describe('hardpoint plinths', () => {
  it('every type and Mark has a full-size plinth', () => {
    for (const t of EMPLACEMENT_TYPES)
      for (let m = 1; m <= 5; m++)
        expect(spriteSize(plinthSprite(t, m))).toEqual({ w: PLINTH.w, h: PLINTH.h });
  });

  it('the six types have different plinths', () => {
    const faces = EMPLACEMENT_TYPES.map((t) => plinthSprite(t, 1).rows.join('/'));
    expect(new Set(faces).size).toBe(EMPLACEMENT_TYPES.length);
  });

  it('each Mark changes the plinth', () => {
    for (const t of EMPLACEMENT_TYPES) {
      const looks = [1, 2, 3, 4, 5].map((m) => plinthSprite(t, m).rows.join('/'));
      expect(new Set(looks).size).toBe(5);
    }
  });

  it('Mark III adds side skirts (a wider silhouette)', () => {
    const t = EMPLACEMENT_TYPES[0];
    expect(silhouette(plinthSprite(t, 3))).not.toBe(silhouette(plinthSprite(t, 2)));
    expect(plinthSprite(t, 2).rows.every((r) => r[0] === '.')).toBe(true);
    expect(plinthSprite(t, 3).rows.some((r) => r[0] !== '.')).toBe(true);
  });

  it('the Mark gem appears at II and grows each Mark', () => {
    expect(markGemSprite(1)).toBeNull();
    const sizes = [2, 3, 4, 5].map((m) => {
      const g = spriteSize(markGemSprite(m)!);
      return g.w * g.h;
    });
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]!);
    // Fits the front face of the plinth.
    expect(spriteSize(markGemSprite(5)!).w).toBeLessThanOrEqual(PLINTH.x1 - PLINTH.x0 + 1);
  });
});
