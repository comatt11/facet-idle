import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Gilt: the Metal realm's Lumen column. Placeholder (R0) until R6
 * (Metal content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const GILT_GEMS: readonly GemDef[] = placeholderFamily('gilt');
