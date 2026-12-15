import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Sunsand: the Sand realm's Lumen column. Placeholder (R0) until R5
 * (Sand content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const SUNSAND_GEMS: readonly GemDef[] = placeholderFamily('sunsand');
