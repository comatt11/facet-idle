/**
 * Score the economy against the design doc's pacing table.
 *
 *   npm run balance -- [--seeds 3] [--hours 26]
 */
import { parseArgs } from 'node:util';
import type { FocusSocketUnlock } from '@facet/content';
import { CONTENT, FOCUS_SOCKET_UNLOCKS, LODE_TUNING, MARK_COSTS } from '@facet/content';
import { ECONOMY, formatNumber } from '@facet/engine';
import { REFINE_TARGETS, RUN_TARGETS, runBalance } from '../src/engine/balance';
import { printRealmReport } from './balance-realms';
import { REALM_TUNING } from '../src/engine/tuning';

const { values } = parseArgs({
  options: {
    seeds: { type: 'string', default: '3' },
    'first-seed': { type: 'string', default: '1' },
    hours: { type: 'string', default: '26' },
    prices: { type: 'string' },
    unlocks: { type: 'string' },
    taps: { type: 'string', default: '2' },
    opens: { type: 'string', default: '0.2' },
    phase1: { type: 'boolean', default: false },
    // --no-turret: the player ignores sockets, Marks and boss Volleys (the pre-T10 player).
    'no-turret': { type: 'boolean', default: false },
    // Armory experiments: --mark-costs 400,4000,40000,400000 (Marks II-V)
    'mark-costs': { type: 'string' },
    // Isolate one turret behaviour: --only sockets|armory|volleys
    only: { type: 'string' },
    // Socket experiments: --focus storm=0.02,lumen=0.04 (perPoint)  --socket-depths 30,100
    focus: { type: 'string' },
    'socket-depths': { type: 'string' },
    // Boss experiments: --boss-hp 7 (LODE_TUNING.bossHpMult)
    'boss-hp': { type: 'string' },
    // Booster cards: --boost 1 turns them off (ECONOMY.turretBoostPerSet, default 10).
    boost: { type: 'string' },
    // Elemental Realms (E9): the realm-taking player for 60 h, realm pacing rows only.
    realms: { type: 'boolean', default: false },
    // Realm levers: --realm-hp 1 (REALM_TUNING.lodeHpMult)  --elemental-price 1e9
    'realm-hp': { type: 'string' },
    'elemental-price': { type: 'string' },
    'elemental-growth': { type: 'string' },
    slot: { type: 'string' },
    'boss-elemental': { type: 'string' },
    // Any REALM_TUNING number: --realm-tune newGemBias=1,cyclePrismScorePerE=400
    'realm-tune': { type: 'string' },
  },
});
if (values['realm-tune'])
  for (const kv of values['realm-tune'].split(',')) {
    const [k, v] = kv.split('=');
    (REALM_TUNING as Record<string, unknown>)[k!] = Number(v);
  }
if (values.boost) ECONOMY.turretBoostPerSet = Number(values.boost);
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
if (values['mark-costs']) {
  const costs = MARK_COSTS as number[];
  values['mark-costs'].split(',').forEach((c, i) => (costs[i + 2] = Number(c)));
}
if (values.focus) {
  const per = new Map(
    values.focus.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k!, Number(v)] as const;
    }),
  );
  content = {
    ...content,
    focusElements: content.focusElements.map((f) =>
      per.has(f.family) ? { ...f, effect: { ...f.effect, perPoint: per.get(f.family)! } } : f,
    ),
  };
}
if (values['socket-depths']) {
  const depths = values['socket-depths'].split(',').map(Number);
  let i = 0;
  for (const u of FOCUS_SOCKET_UNLOCKS as FocusSocketUnlock[])
    if (u.kind === 'depthRecord') (u as { depth: number }).depth = depths[i++] ?? u.depth;
}
if (values['boss-hp'])
  (LODE_TUNING as { bossHpMult: number }).bossHpMult = Number(values['boss-hp']);
const seeds = Array.from(
  { length: Number(values.seeds) },
  (_, i) => i + Number(values['first-seed']),
);
if (values.realms) {
  printRealmReport(content, seeds, values.hours === '26' ? 60 : Number(values.hours), {
    realmHp: values['realm-hp'] ? Number(values['realm-hp']) : undefined,
    elementalPrice: values['elemental-price'] ? Number(values['elemental-price']) : undefined,
    elementalGrowth: values['elemental-growth'] ? Number(values['elemental-growth']) : undefined,
    slot: values.slot ? Number(values.slot) : undefined,
    bossElemental: values['boss-elemental'] ? Number(values['boss-elemental']) : undefined,
    tapsPerS: Number(values.taps),
    opensPerS: Number(values.opens),
  });
  process.exit(0);
}
const reports = seeds.map((s) =>
  runBalance(content, s, Number(values.hours), {
    tapsPerS: Number(values.taps),
    opensPerS: Number(values.opens),
    // --phase1: the player ignores emplacements, Fusion and the Prism plan.
    ...(values.phase1 ? { emplacements: false, fusion: false, prismPlan: false } : {}),
    ...(values['no-turret'] ? { sockets: false, armory: false, bossVolleys: false } : {}),
    ...(values.only
      ? {
          sockets: values.only === 'sockets',
          armory: values.only === 'armory',
          bossVolleys: values.only === 'volleys',
        }
      : {}),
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
const fh = reports.map((r) => r.firstHour);
console.log(
  `\nFirst hour: opens ${avg(fh.map((f) => f.opens)).toFixed(0)} (55-65), free ${(
    avg(fh.map((f) => f.free / Math.max(1, f.opens))) * 100
  ).toFixed(0)}% (25-35%), depth at first Refine ${avg(
    reports.map((r) => r.refines[0]?.depth ?? 0),
  ).toFixed(0)} (55-65)`,
);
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
  r.refines
    .map((p) => `${p.refine}@${p.hours.toFixed(2)}h g${p.gems} p${p.prisms} d${p.depth}`)
    .join('  '),
);
console.log('\n' + all.join('\n'));
for (const r of reports) {
  const st = r.sim.finalState;
  console.log(
    `seed ${r.sim.seed}: ring ${st.emplacements.loadout.map((t) => t ?? '-').join('/')}, unlocked ${st.emplacements.unlocked.join(',')}; perks ${Object.entries(
      st.prismPerks,
    )
      .filter(([, l]) => l > 0)
      .map(([id, l]) => `${id}:${l}`)
      .join(
        ' ',
      )}; fusions ${st.stats.fusions}, colossi ${st.stats.colossiDefeated} (hp ${(st.colossus.maxHp > 0 ? (100 * st.colossus.hp) / st.colossus.maxHp : 0).toFixed(0)}%), auto turrets ${st.stats.autoTurrets}, auto packs ${st.stats.autoPacks}, best depth ${st.records.bestDepth}; marks ${Object.entries(
      st.armory.marks,
    )
      .map(([t, m]) => `${t}:${m}`)
      .join(
        ' ',
      )}; sockets ${st.sockets.gems.map((g) => g ?? '-').join('/')}; volleys ${st.stats.volleysFired}`,
  );
}

// Armory pacing (plan: first Mark II in run 2, the five ring types at Mark III near hour 8, first Mark V after hour 12).
for (const r of reports) {
  const first = (mark: number, n = 1) => r.marks.filter((m) => m.mark === mark)[n - 1];
  const f = (m: (typeof r.marks)[number] | undefined) =>
    m ? `${m.hours.toFixed(1)}h (run ${m.run + 1})` : '-';
  console.log(
    `seed ${r.sim.seed} Marks: first II ${f(first(2))}, 5th III ${f(first(3, 5))}, first IV ${f(first(4))}, first V ${f(first(5))}`,
  );
}
