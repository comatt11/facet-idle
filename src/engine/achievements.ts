/**
 * Achievement rules. Content names and rewards each achievement; this file says
 * when one is earned and how far along it is. An id with no rule here never unlocks.
 * Pure: no DOM, no timers.
 */
import type { AchievementId, Content } from '@facet/content';
import { MAX_STARS } from '@facet/content';
import { completedSets } from './economy';
import { RARITY_RANK } from './tuning';
import type { GameState } from './types';

export interface AchievementProgress {
  /** Current count, capped at `goal`. */
  value: number;
  goal: number;
}

type Rule = (s: GameState, content: Content) => AchievementProgress;

const count = (value: number, goal: number): AchievementProgress => ({
  value: Math.max(0, Math.min(value, goal)),
  goal,
});
const flag = (done: boolean): AchievementProgress => count(done ? 1 : 0, 1);

const unique = (s: GameState): number => Object.keys(s.collection).length;
const relicsOwned = (s: GameState, content: Content): number =>
  content.gems.reduce((n, g) => n + (g.family === null && g.id in s.collection ? 1 : 0), 0);
const best = (rarity: keyof typeof RARITY_RANK): Rule => {
  return (s) => flag(s.stats.bestRarityFound >= RARITY_RANK[rarity]);
};
const upgradesBought = (s: GameState): number =>
  Object.values(s.run.upgrades).reduce((a, b) => a + b, 0);

const RULES: Readonly<Record<AchievementId, Rule>> = {
  'first-pack': (s) => count(s.stats.totalPacksOpened, 1),
  'packs-10': (s) => count(s.stats.totalPacksOpened, 10),
  'packs-100': (s) => count(s.stats.totalPacksOpened, 100),
  'packs-1000': (s) => count(s.stats.totalPacksOpened, 1000),
  'taps-50': (s) => count(s.stats.totalTaps, 50),
  'gems-10': (s) => count(unique(s), 10),
  'gems-50': (s) => count(unique(s), 50),
  'gems-100': (s) => count(unique(s), 100),
  'first-rare': best('rare'),
  'first-epic': best('epic'),
  'first-legendary': best('legendary'),
  'first-mythic': best('mythic'),
  'first-relic': (s, c) => count(relicsOwned(s, c), 1),
  'five-star': (s) =>
    count(
      Object.values(s.collection).reduce((m, e) => Math.max(m, e.stars), 0),
      MAX_STARS,
    ),
  'first-upgrade': (s) => count(upgradesBought(s), 1),
  'turrets-5': (s) => count(s.run.mines, 5),
  'turrets-10': (s) => count(s.run.mines, 10),
  'turrets-20': (s) => count(s.run.mines, 20),
  'first-refine': (s) => count(s.refines, 1),
  'refine-5': (s) => count(s.refines, 5),
  'first-family': (s, c) => {
    const done = completedSets(s, c);
    return flag(c.sets.some((set) => set.condition.kind === 'family' && done.has(set.id)));
  },
  'all-relics': (s, c) => {
    const total = c.gems.filter((g) => g.family === null).length;
    return count(relicsOwned(s, c), Math.max(1, total));
  },
};

/** Progress toward an achievement, or null when the engine has no rule for the id. */
export function achievementProgress(
  id: AchievementId,
  state: GameState,
  content: Content,
): AchievementProgress | null {
  const rule = RULES[id];
  return rule ? rule(state, content) : null;
}

/** Ids in content order that are earned but not yet recorded on the state. */
export function newlyEarned(state: GameState, content: Content): AchievementId[] {
  const have = new Set(state.achievements);
  const out: AchievementId[] = [];
  for (const a of content.achievements) {
    if (have.has(a.id)) continue;
    const p = achievementProgress(a.id, state, content);
    if (p && p.value >= p.goal) out.push(a.id);
  }
  return out;
}
