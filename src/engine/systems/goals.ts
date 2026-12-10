/** Next-up goal ranking (X6 owns this file). X0 stub: no goals. */
import type { Content } from '@facet/content';
import type { Mods } from '../economy';
import type { GameState, Goal, LodeView } from '../types';

/** Goals sorted best first. Never include a goal the player cannot reach. */
export function nextGoals(_s: GameState, _content: Content, _m: Mods, _lode: LodeView): Goal[] {
  return [];
}
