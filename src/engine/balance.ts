/**
 * Balance harness (WP9). A human-paced player policy plus the design doc's
 * pacing targets, so the simulator can be scored against the table.
 * Pure: no DOM, no timers.
 */
import type { Content, EmplacementTypeId, PackTier } from '@facet/content';
import { HARDPOINT_COUNT, PACK_TIERS } from '@facet/content';
import { computeMods } from './mods';
import { mineCostFor, mineOutput, nextSeamAt, packCost, packsBoughtThisRun } from './economy';
import { ActionError, NotImplementedError } from './errors';
import type { SimPolicy, SimReport } from './simulator';
import { simulate } from './simulator';
import type { GameStore } from './store';
import { openHardpoints, unlockBuyable } from './systems/emplacements';
import { radiantReadyIds } from './systems/radiant';
import { claimableMilestones, claimableTrophies } from './systems/trophies';

/**
 * Hardpoint fill order for the balance player (Phase 2): damage types first,
 * one of each before a second copy (copies are 1 / 0.7 / 0.5). Prospector only
 * fills a slot no damage type wants. Resonator, once unlocked, takes slot 1 so
 * both its neighbours (slots 0 and 2, the first two damage types) get +50%.
 */
export const LOADOUT_PRIORITY: readonly EmplacementTypeId[] = [
  'mortar',
  'gatling',
  'lancer',
  'prism-lance',
  'gatling',
  'lancer',
  'prospector',
  'mortar',
];

/** The ring the balance player wants for the unlocked types. */
export function plannedLoadout(
  unlocked: readonly EmplacementTypeId[],
  priority: readonly EmplacementTypeId[] = LOADOUT_PRIORITY,
): (EmplacementTypeId | null)[] {
  const counts = new Map<EmplacementTypeId, number>();
  const picks: EmplacementTypeId[] = [];
  for (const t of priority) {
    if (!unlocked.includes(t)) continue;
    const n = counts.get(t) ?? 0;
    // A third copy is worth 0.5: only when nothing else is left.
    if (n >= 2) continue;
    counts.set(t, n + 1);
    picks.push(t);
  }
  const ring: (EmplacementTypeId | null)[] = [];
  if (unlocked.includes('resonator') && picks.length >= 2) {
    ring.push(picks[0]!, 'resonator', ...picks.slice(1));
  } else ring.push(...picks);
  while (ring.length < HARDPOINT_COUNT) ring.push(null);
  return ring.slice(0, HARDPOINT_COUNT);
}

/**
 * Prism spending plan (Phase 2): income first, then the automation perks at the
 * point a player would want them (Auto-Challenge once bosses stall runs,
 * Foreman once turret clicking is a chore, Deep Start when runs repeat the same
 * depths, Quartermaster last), then everything else. The player saves for the
 * next step rather than skipping it. `emplacement:` steps buy a Prism unlock.
 */
export const PRISM_PLAN: readonly (readonly [string, number])[] = [
  ['prism-light', 1],
  ['auto-challenge', 1],
  ['skip-the-rough', 1],
  ['prism-light', 3],
  ['foreman', 1],
  ['emplacement:prism-lance', 1],
  ['skip-the-rough', 2],
  ['deep-start', 1],
  ['prism-light', 6],
  ['quartermaster', 1],
  ['deep-start', 2],
  ['prism-light', 20],
  ['clear-cut', 4],
  ['head-start', 10],
  ['night-crew', 5],
  ['long-shift', 4],
  ['auto-opener-mk2', 1],
];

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
  /** Buy a mine (or push to the next seam) when it pays back within this many seconds. Default 120. */
  minePaybackS?: number;
  /** After the first Refine, a non-stalled Refine must grant at least this many Prisms. Default 2. */
  minGain?: number;
  /** Seconds without a purchase before a run counts as stalled and refines for any gain. Default 1200. */
  stallS?: number;
  /** Buy an older pack tier while saving for the best one only if it costs at most this many seconds of income. Default 10. */
  fillerS?: number;
  /** Push mines to the next seam when the whole push pays back within this many seconds. Default 600. */
  seamPaybackS?: number;
  /** Set false to keep the first run going (diagnostics). Default true. */
  refine?: boolean;
  /** Claim trophies and milestone steps when ready (diagnostics). Default true. */
  claimTrophies?: boolean;
  /** Share of Glints the player catches (every Nth one is missed). Default 0.75. 0 = never. */
  glintCatchRate?: number;
  /** Fill hardpoints with LOADOUT_PRIORITY (Phase 2). Default true. */
  emplacements?: boolean;
  /** Hardpoint fill order (diagnostics). Default LOADOUT_PRIORITY. */
  loadout?: readonly EmplacementTypeId[];
  /** Open in batches of the Fusion Press size once it is owned (Phase 2). Default true. */
  fusion?: boolean;
  /** With the Press, seconds a short queue waits to fill a batch before opening anyway. Default 300. */
  pressWaitS?: number;
  /** Spend Prisms by PRISM_PLAN (Phase 2). false = the Phase 1 perk order. Default true. */
  prismPlan?: boolean;
  /** Make 5-star gems Radiant as soon as their duplicates allow. Default true. */
  radiant?: boolean;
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

/** Like attempt, but a Phase 1 stub (NotImplementedError) also counts as "not now". */
const attemptAny = (fn: () => void): boolean => {
  try {
    fn();
    return true;
  } catch (e) {
    if (e instanceof ActionError || e instanceof NotImplementedError) return false;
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
  const gainFraction = opts.refineGainFraction ?? 0.6;
  const minePaybackS = opts.minePaybackS ?? 120;
  const allowRefine = opts.refine ?? true;
  const seamPaybackS = opts.seamPaybackS ?? 600;
  const fillerS = opts.fillerS ?? 10;
  const stallS = opts.stallS ?? 1200;
  const minGain = opts.minGain ?? 2;
  const claimTrophies = opts.claimTrophies ?? true;
  const glintCatchRate = opts.glintCatchRate ?? 0.75;
  const useEmplacements = opts.emplacements ?? true;
  const useFusion = opts.fusion ?? true;
  const usePlan = opts.prismPlan ?? true;
  const pressWaitS = opts.pressWaitS ?? 300;
  const useRadiant = opts.radiant ?? true;
  let glintsSeen = 0;
  let glintCaught = 0;
  let glintWasActive = false;
  let openBudget = 0;
  let shortWaitS = 0;
  let lastBuyS = 0;
  return {
    step(store: GameStore, elapsedS: number) {
      const { actions, derived, content } = store;
      const s = () => store.state.value;

      if (derived.incomePerSecond.value < tapUntil)
        for (let i = 0; i < tapsPerS; i++) actions.tap();

      // Bosses: retry a missed boss once idle damage would win it.
      const boss = derived.lode.value.boss;
      if (boss && !boss.fighting && boss.projectedWin) attempt(() => actions.challengeBoss());

      // Glints: a player looking at the screen catches most of them, a few seconds in.
      const glint = s().glint.active;
      if (glint && !glintWasActive) glintsSeen++;
      glintWasActive = glint !== null;
      if (glint && glint.leftS < 6 && glintCaught < glintsSeen * glintCatchRate) {
        if (attempt(() => actions.catchGlint())) glintCaught++;
        glintWasActive = false;
      }

      // Claim trophies and milestone steps as soon as they are ready (X3).
      if (claimTrophies) {
        for (const id of claimableTrophies(s(), content)) attempt(() => actions.claimTrophy(id));
        for (const step of claimableMilestones(s(), content))
          attemptAny(() => actions.claimMilestone(step));
      }

      // Radiant: push every ready 5-star gem (cheap check every 30 s).
      if (useRadiant && elapsedS % 30 === 0)
        for (const id of radiantReadyIds(s(), content)) attempt(() => actions.makeRadiant(id));

      const unlocked = s().run.unlockedTiers;
      // Refine once Royal is reached and the gain is worth it, or when the run has
      // stalled (no top-tier pack bought for stallS: prices outran income). A stalled
      // run is refined even for 0 Prisms: the reset and the Key beat waiting.
      const preview = derived.refinePreview.value;
      const earned = s().prismsEarnedFromScore;
      const stalled = elapsedS - lastBuyS > stallS;
      if (
        allowRefine &&
        derived.canRefine.value &&
        ((unlocked.includes('royal') &&
          preview >= Math.max(earned > 0 ? minGain : 1, Math.ceil(gainFraction * earned))) ||
          stalled)
      ) {
        if (attempt(() => actions.refine())) lastBuyS = elapsedS;
      }

      if (usePlan) {
        // Prisms: follow PRISM_PLAN, saving for the next step.
        for (const [id, level] of PRISM_PLAN) {
          if (id.startsWith('emplacement:')) {
            const type = id.slice('emplacement:'.length) as EmplacementTypeId;
            const def = content.emplacements.find((e) => e.id === type);
            if (!def || s().emplacements.unlocked.includes(type)) continue;
            // Waiting on the depth record: skip ahead, a player can't buy it yet.
            if (def.unlock.kind === 'depthAndPrisms' && s().records.bestDepth < def.unlock.depth)
              continue;
            if (unlockBuyable(s(), def) && attempt(() => actions.unlockEmplacement(type))) continue;
            break;
          }
          const perk = content.prismPerks.find((p) => p.id === id);
          if (!perk) continue;
          let stuck = false;
          while ((s().prismPerks[id] ?? 0) < Math.min(level, perk.maxLevel))
            if (!attempt(() => actions.buyPrismPerk(id))) {
              stuck = true;
              break;
            }
          if (stuck) break;
        }
      } else {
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
      }

      // Fusion Press first once the player has seen it (Refine 1+): Fine Grinder 1, then the Press.
      if (useFusion && s().refines > 0)
        for (const id of ['fine-grinder', 'fusion-press'])
          if ((s().run.upgrades[id] ?? 0) === 0 && !attempt(() => actions.buyUpgrade(id))) break;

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

      // Mines: buy the next mine when it pays back within `minePaybackS`, or keep
      // pushing to the next seam when the whole push pays back within `seamPaybackS`.
      const income = derived.incomePerSecond.value;
      for (let i = 0; i < 50; i++) {
        const st = s();
        const m = computeMods(st, content);
        const mines = st.run.mines;
        const now = mineOutput(mines, m.extraMines);
        const perUnit = income / Math.max(1e-9, now);
        const toSeam = nextSeamAt(mines) - mines;
        const payback = (k: number) =>
          mineCostFor(mines, k) /
          Math.max(1e-9, perUnit * (mineOutput(mines + k, m.extraMines) - now));
        const ok = payback(1) <= minePaybackS || payback(toSeam) <= seamPaybackS;
        const cost = mineCostFor(mines, 1);
        if (!ok || st.currencies.dust < cost) break;
        if (!attempt(() => actions.buyMine())) break;
      }

      // Emplacements: keep the ring on the planned loadout (cheap check every 5 s).
      if (useEmplacements && elapsedS % 5 === 0) {
        const st = s();
        const plan = plannedLoadout(st.emplacements.unlocked, opts.loadout);
        const open = openHardpoints(st);
        for (let slot = 0; slot < open; slot++) {
          const want = plan[slot] ?? null;
          if ((st.emplacements.loadout[slot] ?? null) !== want)
            attempt(() => actions.setHardpoint(slot, want));
        }
      }

      // Packs: the best unlocked Dust tier when it costs at most saveForS of
      // income. While saving for it, older tiers only as cheap filler (at most
      // fillerS of income), so obsolete packs don't soak up a whole run.
      const prices = derived.packPrice.value;
      const inc = Math.max(income, 1);
      const unlockedDust = content.packs.filter(
        (p) => p.price.currency === 'dust' && s().run.unlockedTiers.includes(p.id),
      );
      const top = unlockedDust[unlockedDust.length - 1];
      let target: (typeof unlockedDust)[number] | undefined;
      if (
        top &&
        (unlockedDust.length === 1 ||
          prices[top.id] <= inc * saveForS ||
          prices[top.id] <= s().currencies.dust)
      )
        target = top;
      else for (const p of unlockedDust.slice(0, -1)) if (prices[p.id] <= inc * fillerS) target = p;
      if (target && s().packQueue.length < 20) {
        const m = computeMods(s(), content);
        const bought = packsBoughtThisRun(s(), target.id);
        let n = 10;
        while (n > 0 && packCost(target, m, bought, n) > s().currencies.dust) n--;
        if (n > 0 && attempt(() => actions.buyPack(target.id, n)) && target === top)
          lastBuyS = elapsedS;
      }
      for (const p of content.packs.filter((p) => p.price.currency === 'keys'))
        attempt(() => actions.buyPack(p.id, 1));

      openBudget += opensPerS;
      // With the Fusion Press, a player opens in batches of its size (Open 10).
      const fusion = useFusion ? computeMods(s(), content).fusion : null;
      const batch = fusion ? fusion.minBatch : 1;
      let n = Math.min(Math.floor(openBudget), s().packQueue.length);
      if (batch > 1 && n < batch) n = 0;
      // A short queue waits up to pressWaitS for the batch to fill, then opens as is.
      if (batch > 1 && n === 0 && openBudget >= batch) shortWaitS++;
      else shortWaitS = 0;
      if (shortWaitS > pressWaitS) {
        n = s().packQueue.length;
        shortWaitS = 0;
      }
      if (n > 0) {
        actions.openPacks(n);
        openBudget -= n;
      }
      if (s().packQueue.length === 0) openBudget = Math.min(openBudget, batch);
    },
  };
}

export interface RefinePoint {
  refine: number;
  hours: number;
  gems: number;
  prisms: number;
  score: number;
  /** Lode depth the run had reached when it refined. */
  depth: number;
}

/** First-hour pack opens (non-refining first run). */
export interface FirstHourOpens {
  opens: number;
  /** Opens of packs that were not bought (boss, glint, haul, ...). */
  free: number;
}

export interface BalanceReport {
  run: { minute: number; income: number; tier: PackTier; gems: number; score: number }[];
  refines: RefinePoint[];
  firstHour: FirstHourOpens;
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
  let prev = { refines: 0, gems: 0, score: 0, depth: 0 };
  const base = createPlayerPolicy(policy);
  const wrapped: SimPolicy = {
    step(store, elapsedS) {
      const before = store.state.value;
      prev = {
        refines: before.refines,
        gems: Object.keys(before.collection).length,
        score: store.derived.collectionScore.value,
        depth: before.run.lode.depth,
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
          depth: prev.depth,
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
  // The first-run rows come from a run that never refines, so a Refine before
  // the 60-minute mark can't put second-run numbers in the first-run table.
  const lastMinute = Math.max(...RUN_TARGETS.map((t) => t.minute));
  const firstHour: FirstHourOpens = { opens: 0, free: 0 };
  const firstBase = createPlayerPolicy({ ...policy, refine: false });
  let listening = false;
  const first = simulate({
    content,
    seed,
    durationS: Math.min(hours * 3600, lastMinute * 60),
    policy: {
      step(store, elapsedS) {
        if (!listening) {
          listening = true;
          store.events.on('pack.opened', (r) => {
            firstHour.opens++;
            if ((r.source ?? 'bought') !== 'bought') firstHour.free++;
          });
        }
        firstBase.step(store, elapsedS);
      },
    },
    sampleEveryS: 60,
  });
  const run = RUN_TARGETS.map((t) => {
    const smp =
      first.samples.find((x) => Math.round(x.elapsedS / 60) === t.minute) ??
      first.samples[first.samples.length - 1]!;
    return {
      minute: t.minute,
      income: smp.incomePerSecond,
      tier: smp.highestTier,
      gems: smp.uniqueGems,
      score: smp.collectionScore,
    };
  });
  return { run, refines, firstHour, sim };
}

export const tierIndex = (t: PackTier): number => PACK_TIERS.indexOf(t);
