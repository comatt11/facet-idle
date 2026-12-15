/**
 * Trophy rules. Content names each trophy, its track, goal and reward; this file
 * reads the lifetime counter behind each track. Pure: no DOM, no timers.
 */
import type { AchievementId, Content, TrophyTrack } from '@facet/content';
import { MAX_STARS, isElementalFamily } from '@facet/content';
import { completedSets, gemById } from './economy';
import type { GameState } from './types';

export interface AchievementProgress {
  /** Current count, capped at `goal`. */
  value: number;
  goal: number;
}

type Counter = (s: GameState, content: Content) => number;

const relicsOwned: Counter = (s, c) =>
  c.gems.reduce((n, g) => n + (g.family === null && g.id in s.collection ? 1 : 0), 0);

const fiveStars: Counter = (s) => {
  let n = 0;
  for (const id in s.collection) if (s.collection[id]!.stars >= MAX_STARS) n++;
  return n;
};

/** Lifetime counter behind each trophy track. */
export const TRACK_COUNTERS: Readonly<Record<TrophyTrack, Counter>> = {
  packsOpened: (s) => s.stats.totalPacksOpened,
  uniqueGems: (s) => Object.keys(s.collection).length,
  depthRecord: (s) => Math.max(s.records.bestDepth, s.run.lode.depth),
  bossesBeaten: (s) => s.stats.bossesBeaten,
  refines: (s) => s.refines,
  taps: (s) => s.stats.totalTaps,
  glintsCaught: (s) => s.stats.glintsCaught,
  fiveStarGems: fiveStars,
  sets: (s, c) => completedSets(s, c).size,
  relics: relicsOwned,
  sealedPacks: (s) => s.stats.sealedPacksOpened,
  dustEarned: (s) => s.stats.totalDustEarned,
  // Elemental Realms: realms visited plus Sigils earned (E1 sets goals against it).
  realms: (s) => s.realm.visited.length + s.realm.sigils.length,
  // Walks the collection, not the 853-gem catalogue (runs on every full trophy check).
  elementalGems: (s, c) => {
    const gems = gemById(c);
    let n = 0;
    for (const id in s.collection) if (isElementalFamily(gems.get(id)?.family)) n++;
    return n;
  },
};

/**
 * Tracks whose counter only moves on tick-paced events (taps, Dust, depth,
 * bosses, Glints): cheap to check every tick. The rest change with the
 * collection or a Refine and are checked when those happen.
 */
export const TICK_TRACKS: readonly TrophyTrack[] = [
  'taps',
  'dustEarned',
  'depthRecord',
  'bossesBeaten',
  'glintsCaught',
];

const count = (value: number, goal: number): AchievementProgress => ({
  value: Math.max(0, Math.min(value, goal)),
  goal,
});

/** Progress toward a trophy, or null when the id is not a tracked trophy. */
export function achievementProgress(
  id: AchievementId,
  state: GameState,
  content: Content,
): AchievementProgress | null {
  const def = content.achievements.find((a) => a.id === id);
  if (!def?.track || def.goal === undefined) return null;
  return count(TRACK_COUNTERS[def.track](state, content), def.goal);
}

/**
 * Ids in content order that are earned but not yet recorded on the state.
 * `tracks` limits the check (each listed track's counter is read once).
 */
export function earnedTrophies(
  state: GameState,
  content: Content,
  tracks?: readonly TrophyTrack[],
): AchievementId[] {
  const have = new Set(state.achievements);
  const values = new Map<TrophyTrack, number>();
  const out: AchievementId[] = [];
  for (const a of content.achievements) {
    if (!a.track || a.goal === undefined || have.has(a.id)) continue;
    if (tracks && !tracks.includes(a.track)) continue;
    let v = values.get(a.track);
    if (v === undefined) {
      v = TRACK_COUNTERS[a.track](state, content);
      values.set(a.track, v);
    }
    if (v >= a.goal) out.push(a.id);
  }
  return out;
}
