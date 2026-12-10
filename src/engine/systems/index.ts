/**
 * Engine systems registry (Phase 1, X0). store.ts runs every system's hooks in
 * this order; mods.ts runs their `mods` hooks after the base modifiers.
 * A new system is one file here plus one line in SYSTEMS.
 */
import { commissionsSystem } from './commissions';
import { glintSystem } from './glint';
import { lodeSystem } from './lode';
import { radiantSystem } from './radiant';
import { sealsSystem } from './seals';
import { trophiesSystem } from './trophies';
import type { EngineSystem } from './types';

export type { ActionEvent, EngineSystem, SystemContext } from './types';

/** Hook order. Trophies last: it sees counters the other systems updated in the same action. */
export const SYSTEMS: readonly EngineSystem[] = [
  lodeSystem,
  sealsSystem,
  glintSystem,
  radiantSystem,
  commissionsSystem,
  trophiesSystem,
];
