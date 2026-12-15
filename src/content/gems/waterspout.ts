import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Waterspout: the Water realm's Storm column. Placeholder (R0) until R2
 * (Water content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const WATERSPOUT_GEMS: readonly GemDef[] = placeholderFamily('waterspout');
