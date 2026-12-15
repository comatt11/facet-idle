import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Hail: the Ice realm's Storm column. Placeholder (R0) until R3
 * (Ice content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const HAIL_GEMS: readonly GemDef[] = placeholderFamily('hail');
