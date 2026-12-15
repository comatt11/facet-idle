import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Snowdrift: the Ice realm's Tide column. Placeholder (R0) until R3
 * (Ice content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SNOWDRIFT_GEMS: readonly GemDef[] = placeholderFamily('snowdrift');
