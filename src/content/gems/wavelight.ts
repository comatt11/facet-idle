import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Wavelight: the Water realm's Lumen column. Placeholder (R0) until R2
 * (Water content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const WAVELIGHT_GEMS: readonly GemDef[] = placeholderFamily('wavelight');
