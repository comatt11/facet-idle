import type { GemDef } from '../types';
import { placeholderFamily } from './placeholder';

/**
 * Lightbloom: the Nature realm's Lumen column. Placeholder (R0) until R4
 * (Nature content) writes the 20 gems. Keep the ids from placeholderFamily.
 */
export const LIGHTBLOOM_GEMS: readonly GemDef[] = placeholderFamily('lightbloom');
