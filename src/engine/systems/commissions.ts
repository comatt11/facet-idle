/**
 * Commissions (X7 owns this file). Days arrive as action arguments
 * (rollCommissions(dayKey)); the engine has no clock.
 */
import { NotImplementedError } from '../errors';
import type { GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

const OWNER = 'X7 haul and commissions';

export const commissionsSystem: EngineSystem = {
  id: 'commissions',
};

export function rollCommissions(_s: GameState, _dayKey: string, _ctx: SystemContext): void {
  throw new NotImplementedError('rollCommissions', OWNER);
}

export function claimCommission(_s: GameState, _slot: number, _ctx: SystemContext): void {
  throw new NotImplementedError('claimCommission', OWNER);
}

export function claimCommissionCrate(_s: GameState, _ctx: SystemContext): void {
  throw new NotImplementedError('claimCommissionCrate', OWNER);
}
