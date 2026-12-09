import { describe, expect, it } from 'vitest';
import { TAP_WINDOW_S, createTapRate } from './tap-rate';

describe('tap rate', () => {
  it('averages tap Dust over the window and decays to 0 when taps stop', () => {
    const m = createTapRate();
    expect(m.rate(0)).toBe(0);
    for (let i = 0; i < 6; i++) m.add(10, i * 500); // 6 taps of 10 over 2.5 s
    expect(m.rate(2500)).toBeCloseTo(60 / TAP_WINDOW_S);
    expect(m.rate(4000)).toBeCloseTo(30 / TAP_WINDOW_S); // taps at 1.5, 2.0, 2.5 s remain
    expect(m.rate(2500 + TAP_WINDOW_S * 1000)).toBe(0);
    expect(m.size).toBe(0);
  });

  it('ignores taps that credited nothing', () => {
    const m = createTapRate();
    m.add(0, 0);
    m.add(-5, 0);
    expect(m.rate(1)).toBe(0);
  });
});
