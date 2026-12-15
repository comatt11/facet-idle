import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Scree: the Sand realm's Ember column. Placeholder (R0) until R5
 * (Sand content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SCREE_GEMS: readonly GemDef[] = placeholderFamily('scree');
