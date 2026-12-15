import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Geyser: the Water realm's Ember column. Placeholder (R0) until R2
 * (Water content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const GEYSER_GEMS: readonly GemDef[] = placeholderFamily('geyser');
