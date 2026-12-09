/**
 * Headless simulator CLI.
 *
 *   npm run sim -- --seed 42 --hours 2 [--sample 300] [--json] [--fixture]
 *
 * Uses the real catalog (@facet/content CONTENT) when it has gems, otherwise
 * the engine's fixture catalog. Same seed, same content => identical output.
 */
import { parseArgs } from 'node:util';
import { CONTENT } from '@facet/content';
import {
  createFixtureContent,
  createGreedyPolicy,
  formatDuration,
  formatNumber,
  simulate,
} from '@facet/engine';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '1' },
    hours: { type: 'string', default: '1' },
    sample: { type: 'string', default: '300' },
    json: { type: 'boolean', default: false },
    fixture: { type: 'boolean', default: false },
  },
});

const useFixture = values.fixture || CONTENT.gems.length === 0;
const content = useFixture ? createFixtureContent() : CONTENT;
const report = simulate({
  content,
  seed: Number(values.seed),
  durationS: Number(values.hours) * 3600,
  sampleEveryS: Number(values.sample),
  policy: createGreedyPolicy(),
});

if (values.json) {
  const { finalState, ...rest } = report;
  console.log(
    JSON.stringify(
      {
        ...rest,
        final: {
          currencies: finalState.currencies,
          refines: finalState.refines,
          uniqueGems: Object.keys(finalState.collection).length,
          rngCounter: finalState.rng.counter,
        },
      },
      null,
      2,
    ),
  );
} else {
  console.log(`seed ${report.seed}, catalog: ${useFixture ? 'fixture' : 'content'}`);
  console.log('time       income/s    tier        gems  score   refines');
  for (const s of report.samples) {
    console.log(
      [
        formatDuration(s.elapsedS).padEnd(10),
        formatNumber(s.incomePerSecond).padEnd(11),
        s.highestTier.padEnd(11),
        String(s.uniqueGems).padEnd(5),
        s.collectionScore.toFixed(0).padEnd(7),
        String(s.refines),
      ].join(' '),
    );
  }
  console.log(
    `refines at: ${report.refineTimesS.map((t) => formatDuration(t)).join(', ') || 'none'}`,
  );
  const f = report.finalState;
  console.log(
    `final: dust ${formatNumber(f.currencies.dust)}, shards ${formatNumber(f.currencies.shards)}, prisms ${f.currencies.prisms}, keys ${f.currencies.keys}, rng draws ${f.rng.counter}`,
  );
}
