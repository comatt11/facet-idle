import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Windseed: the Nature realm's Storm column. Placeholder (R0) until R4
 * (Nature content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const WINDSEED_GEMS: readonly GemDef[] = placeholderFamily('windseed');
