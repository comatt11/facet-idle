import type { GemDef } from '../types';
import { EMBER_GEMS } from './ember';
import { TIDE_GEMS } from './tide';
import { VERDANT_GEMS } from './verdant';
import { STORM_GEMS } from './storm';
import { UMBRA_GEMS } from './umbra';
import { LUMEN_GEMS } from './lumen';
import { RELIC_GEMS } from '../relics';

/** The 120 family gems, in family order, then the 12 relics. 132 entries. */
export const GEMS: readonly GemDef[] = [
  ...EMBER_GEMS,
  ...TIDE_GEMS,
  ...VERDANT_GEMS,
  ...STORM_GEMS,
  ...UMBRA_GEMS,
  ...LUMEN_GEMS,
  ...RELIC_GEMS,
];
