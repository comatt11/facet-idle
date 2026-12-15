import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Spore: the Nature realm's Umbra column. Placeholder (R0) until R4
 * (Nature content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SPORE_GEMS: readonly GemDef[] = placeholderFamily('spore');
