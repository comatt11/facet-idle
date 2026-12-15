/**
 * Trophies, Renown and the milestone track (X3 owns this file).
 *
 * Trophies unlock on their own (achievements) and pay when claimed by hand
 * (trophiesClaimed = "reward already paid"; the v1 migration pre-fills it so
 * nothing is paid twice). Every claimed trophy adds 1% Renown: a permanent Dust
 * multiplier, capped at +60%.
 *
 * The milestone track: one step per 10 unique gems to 250, then per 30. Each step pays Shards; steps
 * 3/6/9 also offer a Jeweler's Choice and steps 4/8/12 a Key. Claimed by hand
 * (milestonesClaimed).
 */
import type { AchievementDef, AchievementId, Content, Currency, TrophyTrack } from '@facet/content';
import type { Mods } from '../economy';
import { earnedTrophies, TICK_TRACKS } from '../achievements';
import { ActionError } from '../errors';
import type { EventEmitter } from '../events';
import { MILESTONE_SHARDS_PER_STEP } from '../tuning';
import type { GameState } from '../types';
import { offerChoice } from './choice';
import type { EngineSystem, SystemContext } from './types';

/** Renown per claimed trophy (+1% Dust). */
export const RENOWN_PER_TROPHY = 0.01;
/** Renown cap (+60%, every trophy claimed). */
export const RENOWN_CAP = 0.6;
/** Milestone steps that offer a Jeweler's Choice. */
export const MILESTONE_CHOICE_STEPS: readonly number[] = [3, 6, 9];
/** Milestone steps that pay a Key. */
export const MILESTONE_KEY_STEPS: readonly number[] = [4, 8, 12];

/** Unlock earned trophies (optionally only on `tracks`) and emit trophy.unlocked once each. */
export function settleTrophies(
  s: GameState,
  content: Content,
  events: EventEmitter,
  tracks?: readonly TrophyTrack[],
): void {
  for (const id of earnedTrophies(s, content, tracks)) {
    s.achievements.push(id);
    events.emit('trophy.unlocked', { id });
  }
}

const TICK_FULL_CHECK_S = 5;

export const trophiesSystem: EngineSystem = {
  id: 'trophies',
  mods(s, content, m: Mods) {
    const r = renown(s, content);
    if (r > 0) m.incomeMult *= 1 + r;
  },
  tick(s, dtS, ctx) {
    // Cheap tracks every tick; everything every few seconds of play (also credits a loaded save).
    const t = s.stats.playTimeS;
    const full = Math.floor(t / TICK_FULL_CHECK_S) !== Math.floor((t - dtS) / TICK_FULL_CHECK_S);
    settleTrophies(s, ctx.content, ctx.events, full ? undefined : TICK_TRACKS);
  },
  packOpened(s, _result, ctx) {
    settleTrophies(s, ctx.content, ctx.events);
  },
  refine(s, ctx) {
    settleTrophies(s, ctx.content, ctx.events);
  },
  action(s, a, ctx) {
    settleTrophies(s, ctx.content, ctx.events, a.type === 'tap' ? TICK_TRACKS : undefined);
  },
};

/** Trophies (tracked achievements) by id. */
const tracked = (content: Content): Map<AchievementId, AchievementDef> =>
  new Map(content.achievements.filter((a) => a.track !== undefined).map((a) => [a.id, a]));

const trackedIds = new WeakMap<Content, ReadonlySet<AchievementId>>();

/** Renown as a fraction (+1% Dust per claimed trophy = 0.01 each), capped at RENOWN_CAP. */
export function renown(s: GameState, content: Content): number {
  if (s.trophiesClaimed.length === 0) return 0;
  let ids = trackedIds.get(content);
  if (!ids) {
    ids = new Set(tracked(content).keys());
    trackedIds.set(content, ids);
  }
  let n = 0;
  for (const id of new Set(s.trophiesClaimed)) if (ids.has(id)) n++;
  return Math.min(RENOWN_CAP, n * RENOWN_PER_TROPHY);
}

/** Unlocked trophies whose reward is not paid yet, in content order. */
export function claimableTrophies(s: GameState, content: Content): AchievementId[] {
  const unlocked = new Set(s.achievements);
  const paid = new Set(s.trophiesClaimed);
  return content.achievements
    .filter((a) => a.track !== undefined && unlocked.has(a.id) && !paid.has(a.id))
    .map((a) => a.id);
}

const pay = (s: GameState, ctx: SystemContext, currency: Currency, amount: number) => {
  if (currency === 'shards') ctx.addShards(s, amount);
  else if (currency === 'dust') ctx.addDust(s, amount);
  else s.currencies[currency] += amount;
};

export function claimTrophy(s: GameState, id: AchievementId, ctx: SystemContext): void {
  const def = tracked(ctx.content).get(id);
  if (!def) throw new ActionError('invalid', `unknown trophy ${id}`);
  if (!s.achievements.includes(id))
    throw new ActionError('locked', `${def.name} is not earned yet`);
  if (s.trophiesClaimed.includes(id))
    throw new ActionError('not-available', `${def.name} is already claimed`);
  s.trophiesClaimed.push(id);
  const reward = def.reward ?? null;
  if (reward) pay(s, ctx, reward.currency, reward.amount);
  ctx.events.emit('trophy.claimed', { id, reward });
}

/** Unique gems per milestone step up to MILESTONE_WIDE_FROM_GEMS. */
export const MILESTONE_GEMS_PER_STEP = 10;
/** Schema 8 (R7): past this many unique gems the track steps every MILESTONE_WIDE_GEMS_PER_STEP. */
export const MILESTONE_WIDE_FROM_GEMS = 250;
export const MILESTONE_WIDE_GEMS_PER_STEP = 30;
const NARROW_STEPS = MILESTONE_WIDE_FROM_GEMS / MILESTONE_GEMS_PER_STEP;

/** Unique gems a milestone step needs: every 10 to 250, then every 30 (step 26 = 280). */
export const milestoneGems = (step: number): number =>
  step <= NARROW_STEPS
    ? step * MILESTONE_GEMS_PER_STEP
    : MILESTONE_WIDE_FROM_GEMS + (step - NARROW_STEPS) * MILESTONE_WIDE_GEMS_PER_STEP;

/** Steps reached with `unique` gems (uncapped; milestoneSteps caps it). */
export const milestoneStepsFor = (unique: number): number =>
  unique <= MILESTONE_WIDE_FROM_GEMS
    ? Math.floor(Math.max(0, unique) / MILESTONE_GEMS_PER_STEP)
    : NARROW_STEPS +
      Math.floor((unique - MILESTONE_WIDE_FROM_GEMS) / MILESTONE_WIDE_GEMS_PER_STEP);

/** Steps on the milestone track (13 for the 132-gem catalog, 45 for 853). */
export function milestoneSteps(content: Content): number {
  return milestoneStepsFor(content.gems.length);
}

/** What claiming a step pays. */
export interface MilestoneReward {
  step: number;
  /** Unique gems needed. */
  gems: number;
  shards: number;
  keys: number;
  choice: boolean;
}

export function milestoneReward(step: number): MilestoneReward {
  return {
    step,
    gems: milestoneGems(step),
    shards: MILESTONE_SHARDS_PER_STEP * step,
    keys: MILESTONE_KEY_STEPS.includes(step) ? 1 : 0,
    choice: MILESTONE_CHOICE_STEPS.includes(step),
  };
}

/** Reached milestone steps not yet claimed, ascending. */
export function claimableMilestones(s: GameState, content: Content): number[] {
  const reached = Math.min(
    milestoneSteps(content),
    milestoneStepsFor(Object.keys(s.collection).length),
  );
  const out: number[] = [];
  for (let step = 1; step <= reached; step++)
    if (!s.milestonesClaimed.includes(step)) out.push(step);
  return out;
}

export function claimMilestone(s: GameState, step: number, ctx: SystemContext): void {
  if (!Number.isInteger(step) || step < 1 || step > milestoneSteps(ctx.content))
    throw new ActionError('invalid', `no milestone step ${step}`);
  const r = milestoneReward(step);
  if (Object.keys(s.collection).length < r.gems)
    throw new ActionError('locked', `Need ${r.gems} unique gems`);
  if (s.milestonesClaimed.includes(step))
    throw new ActionError('not-available', 'Milestone already claimed');
  // The Choice first: if it cannot be offered, nothing is paid and the step stays claimable.
  if (r.choice) offerChoice(s, 'milestone', ctx);
  s.milestonesClaimed.push(step);
  ctx.addShards(s, r.shards);
  if (r.keys > 0) s.currencies.keys += r.keys;
  ctx.events.emit('milestone.claimed', { step });
}
