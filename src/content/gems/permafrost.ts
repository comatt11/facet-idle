import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Permafrost: the Ice realm's Verdant column. Placeholder (R0) until R3
 * (Ice content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const PERMAFROST_GEMS: readonly GemDef[] = placeholderFamily('permafrost');
