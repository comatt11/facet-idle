import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Thaw: the Ice realm's Ember column. Placeholder (R0) until R3
 * (Ice content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const THAW_GEMS: readonly GemDef[] = placeholderFamily('thaw');
