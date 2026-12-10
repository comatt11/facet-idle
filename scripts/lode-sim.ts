/**
 * Lode pacing report (X1): depth, bosses and income for the human-paced player,
 * with lodes on and off. The player retries a boss as soon as idle damage wins.
 *
 *   npx tsx scripts/lode-sim.ts [--seeds 3] [--minutes 120]
 */
import { parseArgs } from 'node:util';
import { CONTENT } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { createPlayerPolicy } from '../src/engine/balance';
import { simulate, type SimPolicy } from '../src/engine/simulator';
import { lodeSystem } from '../src/engine/systems/lode';

const { values } = parseArgs({
  options: { seeds: { type: 'string', default: '3' }, minutes: { type: 'string', default: '120' } },
});
const minutes = Number(values.minutes);
const seeds = Array.from({ length: Number(values.seeds) }, (_, i) => i + 1);

interface Row {
  income: number[];
  depth: number[];
  bosses: number[];
  bossTimes: number[];
  refineMin: number;
  depthAtRefine: number;
  bossesAtRefine: number;
  lodeShards: number;
  breakTimes: number[];
  onArrival: number;
  bossSeen: number;
}

const CHECK = [2, 10, 25, 45, 60, 90, 120].filter((m) => m <= minutes);

function run(seed: number): Row {
  const base = createPlayerPolicy({ refine: !process.env.NOREF });
  const row: Row = {
    income: [],
    depth: [],
    bosses: [],
    bossTimes: [],
    refineMin: NaN,
    depthAtRefine: NaN,
    bossesAtRefine: NaN,
    lodeShards: 0,
    breakTimes: [],
    onArrival: 0,
    bossSeen: 0,
  };
  let now = 0;
  let wired = false;
  const failed = new Set<number>();
  let lastBosses = 0;
  const policy: SimPolicy = {
    step(store, t) {
      now = t;
      if (!wired) {
        wired = true;
        store.events.on('lode.break', (e) => {
          if (store.state.value.refines > 0) return;
          row.lodeShards += e.shards;
          if (t < 45 * 60) row.breakTimes.push(now);
        });
        store.events.on('boss.fail', (e) => failed.add(e.depth));
        store.events.on('boss.win', (e) => {
          if (store.state.value.refines > 0 || row.bossSeen >= 6) return;
          row.bossSeen++;
          if (!failed.has(e.depth)) row.onArrival++;
        });
      }
      const before = store.state.value;
      const lode = before.run.lode;
      const v = store.derived.lode.value;
      if (v.boss && !v.boss.fighting && v.boss.projectedWin) store.actions.challengeBoss();
      base.step(store, t);
      // The model taps 2/s during fights and hits each weak point.
      if (store.state.value.run.lode.boss) {
        const f = store.state.value.run.lode.boss;
        store.actions.tap({ weak: f.weakPointLeftS > 0 });
        store.actions.tap();
      }
      const after = store.state.value;
      if (after.stats.bossesBeaten > lastBosses) {
        lastBosses = after.stats.bossesBeaten;
        if (after.refines === 0) row.bossTimes.push(t / 60);
      }
      if (after.refines > 0 && Number.isNaN(row.refineMin)) {
        row.refineMin = t / 60;
        row.depthAtRefine = lode.depth;
        row.bossesAtRefine = lode.bossesCleared;
      }
      const min = Math.round(t / 60);
      if (t % 60 === 0 && CHECK.includes(min)) {
        row.income[CHECK.indexOf(min)] = store.derived.incomePerSecond.value;
        row.depth[CHECK.indexOf(min)] = after.run.lode.depth;
        row.bosses[CHECK.indexOf(min)] = after.stats.bossesBeaten;
      }
    },
  };
  simulate({ content: CONTENT, seed, durationS: minutes * 60, policy, sampleEveryS: 600 });
  return row;
}

// "off" = today's game: the lode system with its hooks removed.
const saved = { ...lodeSystem };
const on = seeds.map(run);
delete (lodeSystem as { tick?: unknown }).tick;
delete (lodeSystem as { action?: unknown }).action;
const off = seeds.map(run);
Object.assign(lodeSystem, saved);

const geo = (xs: number[]) =>
  Math.exp(xs.reduce((a, x) => a + Math.log(Math.max(x, 1e-9)), 0) / xs.length);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
console.log(`seeds ${seeds.join(',')}`);
console.log('min  income on   off      diff   depth  bosses');
for (const [i, m] of CHECK.entries()) {
  const a = geo(on.map((r) => r.income[i] ?? 0));
  const b = geo(off.map((r) => r.income[i] ?? 0));
  console.log(
    `${String(m).padEnd(4)} ${formatNumber(a).padEnd(9)} ${formatNumber(b).padEnd(8)} ${((a / b - 1) * 100).toFixed(0).padStart(4)}%  ${avg(
      on.map((r) => r.depth[i] ?? 0),
    )
      .toFixed(1)
      .padEnd(6)} ${avg(on.map((r) => r.bosses[i] ?? 0)).toFixed(1)}`,
  );
}
for (const [i, r] of on.entries()) {
  const gaps = r.breakTimes
    .slice(1)
    .map((x, j) => x - r.breakTimes[j]!)
    .sort((a, b) => a - b);
  console.log(
    `seed ${seeds[i]}: refine on ${r.refineMin.toFixed(1)} min (off ${off[i]!.refineMin.toFixed(1)}), depth ${r.depthAtRefine}, bosses ${r.bossesAtRefine}; boss wins at ${r.bossTimes.map((x) => x.toFixed(1)).join(', ')} min; run-1 lode Shards ${Math.round(r.lodeShards)}; break gap median ${gaps[gaps.length >> 1] ?? 0}s (mean ${(2700 / Math.max(1, r.breakTimes.length)).toFixed(0)}s); first 6 bosses on arrival ${r.onArrival}/${r.bossSeen}`,
  );
}
