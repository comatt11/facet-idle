import { describe, expect, it } from 'vitest';
import { createParticleSystem, POOL_SIZE } from './particles';

function fakeCanvas() {
  const noop = () => {};
  const ctx = new Proxy({}, { get: () => noop, set: () => true });
  return {
    getContext: () => ctx,
    clientWidth: 390,
    clientHeight: 700,
    width: 0,
    height: 0,
  } as unknown as HTMLCanvasElement;
}

describe('particles', () => {
  it('caps at the pool size and drains to zero', () => {
    const frames: ((t: number) => void)[] = [];
    const ps = createParticleSystem(
      fakeCanvas(),
      (cb) => frames.push(cb),
      () => {},
    );
    ps.burst({ x: 0, y: 0, count: 300, colors: ['#fff'] });
    ps.burst({ x: 0, y: 0, count: 300, colors: ['#fff'] });
    expect(ps.alive()).toBe(POOL_SIZE);
    let t = 0;
    for (let i = 0; i < 200 && frames.length; i++) frames.shift()!((t += 17));
    expect(ps.alive()).toBe(0);
  });
  it('halves density after three slow frames', () => {
    const frames: ((t: number) => void)[] = [];
    const ps = createParticleSystem(
      fakeCanvas(),
      (cb) => frames.push(cb),
      () => {},
    );
    ps.burst({ x: 0, y: 0, count: 50, colors: ['#fff'], lifeMs: 5000 });
    let t = 0;
    for (let i = 0; i < 4; i++) frames.shift()!((t += 30));
    expect(ps.density()).toBe(0.5);
  });
});
