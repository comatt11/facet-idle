import { describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@facet/content';
import { ActionError, createInitialState, createStore, fixtureGlint } from './index';
import { GLINT_TUNING, glintPackTier, streakBonus } from './systems/glint';
import type { GameState } from './types';

const T0 = 1_700_000_000_000;

function makeStore(patch: (s: GameState) => void = () => {}, seed = 7) {
  const s = createInitialState({ now: T0, seed });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const tickFor = (store: ReturnType<typeof makeStore>, seconds: number, step = 0.1) => {
  for (let t = 0; t < seconds - 1e-9; t += step) store.actions.tick(step);
};

describe('Glint spawn', () => {
  it('first Glint spawns after 150 s of ticks, seeded and repeatable', () => {
    const spawns: string[][] = [];
    for (let run = 0; run < 2; run++) {
      const store = makeStore();
      const seen: string[] = [];
      store.events.on('glint.spawn', (e) => seen.push(e.prize));
      tickFor(store, 149, 1);
      expect(store.state.value.glint.active).toBeNull();
      tickFor(store, 1.5, 0.5);
      expect(store.state.value.glint.active).not.toBeNull();
      expect(store.state.value.glint.active!.leftS).toBeGreaterThan(GLINT_TUNING.lifeS - 1);
      tickFor(store, 3000, 1);
      spawns.push(seen);
    }
    expect(spawns[0]).toEqual(spawns[1]);
    // 3,150 s at one Glint per 150-300 s (+8 s alive each).
    expect(spawns[0]!.length).toBeGreaterThanOrEqual(10);
    expect(spawns[0]!.length).toBeLessThanOrEqual(21);
  });

  it('spawn intervals stay inside 150-300 s and prizes follow the weights', () => {
    const counts = { frenzy: 0, strike: 0, pack: 0 };
    const store = makeStore((s) => (s.glint.nextInS = 0), 3);
    let last = 0;
    let time = 0;
    const gaps: number[] = [];
    store.events.on('glint.spawn', (e) => {
      counts[e.prize] += 1;
      gaps.push(time - last);
      last = time;
    });
    // 2 s steps: half the store ticks of 1 s steps (each full tick runs every system),
    // still ~1,700 spawns for the weights. Gaps are measured to the step.
    const STEP = 2;
    for (let i = 0; i < 400_000 / STEP; i++) {
      time += STEP;
      store.actions.tick(STEP);
    }
    gaps.shift();
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(
      GLINT_TUNING.minIntervalS + GLINT_TUNING.lifeS - STEP,
    );
    expect(Math.max(...gaps)).toBeLessThanOrEqual(
      GLINT_TUNING.maxIntervalS + GLINT_TUNING.lifeS + STEP,
    );
    const n = counts.frenzy + counts.strike + counts.pack;
    expect(counts.frenzy / n).toBeCloseTo(0.45, 1);
    expect(counts.strike / n).toBeCloseTo(0.35, 1);
    expect(counts.pack / n).toBeCloseTo(0.2, 1);
  }, 60_000); // Heavy loop (200k store ticks): 4 s alone, 22 s on CI under coverage once realm systems landed.

  it('an uncaught Glint expires after 8 s and resets only the streak', () => {
    const store = makeStore(
      (s) => (s.glint = fixtureGlint({ prize: 'strike', leftS: 8, streak: 3 })),
    );
    tickFor(store, 7.9);
    expect(store.state.value.glint.active).not.toBeNull();
    tickFor(store, 0.2);
    expect(store.state.value.glint.active).toBeNull();
    expect(store.state.value.glint.streak).toBe(0);
  });

  it('offline time never spawns or misses a Glint', () => {
    const store = makeStore((s) => (s.glint = fixtureGlint({ prize: 'pack', leftS: 5 })));
    store.actions.collectOffline(T0 + 3_600_000);
    expect(store.state.value.glint.active).toEqual({ leftS: 5, prize: 'pack' });
  });
});

describe('catchGlint', () => {
  it('throws not-available with no Glint and leaves state untouched', () => {
    const store = makeStore();
    const before = store.state.value;
    expect(() => store.actions.catchGlint()).toThrow(ActionError);
    expect(store.state.value).toBe(before);
  });

  it('Frenzy triples turret Dust for 30 s, then ends', () => {
    const store = makeStore((s) => {
      s.glint = fixtureGlint({ prize: 'frenzy', streak: 0 });
      s.run.mines = 10;
    });
    const base = store.derived.incomePerSecond.value;
    const shots = store.derived.turretFire.value.shotsPerS;
    const start = vi.fn();
    const end = vi.fn();
    store.events.on('frenzy.start', start);
    store.events.on('frenzy.end', end);
    store.actions.catchGlint();
    expect(start).toHaveBeenCalledWith({ durationS: 30, mult: 3 });
    expect(store.derived.incomePerSecond.value).toBeCloseTo(base * 3);
    expect(store.derived.turretFire.value.shotsPerS).toBeCloseTo(shots * 3);
    tickFor(store, 29.9);
    expect(end).not.toHaveBeenCalled();
    tickFor(store, 0.2);
    expect(end).toHaveBeenCalledOnce();
    expect(store.derived.incomePerSecond.value).toBeCloseTo(base);
  });

  it('Strike pays 60 s of income, plus the streak bonus', () => {
    const store = makeStore((s) => {
      s.glint = fixtureGlint({ prize: 'strike', streak: 2 });
      s.run.mines = 10;
    });
    const income = store.derived.incomePerSecond.value;
    const dust0 = store.state.value.currencies.dust;
    const caught = vi.fn();
    store.events.on('glint.catch', caught);
    store.actions.catchGlint();
    const expected = income * 60 * 1.2;
    expect(store.state.value.currencies.dust - dust0).toBeCloseTo(expected);
    expect(caught).toHaveBeenCalledWith(
      expect.objectContaining({ prize: 'strike', streak: 3, packs: [] }),
    );
    expect(caught.mock.calls[0]![0].dust).toBeCloseTo(expected);
    expect(store.state.value.stats.glintsCaught).toBe(1);
    expect(store.state.value.glint.active).toBeNull();
  });

  it('Strike during Frenzy pays the same as without it', () => {
    const store = makeStore((s) => {
      s.glint = fixtureGlint({ prize: 'strike', streak: 0, frenzyLeftS: 10 });
      s.run.mines = 10;
    });
    const income = store.derived.incomePerSecond.value / 3;
    const dust0 = store.state.value.currencies.dust;
    store.actions.catchGlint();
    expect(store.state.value.currencies.dust - dust0).toBeCloseTo(income * 60);
  });

  it('Pack drops one tier under the best unlocked Dust tier into the queue', () => {
    const store = makeStore((s) => {
      s.glint = fixtureGlint({ prize: 'pack', streak: 5 });
      s.run.unlockedTiers = ['rough', 'polished', 'brilliant', 'relic'];
    });
    const granted = vi.fn();
    store.events.on('pack.granted', granted);
    store.actions.catchGlint();
    const q = store.state.value.packQueue;
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ tier: 'polished', source: 'glint' });
    // Streak 5 = +50%: seal chance 0.5 + 0.5 = always sealed.
    expect(q[0]!.seal).not.toBeNull();
    expect(granted).toHaveBeenCalledOnce();
  });

  it('pack tier never drops below Rough', () => {
    const s = createInitialState({ now: T0 });
    expect(glintPackTier(s)).toBe('rough');
  });

  it('streak bonus is +10% per catch, capped at +50%', () => {
    expect([0, 1, 2, 5, 9].map(streakBonus)).toEqual([0, 0.1, 0.2, 0.5, 0.5]);
  });

  it('about half of unbonused Glint packs are sealed', () => {
    let sealed = 0;
    const N = 400;
    for (let seed = 1; seed <= N; seed++) {
      const store = makeStore((s) => (s.glint = fixtureGlint({ prize: 'pack', streak: 0 })), seed);
      store.actions.catchGlint();
      const p = store.state.value.packQueue[0]!;
      if (p.seal) sealed++;
      if (p.seal === 'family') expect(p.family).not.toBeNull();
      else expect(p.family).toBeNull();
    }
    expect(sealed / N).toBeGreaterThan(0.4);
    expect(sealed / N).toBeLessThan(0.6);
  });
});
