import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Slag: the Metal realm's Ember column. Placeholder (R0) until R6
 * (Metal content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SLAG_GEMS: readonly GemDef[] = placeholderFamily('slag');
