import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Charwood: the Fire realm's Verdant column. Placeholder (R0) until R1
 * (Fire content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const CHARWOOD_GEMS: readonly GemDef[] = placeholderFamily('charwood');
