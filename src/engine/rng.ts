/**
 * Seeded PRNG contract. xoshiro128** with saved state so a refresh mid-animation
 * cannot reroll a pack and the headless simulator reproduces runs exactly.
 */
import type { RngState } from './types';

export interface Rng {
  /** Uniform float in [0, 1). Advances the counter. */
  next(): number;
  /** Uniform integer in [0, n). */
  int(n: number): number;
  /** Index picked by weight. Weights need not sum to 1. */
  weighted(weights: readonly number[]): number;
  /** Snapshot for saving. */
  state(): RngState;
}

/** Derive four 32-bit words from a numeric seed (splitmix32). */
export function seedState(seed: number): RngState {
  let a = seed >>> 0;
  const s: number[] = [];
  for (let i = 0; i < 4; i++) {
    a = (a + 0x9e3779b9) >>> 0;
    let z = a;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    z = (z ^ (z >>> 15)) >>> 0;
    s.push(z);
  }
  return { s: [s[0]!, s[1]!, s[2]!, s[3]!], counter: 0 };
}

export function createRng(initial: RngState): Rng {
  let [s0, s1, s2, s3] = initial.s;
  let counter = initial.counter;
  const rotl = (x: number, k: number) => ((x << k) | (x >>> (32 - k))) >>> 0;
  const nextU32 = (): number => {
    const result = (Math.imul(rotl(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= t;
    s3 = rotl(s3, 11);
    counter++;
    return result;
  };
  return {
    next: () => nextU32() / 4294967296,
    int(n) {
      return Math.floor(this.next() * n);
    },
    weighted(weights) {
      const total = weights.reduce((a, b) => a + b, 0);
      let r = this.next() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i]!;
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
    state: () => ({ s: [s0 >>> 0, s1 >>> 0, s2 >>> 0, s3 >>> 0], counter }),
  };
}
