import { expect, type CDPSession, type Page } from '@playwright/test';

/**
 * Frame-budget specs carry this tag in their title. playwright.config.ts runs
 * them in their own `perf` project, one at a time, after the rest of the suite
 * (CI runs it as a separate step), so other specs never share the CPU with them.
 */
export const PERF = '@perf';

/** CPU slowdown that approximates a mid-range phone. */
export const THROTTLE = 4;

export interface FrameStats {
  frames: number;
  median: number;
  p95: number;
  over50: number;
}

/** Sort rAF intervals (first one dropped) into the numbers the budgets use. */
export function summarize(intervals: number[]): FrameStats {
  const s = intervals.slice(1).sort((a, b) => a - b);
  const pick = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
  return {
    frames: s.length,
    median: pick(0.5),
    p95: pick(0.95),
    over50: s.filter((x) => x > 50).length,
  };
}

// One CDP session per page: emulation settings end with the session that set them.
const sessions = new WeakMap<Page, CDPSession>();

/** CPU throttle for this page (1 = off). */
export async function throttle(page: Page, rate: number): Promise<void> {
  let cdp = sessions.get(page);
  if (!cdp) {
    cdp = await page.context().newCDPSession(page);
    sessions.set(page, cdp);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/** rAF intervals for `ms` on the current page. */
export async function measureFrames(page: Page, ms: number): Promise<FrameStats> {
  const intervals = await page.evaluate(
    (dur) =>
      new Promise<number[]>((done) => {
        const f: number[] = [];
        let last = performance.now();
        const t0 = last;
        const tick = (t: number) => {
          f.push(t - last);
          last = t;
          if (t - t0 < dur) requestAnimationFrame(tick);
          else done(f);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
  return summarize(intervals);
}

/** Record rAF intervals until stopFrames(); for scenes with no fixed length. */
export async function startFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__frames = [];
    w.__stop = false;
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export async function stopFrames(page: Page): Promise<FrameStats> {
  const intervals = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __stop: boolean };
    w.__stop = true;
    return w.__frames;
  });
  return summarize(intervals);
}

/**
 * The runner's own noise, measured in the same test just before the scene: the
 * same page with no game and no FX, at the same throttle, for as long as the
 * scene is measured, at the scene's throttle. Call it before the first goto. On a quiet machine it shows
 * ~0 long frames and a 16.7 ms median; on a busy shared runner it shows how
 * many long frames come from the machine rather than from the game.
 */
export async function measureBaseline(
  page: Page,
  ms: number,
  rate: number = THROTTLE,
): Promise<FrameStats> {
  await page.setContent('<!doctype html><title>baseline</title><body></body>');
  await throttle(page, rate);
  try {
    return await measureFrames(page, ms);
  } finally {
    await throttle(page, 1);
  }
}

/**
 * The 60 fps budget, relative to the baseline: median at most 20 ms (or 20% over
 * the baseline's median on a runner too slow to hold 50 fps on an empty page),
 * and long frames (> 50 ms) at most 2% of frames, or `maxOver50` when given,
 * on top of the long frames the empty page also had.
 */
export function expectFrameBudget(
  label: string,
  perf: FrameStats,
  baseline: FrameStats,
  opts: { maxOver50?: number } = {},
): void {
  const medianLimit = Math.max(20, baseline.median * 1.2);
  // The baseline runs as long as the measurement, so its long frames add 1:1.
  const over50Limit = (opts.maxOver50 ?? Math.ceil(perf.frames * 0.02)) + baseline.over50;
  console.log(`${label}:`, perf, 'baseline:', baseline, { medianLimit, over50Limit });
  expect(perf.frames, `${label}: frames sampled`).toBeGreaterThan(0);
  expect(perf.median, `${label}: median frame (ms)`).toBeLessThanOrEqual(medianLimit);
  expect(perf.over50, `${label}: frames over 50 ms`).toBeLessThanOrEqual(over50Limit);
}
