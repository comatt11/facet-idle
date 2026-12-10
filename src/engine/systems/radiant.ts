/** Radiant gems (X5 owns this file). */
import type { GemId } from '@facet/content';
import { NotImplementedError } from '../errors';
import type { GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

export const radiantSystem: EngineSystem = {
  id: 'radiant',
};

export function makeRadiant(_s: GameState, _id: GemId, _ctx: SystemContext): void {
  throw new NotImplementedError('makeRadiant', 'X5 workshop');
}
