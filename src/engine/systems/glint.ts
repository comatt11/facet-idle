/** Glints and Frenzy (X6 owns this file). X0 stub: no Glint ever spawns. */
import { NotImplementedError } from '../errors';
import type { GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

export const glintSystem: EngineSystem = {
  id: 'glint',
};

export function catchGlint(_s: GameState, _ctx: SystemContext): void {
  throw new NotImplementedError('catchGlint', 'X6 glints');
}
