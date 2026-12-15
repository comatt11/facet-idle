import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Steam: the Fire realm's Tide column. Placeholder (R0) until R1
 * (Fire content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const STEAM_GEMS: readonly GemDef[] = placeholderFamily('steam');
