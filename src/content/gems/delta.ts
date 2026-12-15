import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Delta: the Sand realm's Tide column. Placeholder (R0) until R5
 * (Sand content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const DELTA_GEMS: readonly GemDef[] = placeholderFamily('delta');
