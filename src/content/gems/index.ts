import type { GemDef } from '../types';
import { EMBER_GEMS } from './ember';
import { TIDE_GEMS } from './tide';
import { VERDANT_GEMS } from './verdant';
import { STORM_GEMS } from './storm';
import { UMBRA_GEMS } from './umbra';
import { LUMEN_GEMS } from './lumen';
import { RELIC_GEMS } from '../relics';
import { BLAZE_GEMS } from './blaze';
import { STEAM_GEMS } from './steam';
import { CHARWOOD_GEMS } from './charwood';
import { FIREBOLT_GEMS } from './firebolt';
import { SMOKEGLASS_GEMS } from './smokeglass';
import { SUNFIRE_GEMS } from './sunfire';
import { GEYSER_GEMS } from './geyser';
import { TORRENT_GEMS } from './torrent';
import { LAGOON_GEMS } from './lagoon';
import { WATERSPOUT_GEMS } from './waterspout';
import { FATHOM_GEMS } from './fathom';
import { WAVELIGHT_GEMS } from './wavelight';
import { THAW_GEMS } from './thaw';
import { SNOWDRIFT_GEMS } from './snowdrift';
import { PERMAFROST_GEMS } from './permafrost';
import { HAIL_GEMS } from './hail';
import { POLARNIGHT_GEMS } from './polarnight';
import { RIME_GEMS } from './rime';
import { BRIAR_GEMS } from './briar';
import { MARSH_GEMS } from './marsh';
import { BLOOM_GEMS } from './bloom';
import { WINDSEED_GEMS } from './windseed';
import { SPORE_GEMS } from './spore';
import { LIGHTBLOOM_GEMS } from './lightbloom';
import { SCREE_GEMS } from './scree';
import { DELTA_GEMS } from './delta';
import { THISTLE_GEMS } from './thistle';
import { GUST_GEMS } from './gust';
import { MIRAGE_GEMS } from './mirage';
import { SUNSAND_GEMS } from './sunsand';
import { SLAG_GEMS } from './slag';
import { MERCURY_GEMS } from './mercury';
import { PATINA_GEMS } from './patina';
import { ALLOY_GEMS } from './alloy';
import { IRON_GEMS } from './iron';
import { GILT_GEMS } from './gilt';

/**
 * The 120 surface family gems in family order, the 13 relics, then the 720
 * elemental gems in ELEMENTAL_FAMILIES order (realm-major; schema 8). 853
 * entries. Elemental gems go last so surface indexes and pick order stay as they were.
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
  ...STEAM_GEMS,
  ...CHARWOOD_GEMS,
  ...FIREBOLT_GEMS,
  ...SMOKEGLASS_GEMS,
  ...SUNFIRE_GEMS,
  ...GEYSER_GEMS,
  ...TORRENT_GEMS,
  ...LAGOON_GEMS,
  ...WATERSPOUT_GEMS,
  ...FATHOM_GEMS,
  ...WAVELIGHT_GEMS,
  ...THAW_GEMS,
  ...SNOWDRIFT_GEMS,
  ...PERMAFROST_GEMS,
  ...HAIL_GEMS,
  ...POLARNIGHT_GEMS,
  ...RIME_GEMS,
  ...BRIAR_GEMS,
  ...MARSH_GEMS,
  ...BLOOM_GEMS,
  ...WINDSEED_GEMS,
  ...SPORE_GEMS,
  ...LIGHTBLOOM_GEMS,
  ...SCREE_GEMS,
  ...DELTA_GEMS,
  ...THISTLE_GEMS,
  ...GUST_GEMS,
  ...MIRAGE_GEMS,
  ...SUNSAND_GEMS,
  ...SLAG_GEMS,
  ...MERCURY_GEMS,
  ...PATINA_GEMS,
  ...ALLOY_GEMS,
  ...IRON_GEMS,
  ...GILT_GEMS,
];
