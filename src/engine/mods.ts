/**
 * Resolved modifiers: the base modifiers from economy.ts, then every engine
 * system's `mods` hook (Renown, Frenzy, seal base chance) in registry order.
 */
import type { Content } from '@facet/content';
import type { Mods } from './economy';
import { computeBaseMods } from './economy';
import { SYSTEMS } from './systems';
import type { GameState } from './types';

export function computeMods(state: GameState, content: Content): Mods {
  const m = computeBaseMods(state, content);
  for (const sys of SYSTEMS) sys.mods?.(state, content, m);
  return m;
}
