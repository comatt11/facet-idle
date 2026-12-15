import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Firebolt: the Fire realm's Storm column. Placeholder (R0) until R1
 * (Fire content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const FIREBOLT_GEMS: readonly GemDef[] = placeholderFamily('firebolt');
