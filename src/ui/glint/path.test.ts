import { describe, expect, it } from 'vitest';
import { GLINT_HIT, makePath, pointAt } from './path';

describe('Glint path', () => {
  it('keeps the whole hit area inside the column and the middle band for 8 s', () => {
    for (let seed = 0; seed < 50; seed++) {
      let r = seed / 50;
      const rand = () => (r = (r * 9301 + 0.49297) % 1);
      const p = makePath({ left: 0, width: 390, height: 844 }, rand);
      for (let t = 0; t <= 8; t += 0.05) {
        const { x, y } = pointAt(p, t);
        expect(x - GLINT_HIT / 2).toBeGreaterThanOrEqual(0);
        expect(x + GLINT_HIT / 2).toBeLessThanOrEqual(390);
        expect(y).toBeGreaterThan(844 * 0.2);
        expect(y).toBeLessThan(844 * 0.76);
      }
    }
  });
});
