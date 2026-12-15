import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Polarnight: the Ice realm's Umbra column. Placeholder (R0) until R3
 * (Ice content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const POLARNIGHT_GEMS: readonly GemDef[] = placeholderFamily('polarnight');
