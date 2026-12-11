import type { GemDef } from '../types';
import { EMBER_GEMS } from './ember';
import { TIDE_GEMS } from './tide';
import { VERDANT_GEMS } from './verdant';
import { STORM_GEMS } from './storm';
import { UMBRA_GEMS } from './umbra';
import { LUMEN_GEMS } from './lumen';
import { RELIC_GEMS } from '../relics';
import { BLAZE_GEMS } from './blaze';
import { TORRENT_GEMS } from './torrent';
import { RIME_GEMS } from './rime';
import { BLOOM_GEMS } from './bloom';
import { MIRAGE_GEMS } from './mirage';
import { ALLOY_GEMS } from './alloy';

/**
 * The 120 surface family gems in family order, the 13 relics, then the 120
 * elemental gems in realm order (Elemental Realms, E1). 253 entries. Elemental
 * gems go last so surface indexes and pick order stay as they were.
 */
export const GEMS: readonly GemDef[] = [
  ...EMBER_GEMS,
  ...TIDE_GEMS,
  ...VERDANT_GEMS,
  ...STORM_GEMS,
  ...UMBRA_GEMS,
  ...LUMEN_GEMS,
  ...RELIC_GEMS,
  ...BLAZE_GEMS,
  ...TORRENT_GEMS,
  ...RIME_GEMS,
  ...BLOOM_GEMS,
  ...MIRAGE_GEMS,
  ...ALLOY_GEMS,
];
