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
  it('fly particles land on the target and fire callbacks once each', () => {
    const frames: ((t: number) => void)[] = [];
    const ps = createParticleSystem(
      fakeCanvas(),
      (cb) => frames.push(cb),
      () => {},
    );
    let first = 0;
    let each = 0;
    let done = 0;
    ps.fly({
      from: { x: 0, y: 0 },
      to: { x: 200, y: -300 },
      count: 4,
      colors: ['#fff'],
      durationMs: 300,
      staggerMs: 20,
      onFirst: () => first++,
      onEach: () => each++,
      onDone: () => done++,
    });
    ps.gather({ x: 0, y: 0, radius: 80, count: 10, colors: ['#fff'], lifeMs: 200 });
    ps.ring({ x: 0, y: 0, radius: 60, color: '#fff' });
    let t = 0;
    for (let i = 0; i < 200 && frames.length; i++) frames.shift()!((t += 17));
    expect([first, each, done]).toEqual([1, 4, 1]);
    expect(ps.alive()).toBe(0);
  });
  it('fly still calls back when the pool is full', () => {
    const ps = createParticleSystem(
      fakeCanvas(),
      () => 0,
      () => {},
    );
    ps.burst({ x: 0, y: 0, count: POOL_SIZE, colors: ['#fff'] });
    let done = 0;
    ps.fly({
      from: { x: 0, y: 0 },
      to: { x: 1, y: 1 },
      count: 3,
      colors: ['#fff'],
      onDone: () => done++,
    });
    expect(done).toBe(1);
  });
  it('an aimed burst stays inside its cone (the tear fountain goes up)', () => {
    const frames: ((t: number) => void)[] = [];
    const ys: number[] = [];
    const xs: number[] = [];
    const noop = () => {};
    const arc = (x: number, y: number) => {
      xs.push(x);
      ys.push(y);
    };
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'arc' ? arc : noop), set: () => true });
    const canvas = { getContext: () => ctx, clientWidth: 390, clientHeight: 700 };
    const ps = createParticleSystem(
      canvas as unknown as HTMLCanvasElement,
      (cb) => frames.push(cb),
      () => {},
    );
    ps.burst({
      x: 100,
      y: 400,
      count: 40,
      colors: ['#fff'],
      speed: 500,
      gravity: 0,
      angle: -Math.PI / 2,
      spread: 0.3,
    });
    let t = 0;
    for (let i = 0; i < 6; i++) frames.shift()!((t += 17));
    expect(ys.length).toBeGreaterThan(40);
    expect(Math.max(...ys)).toBeLessThan(400);
    // Half-width 0.3 rad: sideways drift is under a third of the climb.
    xs.forEach((x, i) => expect(Math.abs(x - 100)).toBeLessThan((400 - ys[i]!) * 0.32 + 0.01));
  });
});
