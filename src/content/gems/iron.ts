import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Iron: the Metal realm's Umbra column. Placeholder (R0) until R6
 * (Metal content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const IRON_GEMS: readonly GemDef[] = placeholderFamily('iron');
