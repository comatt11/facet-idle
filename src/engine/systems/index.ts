/**
 * Engine systems registry (Phase 1, X0; Phase 2 systems added by Y0). store.ts runs every system's hooks in
 * this order; mods.ts runs their `mods` hooks after the base modifiers.
 * A new system is one file here plus one line in SYSTEMS.
 */
import { automationSystem } from './automation';
import { colossusSystem } from './colossus';
import { commissionsSystem } from './commissions';
import { emplacementsSystem } from './emplacements';
import { fusionSystem } from './fusion';
import { glintSystem } from './glint';
import { lodeSystem } from './lode';
import { radiantSystem } from './radiant';
import { sealsSystem } from './seals';
import { trophiesSystem } from './trophies';
import type { EngineSystem } from './types';

export type { ActionEvent, EngineSystem, SystemContext } from './types';

/**
 * Hook order. Emplacements before lode (its tick updates the battery the lode
 * damage reads next action); automation and Colossus after lode (they see this
 * tick's breaks); trophies last: it sees counters the other systems updated in
 * the same action.
 */
export const SYSTEMS: readonly EngineSystem[] = [
  emplacementsSystem,
  lodeSystem,
  sealsSystem,
  glintSystem,
  radiantSystem,
  fusionSystem,
  automationSystem,
  colossusSystem,
  commissionsSystem,
  trophiesSystem,
];
