import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Patina: the Metal realm's Verdant column. Placeholder (R0) until R6
 * (Metal content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const PATINA_GEMS: readonly GemDef[] = placeholderFamily('patina');
