import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Marsh: the Nature realm's Tide column. Placeholder (R0) until R4
 * (Nature content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const MARSH_GEMS: readonly GemDef[] = placeholderFamily('marsh');
