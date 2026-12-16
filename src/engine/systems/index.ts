/**
 * Engine systems registry (Phase 1, X0; Phase 2 systems added by Y0). store.ts runs every system's hooks in
 * this order; mods.ts runs their `mods` hooks after the base modifiers.
 * A new system is one file here plus one line in SYSTEMS.
 */
import { armorySystem } from './armory';
import { automationSystem } from './automation';
import { boostersSystem } from './boosters';
import { colossusSystem } from './colossus';
import { commissionsSystem } from './commissions';
import { emplacementsSystem } from './emplacements';
import { fusionSystem } from './fusion';
import { glintSystem } from './glint';
import { lodeSystem } from './lode';
import { radiantSystem } from './radiant';
import { realmSystem } from './realm';
import { realmRulesSystem } from './realm-rules';
import { sealsSystem } from './seals';
import { socketsSystem } from './sockets';
import { trophiesSystem } from './trophies';
import type { EngineSystem } from './types';
import { volleySystem } from './volley';

export type { ActionEvent, EngineSystem, SystemContext } from './types';

/**
 * Hook order. Emplacements before lode (its tick updates the battery the lode
 * damage reads next action); automation and Colossus after lode (they see this
 * tick's breaks); trophies last: it sees counters the other systems updated in
 * the same action. Turret expansion (T0): volley first (its preTick is the
 * Overcharge timer, before income); sockets and armory before emplacements so
 * their mods hooks run first and emplacements can read Marks. Elemental Realms
 * (E0): realm and realm-rules before emplacements and lode, so the rule fields of
 * Mods.damage (chevron multipliers, boss HP) are set before those systems read them.
 * Boosters after Colossus (its tick pays a fragment for a defeat in the same tick).
 */
export const SYSTEMS: readonly EngineSystem[] = [
  volleySystem,
  socketsSystem,
  armorySystem,
  realmSystem,
  realmRulesSystem,
  emplacementsSystem,
  lodeSystem,
  sealsSystem,
  glintSystem,
  radiantSystem,
  fusionSystem,
  automationSystem,
  colossusSystem,
  boostersSystem,
  commissionsSystem,
  trophiesSystem,
];
