/**
 * Balance harness (WP9). A human-paced player policy plus the design doc's
 * pacing targets, so the simulator can be scored against the table.
 * Pure: no DOM, no timers.
 */
import type {
  BoosterEffectId,
  Content,
  EmplacementTypeId,
  Family,
  GemId,
  PackTier,
  RealmId,
} from '@facet/content';
import { PACK_SUPPLY } from './tuning';
import {
  FOCUS_SOCKET_COUNT,
  HARDPOINT_COUNT,
  PACK_TIERS,
  realmOfFamily,
  withRealmFamilies,
} from '@facet/content';
import { computeMods } from './mods';
import {
  mineCostFor,
  mineOutput,
  nextSeamAt,
  packCost,
  packSupply,
  packsAhead,
  packsBoughtThisRun,
} from './economy';
import { ActionError, NotImplementedError } from './errors';
import type { SimPolicy, SimReport } from './simulator';
import { simulate } from './simulator';
import type { GameStore } from './store';
import { openHardpoints, unlockBuyable } from './systems/emplacements';
import { markCost, markOf } from './systems/armory';
import { radiantReadyIds } from './systems/radiant';
import { socketPoints } from './systems/sockets';
import { prismsThisCycle } from './systems/realm';
import type { GameState } from './types';
import { claimableMilestones, claimableTrophies } from './systems/trophies';

/**
 * Booster pick order of the balance player: raw power first, then what speeds
 * the collection and Prisms. A human may pick differently; the sim needs one rule.
 */
export const BOOSTER_PICK_ORDER: readonly BoosterEffectId[] = [
  'overdrive',
  'deep-pockets',
  'windfall',
  'bright-lens',
  'collectors-eye',
  'titan-breaker',
  'lucky-star',
  'haggler',
  'critical-mass',
  'running-start',
  'supercharger',
  'shatterstorm',
  'keymaster',
  'night-owl',
];

/** Index in an offer of the effect the balance player keeps. */
export function pickBooster(effects: readonly BoosterEffectId[]): number {
  let best = 0;
  for (let i = 1; i < effects.length; i++)
    if (BOOSTER_PICK_ORDER.indexOf(effects[i]!) < BOOSTER_PICK_ORDER.indexOf(effects[best]!))
      best = i;
  return best;
}

/**
 * Hardpoint fill order for the balance player (hardpoint redesign): one of each
 * before a second copy (copies are 1 / 0.7 / 0.5). Smelter early (Dust), then
 * damage. Beacon, once unlocked, takes slot 1 so both its neighbours (slots 0
 * and 2) get +50% and charge their ults faster.
 */
export const LOADOUT_PRIORITY: readonly EmplacementTypeId[] = [
  'gatling',
  'smelter',
  'railgun',
  'orbital',
  'tesla',
  'gatling',
  'railgun',
  'smelter',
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
  if (unlocked.includes('beacon') && picks.length >= 2) {
    ring.push(picks[0]!, 'beacon', ...picks.slice(1));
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
  ['emplacement:tesla', 1],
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
  /** Socket the best owned gem of the most useful families (turret expansion). Default true. */
  sockets?: boolean;
  /** Buy Armory Marks for the ring's types with Shards, cheapest first (turret expansion). Default true. */
  armory?: boolean;
  /** Auto-Volley off: bank charges and fire them during boss fights (turret expansion). Default true. */
  bossVolleys?: boolean;
  /**
   * Hardpoint redesign: fire each ult when it is ready (Starfall and Storm Cage
   * wait for a boss fight, Piercer for a non-boss lode). Default true.
   */
  ults?: boolean;
  /**
   * Elemental Realms (E9): Attune at 20/20 sets, take realms in REALM_ORDER, Attune
   * again at the realm's Sigil or after attuneStaleS without a new realm gem, buy
   * Essence perks in table order, collect Seeds. Default false (the pre-realm player).
   */
  realms?: boolean;
  /** Seconds without a new realm gem before the player moves on. Default 6 h. */
  attuneStaleS?: number;
}

/** The realm order the balance player takes (plan "Sim changes"). */
export const REALM_ORDER: readonly RealmId[] = ['fire', 'water', 'ice', 'nature', 'sand', 'metal'];

const REALM_GEM_IDS = new WeakMap<Content, Map<RealmId, readonly GemId[]>>();
/** Gem ids of a realm's six families (cached per content: never scan content.gems per step). */
function realmGemIds(content: Content, realm: RealmId): readonly GemId[] {
  let byRealm = REALM_GEM_IDS.get(content);
  if (!byRealm) {
    byRealm = new Map();
    for (const g of content.gems) {
      const r = realmOfFamily(g.family);
      if (r) byRealm.set(r, [...(byRealm.get(r) ?? []), g.id]);
    }
    REALM_GEM_IDS.set(content, byRealm);
  }
  return byRealm.get(realm) ?? [];
}

/**
 * How much the balance player values one socket point of each family's element.
 * The sim never goes offline (Tide) and stops tapping early (Ember).
 */
export const SOCKET_ELEMENT_WEIGHT: Readonly<Record<Family, number>> = {
  storm: 1,
  verdant: 0.9,
  lumen: 0.8,
  umbra: 0.6,
  ember: 0.2,
  tide: 0.05,
  // Elemental Realms: E9 weighs the realm socket elements.
  ...withRealmFamilies({ fire: 0, water: 0, ice: 0, nature: 0, sand: 0, metal: 0 }),
};

/** The gems the balance player wants socketed: best per family, top families by weighted points. */
export function plannedSockets(s: Readonly<GameState>, content: Content): GemId[] {
  const best = new Map<Family, { id: GemId; pts: number }>();
  for (const g of content.gems) {
    if (g.family === null) continue;
    const pts = socketPoints(g, s.collection[g.id]);
    if (pts <= 0) continue;
    const cur = best.get(g.family);
    if (!cur || pts > cur.pts) best.set(g.family, { id: g.id, pts });
  }
  return [...best.entries()]
    .sort((a, b) => b[1].pts * SOCKET_ELEMENT_WEIGHT[b[0]] - a[1].pts * SOCKET_ELEMENT_WEIGHT[a[0]])
    .map(([, v]) => v.id);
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

/** Marks compete with tree nodes at this share of their Shard price (permanent vs per run). */
const MARK_PRIORITY = 0.25;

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
  const useSockets = opts.sockets ?? true;
  const useArmory = opts.armory ?? true;
  const bossVolleys = opts.bossVolleys ?? true;
  const useUlts = opts.ults ?? true;
  const useRealms = opts.realms ?? false;
  const attuneStaleS = opts.attuneStaleS ?? 6 * 3600;
  let lastRealmGemS = 0;
  let realmGems = -1;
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

      // Volley: bank charges and spend them on boss fights (a full bank fires itself).
      if (bossVolleys) {
        if (s().settings.automation.volley)
          actions.updateSettings({
            automation: { ...s().settings.automation, volley: false },
          });
        if (s().run.lode.boss && s().run.volley.charges > 0 && s().run.volley.activeForS <= 0)
          attempt(() => actions.fireVolley());
      }

      // Ults: fire when ready, bosses for the boss-killers.
      if (useUlts) {
        for (const hp of derived.emplacements.value.hardpoints) {
          if (!hp.ultReady || !hp.type) continue;
          const fighting = s().run.lode.boss !== null;
          if ((hp.type === 'orbital' || hp.type === 'tesla') && !fighting) continue;
          if (hp.type === 'railgun' && fighting) continue;
          attempt(() => actions.fireUlt(hp.slot));
        }
      }

      // Sockets: keep the best owned gems socketed (cheap check every 30 s).
      if (useSockets && elapsedS % 30 === 0) {
        const want = plannedSockets(s(), content);
        const open = s().sockets.open;
        const slots = Array.from({ length: FOCUS_SOCKET_COUNT }, (_, i) => i).filter(
          (i) => open[i] === true,
        );
        const target = want.slice(0, slots.length);
        const same =
          slots.every((i) => {
            const id = s().sockets.gems[i] ?? null;
            return id !== null && target.includes(id);
          }) && target.length === slots.length;
        if (!same) {
          for (const i of slots) attempt(() => actions.setSocket(i, null));
          slots.forEach((slot, k) => {
            const id = target[k];
            if (id !== undefined) attempt(() => actions.setSocket(slot, id));
          });
        }
      }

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

      // Boosters: keep the first effect on the player's priority list.
      const offer = s().boosters.offer;
      if (offer) attempt(() => actions.chooseBooster(pickBooster(offer.effects)));

      // Radiant: push every ready 5-star gem (cheap check every 30 s).
      if (useRadiant && elapsedS % 30 === 0)
        for (const id of radiantReadyIds(s(), content)) attempt(() => actions.makeRadiant(id));

      if (useRealms) {
        const r = s().realm;
        // Seeds: collect as they ripen.
        if (r.seeds.some((x) => !(x.ripensInS > 0))) attempt(() => actions.collectSeeds());
        // Essence perks in table order, saving for the next one.
        for (const p of content.essencePerks) {
          if (s().realm.perks.includes(p.id)) continue;
          if (!attempt(() => actions.buyEssencePerk(p.id))) break;
        }
        // Track new gems of the attuned realm's six families (ids cached per realm).
        const ids = r.current ? realmGemIds(content, r.current) : null;
        if (ids) {
          let n = 0;
          const col = s().collection;
          for (const id of ids) if (col[id]) n++;
          if (n !== realmGems) {
            realmGems = n;
            lastRealmGemS = elapsedS;
          }
        }
        const view = derived.realm.value;
        const next = REALM_ORDER.find((id) => !r.sigils.includes(id) && id !== r.current);
        const move =
          r.current === null ||
          r.sigils.includes(r.current) ||
          elapsedS - lastRealmGemS > attuneStaleS;
        if (view.canAttune && next && move && attempt(() => actions.attune(next))) {
          realmGems = -1;
          lastRealmGemS = elapsedS;
          lastBuyS = elapsedS;
        }
      }

      const unlocked = s().run.unlockedTiers;
      // Refine once Royal is reached and the gain is worth it, or when the run has
      // stalled (no top-tier pack bought for stallS: prices outran income). A stalled
      // run is refined even for 0 Prisms: the reset and the Key beat waiting.
      const preview = derived.refinePreview.value;
      const earned = prismsThisCycle(s());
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

      // Shard upgrades and Armory Marks for the ring's types: cheapest affordable first.
      // Marks are permanent and tree nodes reset on Refine, so a Mark competes at a
      // quarter of its price (upgrade tree expansion: the tier-2 and endless nodes
      // otherwise take every Shard and Mark V is never bought).
      for (let guard = 0; guard < 20; guard++) {
        const levels = s().run.upgrades;
        let best: { id: string; cost: number; rank: number; mark?: EmplacementTypeId } | null =
          null;
        for (const u of content.upgrades) {
          const lvl = levels[u.id] ?? 0;
          if (lvl >= u.maxLevel) continue;
          if (u.requires && (levels[u.requires] ?? 0) < 1) continue;
          const cost = Math.ceil(u.baseCost * u.costGrowth ** lvl);
          if (!best || cost < best.rank) best = { id: u.id, cost, rank: cost };
        }
        if (useArmory)
          for (const t of new Set(s().emplacements.loadout)) {
            if (t === null) continue;
            const cost = markCost(markOf(s(), t) + 1);
            if (cost !== null && (!best || cost * MARK_PRIORITY < best.rank))
              best = { id: t, cost, rank: cost * MARK_PRIORITY, mark: t };
          }
        if (!best || best.cost > s().currencies.shards) break;
        const pick = best;
        const ok = pick.mark
          ? attempt(() => actions.buyMark(pick.mark!))
          : attempt(() => actions.buyUpgrade(pick.id));
        if (!ok) break;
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
      // The Dust tiers share one pack supply: a filler pack is bought only when the
      // supply is full (the next refill would be lost), never out of packs the top tier needs.
      else if (packSupply(s()).ready >= PACK_SUPPLY.bank)
        for (const p of unlockedDust.slice(0, -1)) if (prices[p.id] <= inc * fillerS) target = p;
      if (target && s().packQueue.length < 20) {
        const m = computeMods(s(), content);
        const bought = packsBoughtThisRun(s(), target.id);
        let n = 10;
        const ahead = packsAhead(s(), target.id);
        while (n > 0 && packCost(target, m, bought, n, ahead) > s().currencies.dust) n--;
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

/** One Armory purchase by the balance player. */
export interface MarkBuy {
  type: EmplacementTypeId;
  mark: number;
  hours: number;
  /** Refines done when it was bought (0 = first run). */
  run: number;
}

export interface BalanceReport {
  marks: MarkBuy[];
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
  const marks: MarkBuy[] = [];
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
      const marksBefore = before.armory.marks;
      base.step(store, elapsedS);
      const after = store.state.value;
      if (after.armory.marks !== marksBefore)
        for (const [type, mark] of Object.entries(after.armory.marks) as [
          EmplacementTypeId,
          number,
        ][])
          for (let k = (marksBefore[type] ?? 1) + 1; k <= mark; k++)
            marks.push({ type, mark: k, hours: elapsedS / 3600, run: before.refines });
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
  return { marks, run, refines, firstHour, sim };
}

export const tierIndex = (t: PackTier): number => PACK_TIERS.indexOf(t);

/** One realm in the realm balance report (plan "Pacing targets"). Hours are time spent attuned there. */
export interface RealmVisitReport {
  realm: RealmId;
  /** Total play hours at the first Attune into it. */
  enteredH: number;
  /** Minutes from entering to the first Refine there (first visit). */
  firstRefineMin: number | null;
  /** Hours attuned there until all Commons / all up to Rare / the whole family are owned. */
  commonsH: number | null;
  raresH: number | null;
  completeH: number | null;
  /** New-gem share of cards opened while attuned and the family was incomplete. */
  newShare: number;
  /** Cycle Prisms when the Sigil came (null: no Sigil). */
  prismsAtSigil: number | null;
  /** Deepest lode reached while attuned there. */
  bestDepth: number;
  /** Total play hours at its Sigil. */
  sigilH: number | null;
  /** Realm-family cards by pack tier (diagnostics), while the family was incomplete. */
  realmCards: Record<string, number>;
}

export interface RealmBalanceReport {
  seed: number;
  /** Total hours when Attune unlocked (20/20 sets). */
  unlockH: number | null;
  attunes: { h: number; realm: RealmId; essence: number }[];
  realms: RealmVisitReport[];
  /** Total hours at the sixth Sigil. */
  sixSigilsH: number | null;
  /** Total hours when every elemental gem was owned. */
  atlasH: number | null;
  /** Essence paid by the Attune that left the first realm. */
  firstCycleEssence: number | null;
  /** Surface Refines (lifetime count at the first Attune). */
  refinesBeforeAttune: number;
  final: GameState;
}

/**
 * Run the realm-taking player (PlayerPolicyOptions.realms) for `hours` and
 * report the realm pacing rows. Samples every policy step (1 s).
 */
export function runRealmBalance(
  content: Content,
  seed: number,
  hours: number,
  policy: PlayerPolicyOptions = {},
): RealmBalanceReport {
  const base = createPlayerPolicy({ ...policy, realms: true });
  const famGems = new Map<RealmId, { id: GemId; rank: number }[]>();
  const RANK: Record<string, number> = {
    common: 0,
    uncommon: 1,
    rare: 2,
    epic: 3,
    legendary: 4,
    mythic: 5,
  };
  for (const g of content.gems) {
    const realm = realmOfFamily(g.family);
    if (realm === null) continue;
    const list = famGems.get(realm) ?? [];
    list.push({ id: g.id, rank: RANK[g.rarity]! });
    famGems.set(realm, list);
  }
  const mineIds = new Map([...famGems].map(([r, gs]) => [r, new Set(gs.map((g) => g.id))]));
  const elemental = [...famGems.values()].flat();
  const visits = new Map<
    RealmId,
    RealmVisitReport & { inS: number; cards: number; fresh: number }
  >();
  const report: Omit<RealmBalanceReport, 'realms' | 'final'> = {
    seed,
    unlockH: null,
    attunes: [],
    sixSigilsH: null,
    atlasH: null,
    firstCycleEssence: null,
    refinesBeforeAttune: 0,
  };
  let hooked = false;
  let current: RealmId | null = null;
  const sim = simulate({
    content,
    seed,
    durationS: hours * 3600,
    sampleEveryS: 600,
    policy: {
      step(store, elapsedS) {
        const h = elapsedS / 3600;
        if (!hooked) {
          hooked = true;
          store.events.on('attune.done', (r) => {
            const st = store.state.value;
            if (report.attunes.length === 0) report.refinesBeforeAttune = st.refines;
            if (report.attunes.length === 1) report.firstCycleEssence = r.essence;
            report.attunes.push({
              h: store.state.value.stats.playTimeS / 3600,
              realm: r.realm,
              essence: r.essence,
            });
            if (!visits.has(r.realm))
              visits.set(r.realm, {
                realm: r.realm,
                enteredH: st.stats.playTimeS / 3600,
                firstRefineMin: null,
                commonsH: null,
                raresH: null,
                completeH: null,
                newShare: 0,
                prismsAtSigil: null,
                bestDepth: 0,
                sigilH: null,
                realmCards: {},
                inS: 0,
                cards: 0,
                fresh: 0,
              });
          });
          store.events.on('refine.done', () => {
            const v = current ? visits.get(current) : undefined;
            if (v && v.firstRefineMin === null && report.attunes.at(-1)?.realm === current)
              v.firstRefineMin = v.inS / 60;
          });
          store.events.on('sigil.earned', (e) => {
            const v = visits.get(e.realm);
            if (v) {
              v.sigilH = store.state.value.stats.playTimeS / 3600;
              v.prismsAtSigil =
                store.state.value.realm.cyclePrisms + store.derived.refinePreview.value;
            }
            // The event fires inside the tick's edit: count Sigils from the visits.
            const done = [...visits.values()].filter((x) => x.sigilH !== null).length;
            if (done === content.realms.length)
              report.sixSigilsH ??= store.state.value.stats.playTimeS / 3600;
          });
          store.events.on('pack.opened', (r) => {
            const v = current ? visits.get(current) : undefined;
            if (!v || v.completeH !== null) return;
            const realmIds = mineIds.get(current!);
            v.realmCards['ALLpacks'] = (v.realmCards['ALLpacks'] ?? 0) + 1;
            for (const c of r.cards) {
              v.cards++;
              const mine = realmIds?.has(c.gemId) ?? false;
              if (mine) {
                const k = `${r.tier}/${r.source ?? 'bought'}`;
                v.realmCards[k] = (v.realmCards[k] ?? 0) + 1;
              }
              if (c.isNew && mine) v.fresh++;
            }
          });
        }
        base.step(store, elapsedS);
        const st = store.state.value;
        if (report.unlockH === null && st.realm.unlocked) report.unlockH = h;
        current = st.realm.current;
        const v = current ? visits.get(current) : undefined;
        if (v) {
          v.inS += 1;
          v.bestDepth = Math.max(v.bestDepth, st.run.lode.depth);
          const gems = famGems.get(current!) ?? [];
          const owned = (max: number) =>
            gems.filter((g) => g.rank <= max).every((g) => st.collection[g.id]);
          if (v.commonsH === null && owned(0)) v.commonsH = v.inS / 3600;
          if (v.raresH === null && owned(2)) v.raresH = v.inS / 3600;
          if (v.completeH === null && owned(5)) v.completeH = v.inS / 3600;
        }
        if (
          report.atlasH === null &&
          elemental.length > 0 &&
          elemental.every((g) => st.collection[g.id])
        )
          report.atlasH = h;
      },
    },
  });
  const realms = [...visits.values()].map(({ inS: _i, cards, fresh, ...v }) => ({
    ...v,
    newShare: cards > 0 ? fresh / cards : 0,
  }));
  return { ...report, realms, final: sim.finalState };
}
