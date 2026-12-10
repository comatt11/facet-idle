/**
 * Store screenshots from the real build, with a plausible mid-game save produced by the
 * headless simulator (greedy player, fixed seed), so the numbers on screen are ones a
 * player could reach.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   npm run screenshots:store [-- --url http://localhost:4173/ --hours 3 --seed 11]
 *
 * Writes docs/store/screenshots/{ios,android}/NN-name.png:
 *   ios:     1320x2868 (iPhone 6.9" display; Apple scales down for smaller iPhones)
 *   android: 1080x1920 (9:16 phone, 432x768 CSS px at 2.5x)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { CONTENT } from '@facet/content';
import { createGreedyPolicy, simulate } from '@facet/engine';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4173/' },
    hours: { type: 'string', default: '3' },
    seed: { type: 'string', default: '11' },
  },
});

const ROOT = join(import.meta.dirname, '..');

const report = simulate({
  content: CONTENT,
  seed: Number(values.seed),
  durationS: Number(values.hours) * 3600,
  sampleEveryS: 3600,
  // Hold off refining so the save sits at a ready-to-Refine moment (Prisms on Refine > 0).
  policy: createGreedyPolicy({ refineAtPrisms: 99 }),
});
const save = report.finalState;
// A real player has looked at their collection: keep NEW only on the 6 latest finds.
const latest = Object.entries(save.collection)
  .sort(([, a], [, b]) => b.firstFound - a.firstFound)
  .slice(0, 6)
  .map(([id]) => id);
for (const [id, entry] of Object.entries(save.collection)) entry.seen = !latest.includes(id);
console.log(
  `sim: ${Object.keys(save.collection).length} gems, ${report.refineTimesS.length} refines, ` +
    `dust ${Math.round(save.currencies.dust)}`,
);

interface Target {
  dir: string;
  /** CSS viewport; times scale = output pixels. */
  width: number;
  height: number;
  scale: number;
}
const TARGETS: Target[] = [
  { dir: 'ios', width: 440, height: 956, scale: 3 },
  { dir: 'android', width: 432, height: 768, scale: 2.5 },
];

type Shot = (page: Page) => Promise<void>;

const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).tap();

const settle = (page: Page, ms = 700) => page.waitForTimeout(ms);

const SHOTS: [string, Shot][] = [
  [
    'reveal-mythic',
    async (page) => {
      await page.evaluate(() => {
        const a = window.__facet!.actions;
        a.debug.forceRarity('mythic');
        const tiers = window.__facet!.state.value.run.unlockedTiers;
        const tier = (['royal', 'brilliant', 'polished', 'rough'] as const).find((t) =>
          tiers.includes(t),
        )!;
        a.debug.grant('dust', 1e15);
        a.buyPack(tier, 1);
      });
      await tab(page, 'Packs');
      await page.getByTestId('open-packs').tap();
      await page.getByTestId('pack').tap();
      await page
        .locator('[data-testid="opening"][data-active-rarity="mythic"]')
        .waitFor({ timeout: 15_000 });
      // Mid-reveal: the Mythic card is flipping in with its burst.
      await settle(page, 900);
    },
  ],
  [
    'bulk-open',
    async (page) => {
      await page.evaluate(() => {
        const a = window.__facet!.actions;
        a.debug.forceRarity(null);
        a.debug.grant('dust', 1e15);
        const tiers = window.__facet!.state.value.run.unlockedTiers;
        const tier = (['brilliant', 'polished', 'rough'] as const).find((t) => tiers.includes(t))!;
        a.buyPack(tier, 11);
      });
      await tab(page, 'Packs');
      await page.getByTestId('open-packs').tap();
      await page.getByTestId('pack').tap();
      await page.getByTestId('skip').tap();
      await page.getByTestId('open-ten').tap();
      await settle(page, 2500);
    },
  ],
  ['collection', async (page) => (await tab(page, 'Collection'), settle(page))],
  ['mine', async (page) => (await tab(page, 'Mine'), settle(page))],
  ['upgrades', async (page) => (await tab(page, 'Upgrades'), settle(page))],
  [
    'refine',
    async (page) => {
      await tab(page, 'Goals');
      await page.getByTestId('goals-seg-prisms').tap();
      await settle(page);
    },
  ],
];

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
for (const t of TARGETS) {
  const outDir = join(ROOT, 'docs/store/screenshots', t.dir);
  mkdirSync(outDir, { recursive: true });
  for (const [i, [name, shot]] of SHOTS.entries()) {
    // Fresh context per shot: each starts from the same simulated save.
    const ctx = await browser.newContext({
      viewport: { width: t.width, height: t.height },
      deviceScaleFactor: t.scale,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'no-preference',
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error(`[${t.dir}/${name}] pageerror: ${e.message}`));
    await page.goto(values.url);
    await page.waitForFunction(() => window.__facet !== undefined);
    await settle(page, 500);
    await page.evaluate((s) => {
      const now = Date.now();
      window.__facet!.actions.replaceState({ ...s, lastSeen: now });
    }, save);
    await settle(page, 300);
    await shot(page);
    const file = join(outDir, `${String(i + 1).padStart(2, '0')}-${name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
    await ctx.close();
  }
}
await browser.close();
