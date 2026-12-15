import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Briar: the Nature realm's Ember column. Placeholder (R0) until R4
 * (Nature content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const BRIAR_GEMS: readonly GemDef[] = placeholderFamily('briar');
