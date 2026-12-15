/**
 * content package. Owns the gem catalog, pack tables, upgrade and perk
 * definitions. Depends on nothing.
 */
export * from './types';
export * from './validate';
export * from './catalog-checks';
export { GEMS } from './gems/index';
export { RELIC_EFFECTS, RELIC_GEMS } from './relics';
export { PACKS, ROYAL_KEY_DROP_CHANCE, REROLL_KEY_COST, MUSEUM_MYTHIC_PITY_PACKS } from './packs';
export { UPGRADES, UPGRADE_COST_GROWTH } from './upgrades';
export { PRISM_PERKS, OFFLINE_BASE_CAP_HOURS, OFFLINE_BASE_RATE } from './perks';
export {
  SETS,
  SET_EFFECT_IDS,
  FAMILY_COMPLETE_KEYS,
  ELEMENTAL_COMPLETE_EFFECT,
  realmSets,
  sigilEffectId,
  spectrumEffectId,
} from './sets';
export { placeholderFamily, placeholderGemId } from './gems/placeholder';
export { ACHIEVEMENTS, TROPHY_TIER_SHARDS, TROPHY_TRACK_NAMES } from './achievements';
export { BOSS_DROPS, BOSS_FIRST_CLEAR, LODE_TUNING, LODE_TRAITS_DEF } from './lodes';
export type { BossPackDef } from './lodes';
export { SEAL_TUNING, SEALS_DEF } from './seals';
export { COMMISSIONS, COMMISSION_TUNING, HAUL_TUNING } from './commissions';
export { EMPLACEMENTS_DEF } from './emplacements';
export { COLOSSUS_TUNING } from './colossus';
export { FOCUS_ELEMENTS_DEF } from './focus';
export { REALMS_DEF, ESSENCE_PERKS } from './realms';
import type { Content } from './types';
import { GEMS } from './gems/index';
import { RELIC_EFFECTS } from './relics';
import { PACKS } from './packs';
import { UPGRADES } from './upgrades';
import { PRISM_PERKS } from './perks';
import { SETS } from './sets';
import { ACHIEVEMENTS } from './achievements';
import { LODE_TRAITS_DEF } from './lodes';
import { SEALS_DEF } from './seals';
import { COMMISSIONS } from './commissions';
import { EMPLACEMENTS_DEF } from './emplacements';
import { FOCUS_ELEMENTS_DEF } from './focus';
import { ESSENCE_PERKS, REALMS_DEF } from './realms';

/** The launch catalog. Validated once at startup with assertValidContent. */
export const CONTENT: Content = {
  gems: GEMS,
  packs: PACKS,
  upgrades: UPGRADES,
  prismPerks: PRISM_PERKS,
  sets: SETS,
  relicEffects: RELIC_EFFECTS,
  achievements: ACHIEVEMENTS,
  lodeTraits: LODE_TRAITS_DEF,
  seals: SEALS_DEF,
  commissions: COMMISSIONS,
  emplacements: EMPLACEMENTS_DEF,
  focusElements: FOCUS_ELEMENTS_DEF,
  realms: REALMS_DEF,
  essencePerks: ESSENCE_PERKS,
};
