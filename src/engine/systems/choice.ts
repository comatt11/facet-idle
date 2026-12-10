/**
 * Jeweler's Choice (X4 owns this file). Other systems call offerChoice to
 * queue an offer; the UI calls chooseGem through the store.
 */
import { NotImplementedError } from '../errors';
import type { ChoiceSource, GameState } from '../types';
import type { SystemContext } from './types';

const OWNER = 'X4 seals and queue';

/** Roll three gems and append an offer to state.choices (emits choice.offered). */
export function offerChoice(_s: GameState, _source: ChoiceSource, _ctx: SystemContext): void {
  throw new NotImplementedError('offerChoice', OWNER);
}

export function chooseGem(_s: GameState, _offer: number, _pick: number, _ctx: SystemContext): void {
  throw new NotImplementedError('chooseGem', OWNER);
}
