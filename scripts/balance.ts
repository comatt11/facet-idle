/**
 * Score the economy against the design doc's pacing table.
 *
 *   npm run balance -- [--seeds 3] [--hours 26]
 */
import { parseArgs } from 'node:util';
import { CONTENT } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { REFINE_TARGETS, RUN_TARGETS, runBalance } from '../src/engine/balance';

const { values } = parseArgs({
  options: {
    seeds: { type: 'string', default: '3' },
    hours: { type: 'string', default: '26' },
    prices: { type: 'string' },
    unlocks: { type: 'string' },
    taps: { type: 'string', default: '2' },
    opens: { type: 'string', default: '0.2' },
  },
});
// Experiment overrides: --prices 25,1000,40000,2500000  --unlocks 25,50,100
let content = CONTENT;
if (values.prices || values.unlocks) {
  const prices = values.prices?.split(',').map(Number);
  const unlocks = values.unlocks?.split(',').map(Number);
  content = {
    ...CONTENT,
    packs: CONTENT.packs.map((p, i) => ({
      ...p,
      price: prices && p.price.currency === 'dust' ? { ...p.price, amount: prices[i]! } : p.price,
      unlock:
        unlocks && p.unlock.kind === 'opened' ? { ...p.unlock, count: unlocks[i - 1]! } : p.unlock,
    })),
  };
}
const seeds = Array.from({ length: Number(values.seeds) }, (_, i) => i + 1);
const reports = seeds.map((s) =>
  runBalance(content, s, Number(values.hours), {
    tapsPerS: Number(values.taps),
    opensPerS: Number(values.opens),
  }),
);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const pct = (got: number, want: number) =>
  `${got >= want ? '+' : ''}${Math.round((got / want - 1) * 100)}%`;
const geo = (xs: number[]) => Math.exp(avg(xs.map((x) => Math.log(Math.max(x, 1e-9)))));

console.log(`seeds ${seeds.join(',')}\n\nFirst run`);
console.log('min  income (target)            tier        gems (target)   score');
for (const [i, t] of RUN_TARGETS.entries()) {
  const rows = reports.map((r) => r.run[i]!);
  const inc = geo(rows.map((r) => r.income));
  const gems = avg(rows.map((r) => r.gems));
  console.log(
    `${String(t.minute).padEnd(4)} ${formatNumber(inc).padEnd(8)} (${formatNumber(t.income)}) ${pct(inc, t.income).padEnd(7)} ${rows
      .map((r) => r.tier[0])
      .join('')
      .padEnd(
        11,
      )} ${gems.toFixed(0).padEnd(3)} (${t.gems}) ${pct(gems, t.gems).padEnd(6)} ${avg(rows.map((r) => r.score)).toFixed(0)}`,
  );
}
console.log('\nRefines');
console.log('#   hours (target)       gems (target)     prisms (target)    score');
for (const t of REFINE_TARGETS) {
  const pts = reports
    .map((r) => r.refines.find((x) => x.refine === t.refine))
    .filter((x) => x !== undefined);
  if (pts.length === 0) {
    console.log(`${t.refine}   not reached`);
    continue;
  }
  const h = avg(pts.map((p) => p.hours));
  const g = avg(pts.map((p) => p.gems));
  const pr = avg(pts.map((p) => p.prisms));
  console.log(
    `${String(t.refine).padEnd(3)} ${h.toFixed(2).padEnd(5)} (${t.hours}) ${pct(h, t.hours).padEnd(6)} ${g.toFixed(0).padEnd(3)} (${t.gems}) ${pct(g, t.gems).padEnd(6)} ${pr.toFixed(1).padEnd(4)} (${t.prisms}) ${pct(pr, t.prisms).padEnd(6)} ${avg(pts.map((p) => p.score)).toFixed(0)}  [${pts.length}/${reports.length}]`,
  );
}
const all = reports.map((r) =>
  r.refines.map((p) => `${p.refine}@${p.hours.toFixed(2)}h g${p.gems} p${p.prisms}`).join('  '),
);
console.log('\n' + all.join('\n'));
