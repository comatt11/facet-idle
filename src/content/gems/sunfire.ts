import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Sunfire: the Fire realm's Lumen column. Placeholder (R0) until R1
 * (Fire content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SUNFIRE_GEMS: readonly GemDef[] = placeholderFamily('sunfire');
