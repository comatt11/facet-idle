import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Gust: the Sand realm's Storm column. Placeholder (R0) until R5
 * (Sand content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const GUST_GEMS: readonly GemDef[] = placeholderFamily('gust');
