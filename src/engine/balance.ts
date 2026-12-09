/**
 * Balance harness (WP9). A human-paced player policy plus the design doc's
 * pacing targets, so the simulator can be scored against the table.
 * Pure: no DOM, no timers.
 */
import type { Content, PackTier } from '@facet/content';
import { PACK_TIERS } from '@facet/content';
import { computeMods, mineCost, packCost, packsBoughtThisRun } from './economy';
import { ActionError } from './errors';
import type { SimPolicy, SimReport } from './simulator';
import { simulate } from './simulator';
import type { GameStore } from './store';

/** First-run targets (design doc "Progression pacing"). */
export const RUN_TARGETS = [
  { minute: 2, income: 5, tier: 'rough', gems: 8 },
  { minute: 10, income: 60, tier: 'polished', gems: 20 },
  { minute: 25, income: 2_000, tier: 'brilliant', gems: 40 },
  { minute: 45, income: 50_000, tier: 'brilliant', gems: 55 },
  { minute: 60, income: 300_000, tier: 'royal', gems: 65 },
] as const satisfies readonly { minute: number; income: number; tier: PackTier; gems: number }[];

/** Cross-run targets: total hours at each Refine, unique gems, Prisms earned. */
export const REFINE_TARGETS = [
  { refine: 1, hours: 1, gems: 65, prisms: 1 },
  { refine: 2, hours: 1.5, gems: 80, prisms: 3 },
  { refine: 3, hours: 2.5, gems: 95, prisms: 6 },
  { refine: 5, hours: 5, gems: 110, prisms: 14 },
  { refine: 8, hours: 12, gems: 120, prisms: 30 },
  { refine: 12, hours: 25, gems: 120, prisms: 60 },
] as const;

export interface PlayerPolicyOptions {
  /** Packs a person opens per second on average, animations included. Default 0.5. */
  opensPerS?: number;
  /** Taps per second while income is low. Default 3. */
  tapsPerS?: number;
  /** Stop tapping above this income (Dust/s). Default 30. */
  tapUntilIncome?: number;
  /** Spend at most this many seconds of income on one pack tier purchase target. Default 120. */
  saveForS?: number;
  /**
   * Refine once the run has reached Royal and the Refine grants at least
   * max(1, refineGainFraction x Prisms earned so far): by default, when a Refine at
   * least doubles the Prisms earned. Default 1.
   */
  refineGainFraction?: number;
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
 * A human-paced player: taps early, buys mines while they pay back in two
 * minutes, buys Shard upgrades cheapest-first, saves for the best tier it can
 * reach, opens at a human rate, and refines when it is worth it.
 */
export function createPlayerPolicy(opts: PlayerPolicyOptions = {}): SimPolicy {
  const opensPerS = opts.opensPerS ?? 0.2;
  const tapsPerS = opts.tapsPerS ?? 3;
  const tapUntil = opts.tapUntilIncome ?? 30;
  const saveForS = opts.saveForS ?? 120;
  const gainFraction = opts.refineGainFraction ?? 1;
  let openBudget = 0;
  let lastBuyS = 0;
  return {
    step(store: GameStore, elapsedS: number) {
      const { actions, derived, content } = store;
      const s = () => store.state.value;

      if (derived.incomePerSecond.value < tapUntil)
        for (let i = 0; i < tapsPerS; i++) actions.tap();

      const unlocked = s().run.unlockedTiers;
      // Refine once Royal is reached and the gain is worth it, or when the run has
      // stalled (nothing bought for 10 minutes: prices outran income) and it pays anything.
      const preview = derived.refinePreview.value;
      const stalled = elapsedS - lastBuyS > 600;
      if (
        derived.canRefine.value &&
        preview >= 1 &&
        ((unlocked.includes('royal') &&
          preview >= Math.ceil(gainFraction * s().prismsEarnedFromScore)) ||
          stalled)
      ) {
        if (attempt(() => actions.refine())) lastBuyS = elapsedS;
      }

      // Prism perks: income first, then run speed, then the rest by cost.
      const perkOrder = ['prism-light', 'skip-the-rough', 'clear-cut', 'head-start'];
      const perks = [...content.prismPerks].sort((a, b) => {
        const ia = perkOrder.indexOf(a.id);
        const ib = perkOrder.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.costPerLevel - b.costPerLevel;
      });
      for (const perk of perks)
        while (attempt(() => actions.buyPrismPerk(perk.id))) {
          /* keep buying */
        }

      // Shard upgrades: cheapest affordable level first.
      for (let guard = 0; guard < 20; guard++) {
        const levels = s().run.upgrades;
        let best: { id: string; cost: number } | null = null;
        for (const u of content.upgrades) {
          const lvl = levels[u.id] ?? 0;
          if (lvl >= u.maxLevel) continue;
          if (u.requires && (levels[u.requires] ?? 0) < 1) continue;
          const cost = Math.ceil(u.baseCost * u.costGrowth ** lvl);
          if (!best || cost < best.cost) best = { id: u.id, cost };
        }
        if (!best || best.cost > s().currencies.shards) break;
        if (!attempt(() => actions.buyUpgrade(best.id))) break;
      }

      // Mines that pay back within two minutes.
      const income = derived.incomePerSecond.value;
      const perMine = income / Math.max(1, s().run.mines);
      for (let i = 0; i < 5; i++) {
        const cost = mineCost(s());
        if (cost > Math.max(perMine * 120, 30) || s().currencies.dust < cost) break;
        if (!attempt(() => actions.buyMine())) break;
      }

      // Packs: best unlocked Dust tier that costs at most saveForS of income.
      const prices = derived.packPrice.value;
      const dustTiers = content.packs.filter((p) => p.price.currency === 'dust');
      let target = dustTiers.find((p) => s().run.unlockedTiers.includes(p.id));
      for (const p of dustTiers)
        if (s().run.unlockedTiers.includes(p.id) && prices[p.id] <= Math.max(income, 1) * saveForS)
          target = p;
      if (target && s().packQueue.length < 20) {
        const m = computeMods(s(), content);
        const bought = packsBoughtThisRun(s(), target.id);
        let n = 10;
        while (n > 0 && packCost(target, m, bought, n) > s().currencies.dust) n--;
        if (n > 0 && attempt(() => actions.buyPack(target.id, n))) lastBuyS = elapsedS;
      }
      for (const p of content.packs.filter((p) => p.price.currency === 'keys'))
        attempt(() => actions.buyPack(p.id, 1));

      openBudget += opensPerS;
      const n = Math.min(Math.floor(openBudget), s().packQueue.length);
      if (n > 0) {
        actions.openPacks(n);
        openBudget -= n;
      }
      if (s().packQueue.length === 0) openBudget = Math.min(openBudget, 1);
    },
  };
}

export interface RefinePoint {
  refine: number;
  hours: number;
  gems: number;
  prisms: number;
  score: number;
}

export interface BalanceReport {
  run: { minute: number; income: number; tier: PackTier; gems: number; score: number }[];
  refines: RefinePoint[];
  sim: SimReport;
}

/**
 * Run the player policy for `hours`, sampling every minute, and extract the
 * first-run checkpoints and every Refine.
 */
export function runBalance(
  content: Content,
  seed: number,
  hours: number,
  policy: PlayerPolicyOptions = {},
): BalanceReport {
  const refines: RefinePoint[] = [];
  let prev = { refines: 0, gems: 0, score: 0 };
  const base = createPlayerPolicy(policy);
  const wrapped: SimPolicy = {
    step(store, elapsedS) {
      const before = store.state.value;
      prev = {
        refines: before.refines,
        gems: Object.keys(before.collection).length,
        score: store.derived.collectionScore.value,
      };
      base.step(store, elapsedS);
      const after = store.state.value;
      if (after.refines > prev.refines)
        refines.push({
          refine: after.refines,
          hours: elapsedS / 3600,
          gems: prev.gems,
          prisms: after.prismsEarnedFromScore,
          score: prev.score,
        });
    },
  };
  const sim = simulate({
    content,
    seed,
    durationS: hours * 3600,
    policy: wrapped,
    sampleEveryS: 60,
  });
  const run = RUN_TARGETS.map((t) => {
    const smp =
      sim.samples.find((x) => Math.round(x.elapsedS / 60) === t.minute) ??
      sim.samples[sim.samples.length - 1]!;
    return {
      minute: t.minute,
      income: smp.incomePerSecond,
      tier: smp.highestTier,
      gems: smp.uniqueGems,
      score: smp.collectionScore,
    };
  });
  return { run, refines, sim };
}

export const tierIndex = (t: PackTier): number => PACK_TIERS.indexOf(t);
