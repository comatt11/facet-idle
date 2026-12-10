/**
 * Trophies, Renown and the milestone track (X3 owns this file). X0 stub: the
 * existing achievement settlement in store.ts keeps running; Renown is 0.
 */
import type { AchievementId, Content } from '@facet/content';
import { NotImplementedError } from '../errors';
import type { GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

const OWNER = 'X3 trophies';

export const trophiesSystem: EngineSystem = {
  id: 'trophies',
};

/** Renown as a fraction (+1% Dust per claimed trophy = 0.01 each). */
export function renown(_s: GameState, _content: Content): number {
  return 0;
}

export function claimTrophy(_s: GameState, _id: AchievementId, _ctx: SystemContext): void {
  throw new NotImplementedError('claimTrophy', OWNER);
}

export function claimMilestone(_s: GameState, _step: number, _ctx: SystemContext): void {
  throw new NotImplementedError('claimMilestone', OWNER);
}
