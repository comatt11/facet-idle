/**
 * Headless simulator contract. Runs the engine with a scripted policy for a
 * number of simulated seconds and reports the pacing table columns, so WP9 can
 * check balance automatically. Pure: no DOM.
 */
import type { Content, PackTier } from '@facet/content';
import { PACK_TIERS } from '@facet/content';
import { mineCost } from './economy';
import { ActionError } from './errors';
import { createInitialState } from './state';
import type { GameStore } from './store';
import { createStore } from './store';

export interface SimPolicy {
  /** Called every policy step (default: once per simulated second). Buy, open, upgrade here. */
  step(store: GameStore, elapsedS: number): void;
}

export interface SimSample {
  elapsedS: number;
  incomePerSecond: number;
  highestTier: PackTier;
  uniqueGems: number;
  collectionScore: number;
  refines: number;
}

export interface SimReport {
  seed: number;
  samples: SimSample[];
  /** Elapsed seconds at which each Refine happened. */
  refineTimesS: number[];
  finalState: GameStore['state']['value'];
}

export interface SimOptions {
  content: Content;
  seed: number;
  durationS: number;
  policy: SimPolicy;
  /** Seconds between samples. Default 60. */
  sampleEveryS?: number;
  tickS?: number;
}

/** Highest unlocked tier bought with Dust (the pacing table column). */
const highestTier = (store: GameStore): PackTier => {
  const unlocked = store.state.value.run.unlockedTiers;
  const dustTiers = new Set(
    store.content.packs.filter((p) => p.price.currency === 'dust').map((p) => p.id),
  );
  let best: PackTier = 'rough';
  for (const t of PACK_TIERS) if (unlocked.includes(t) && dustTiers.has(t)) best = t;
  return best;
};

const sample = (store: GameStore, elapsedS: number): SimSample => ({
  elapsedS,
  incomePerSecond: store.derived.incomePerSecond.value,
  highestTier: highestTier(store),
  uniqueGems: store.derived.uniqueGems.value,
  collectionScore: store.derived.collectionScore.value,
  refines: store.state.value.refines,
});

export function simulate(opts: SimOptions): SimReport {
  const tickS = opts.tickS ?? 1;
  const sampleEveryS = opts.sampleEveryS ?? 60;
  const startMs = 1_700_000_000_000;
  let elapsedS = 0;
  const store = createStore({
    content: opts.content,
    initial: createInitialState({ now: startMs, seed: opts.seed }),
    now: () => startMs + Math.round(elapsedS * 1000),
  });

  const samples: SimSample[] = [sample(store, 0)];
  const refineTimesS: number[] = [];
  let refines = 0;
  let nextPolicyS = 0;
  let nextSampleS = sampleEveryS;

  while (elapsedS < opts.durationS) {
    const dt = Math.min(tickS, opts.durationS - elapsedS);
    store.actions.tick(dt);
    elapsedS += dt;
    if (elapsedS + 1e-9 >= nextPolicyS) {
      opts.policy.step(store, elapsedS);
      nextPolicyS += 1;
    }
    const r = store.state.value.refines;
    if (r > refines) {
      for (let i = refines; i < r; i++) refineTimesS.push(elapsedS);
      refines = r;
    }
    if (elapsedS + 1e-9 >= nextSampleS) {
      samples.push(sample(store, elapsedS));
      nextSampleS += sampleEveryS;
    }
  }
  if (samples[samples.length - 1]!.elapsedS !== elapsedS) samples.push(sample(store, elapsedS));
  return { seed: opts.seed, samples, refineTimesS, finalState: store.state.value };
}

export interface GreedyPolicyOptions {
  /** Taps per policy step (an attentive player taps a few times per second early on). */
  tapsPerStep?: number;
  /** Stop tapping once income exceeds this many Dust/s. */
  tapUntilIncome?: number;
  /** Upgrade ids in purchase priority order; defaults to every upgrade in content order. */
  upgradePriority?: readonly string[];
  /** Refine as soon as it would grant at least this many Prisms. */
  refineAtPrisms?: number;
  /** Save up for a tier if it costs at most this many seconds of income. Default 300. */
  saveForS?: number;
  /** Buy Relic packs whenever affordable. */
  buyRelicPacks?: boolean;
}

const attempt = (fn: () => void): boolean => {
  try {
    fn();
    return true;
  } catch (e) {
    if (e instanceof ActionError) return false;
    throw e;
  }
};

/**
 * A plain "always spend" player: tap early, buy the best affordable pack, open
 * everything, buy upgrades in priority order, buy a mine while it is cheap
 * relative to income, refine when it pays.
 */
export function createGreedyPolicy(opts: GreedyPolicyOptions = {}): SimPolicy {
  const tapsPerStep = opts.tapsPerStep ?? 2;
  const tapUntilIncome = opts.tapUntilIncome ?? 50;
  const refineAtPrisms = opts.refineAtPrisms ?? 1;
  const saveForS = opts.saveForS ?? 300;
  return {
    step(store) {
      const { actions, derived, content } = store;
      const s = () => store.state.value;

      if (derived.incomePerSecond.value < tapUntilIncome)
        for (let i = 0; i < tapsPerStep; i++) actions.tap();

      // Refine when it pays.
      if (derived.canRefine.value && derived.refinePreview.value >= refineAtPrisms) {
        attempt(() => actions.refine());
      }

      // Prism perks: cheapest affordable first.
      for (const perk of [...content.prismPerks].sort((a, b) => a.costPerLevel - b.costPerLevel)) {
        while (attempt(() => actions.buyPrismPerk(perk.id))) {
          /* keep buying */
        }
      }

      // Shard upgrades in priority order, one level per step each.
      const priority = opts.upgradePriority ?? content.upgrades.map((u) => u.id);
      for (const id of priority) attempt(() => actions.buyUpgrade(id));

      // Packs: target the highest unlocked Dust tier that costs at most `saveForS` seconds of
      // income, save for it, and spend on it only (cap 10 per step).
      const income = derived.incomePerSecond.value;
      const dustTiers = content.packs.filter((p) => p.price.currency === 'dust');
      const prices = derived.packPrice.value;
      let target = dustTiers.find((p) => s().run.unlockedTiers.includes(p.id));
      for (const p of dustTiers) {
        if (!s().run.unlockedTiers.includes(p.id)) continue;
        if (prices[p.id] <= Math.max(income, 1) * saveForS) target = p;
      }
      if (target) {
        const n = Math.min(10, Math.floor(s().currencies.dust / prices[target.id]));
        if (n > 0) attempt(() => actions.buyPack(target.id, n));
      }
      if (opts.buyRelicPacks ?? true) {
        for (const p of content.packs.filter((p) => p.price.currency === 'keys'))
          attempt(() => actions.buyPack(p.id, 1));
      }

      // Mines while cheap: a mine is worth it if it pays back within 2 minutes.
      const perMine = income / Math.max(1, s().run.mines);
      for (let i = 0; i < 3; i++) {
        const cost = mineCost(s());
        if (cost > perMine * 120 || s().currencies.dust < cost) break;
        if (!attempt(() => actions.buyMine())) break;
      }

      actions.openPacks(s().packQueue.length);
    },
  };
}
