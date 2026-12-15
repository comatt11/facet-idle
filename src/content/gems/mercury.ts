import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Mercury: the Metal realm's Tide column. Placeholder (R0) until R6
 * (Metal content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const MERCURY_GEMS: readonly GemDef[] = placeholderFamily('mercury');
