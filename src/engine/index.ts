/**
 * engine package. Pure simulation: no DOM, no timers, no storage.
 * Depends on content only.
 */
export * from './types';
export * from './events';
export * from './errors';
export * from './rng';
export * from './state';
export * from './format';
export type { GameActions } from './actions';
export type { Derived, GameStore, StoreOptions } from './store';
export { createStore } from './store';
export type { SimOptions, SimPolicy, SimReport, SimSample } from './simulator';
export { simulate } from './simulator';
export { createGreedyPolicy } from './simulator';
export type { GreedyPolicyOptions } from './simulator';
export * from './tuning';
export { createFixtureContent } from './fixture';
/** Resolved modifiers (offline cap/rate, Mk II interval...). Persistence previews offline earnings with it. */
export {
  packCost,
  packPriceSteps,
  packSupply,
  packSupplyDebt,
  packsAhead,
  packsBoughtThisRun,
} from './economy';
export { computeMods } from './mods';
/** Mine and seam maths for the Mine screen. */
export { mineCost, mineCostAt, mineCostFor, nextSeamAt, seamMultiplier, seamsFor } from './economy';
export { prismsForScore } from './economy';
export type { Mods, TurretFire } from './economy';
export { turretFire, turretMult } from './economy';
export { achievementProgress } from './achievements';
export type { AchievementProgress } from './achievements';
/** X3: trophies, Renown and the milestone track. */
export {
  claimableMilestones,
  claimableTrophies,
  milestoneGems,
  milestoneReward,
  milestoneSteps,
  milestoneStepsFor,
  MILESTONE_GEMS_PER_STEP,
  RENOWN_CAP,
  RENOWN_PER_TROPHY,
} from './systems/trophies';
export type { MilestoneReward } from './systems/trophies';

/** Phase 1 (X0): lode maths for the Mine screen, systems contract, fixtures for UI labs. */
export { bossHp, isBossDepth, lodeBaseHp } from './systems/lode';
export { commissionTier, haulCap, haulSize, haulTier, previewHaul } from './systems/commissions';
export type { ActionEvent, EngineSystem, SystemContext } from './systems';
export {
  FIXTURE_COMMISSIONS,
  fixtureChoice,
  fixtureCommissions,
  fixtureGlint,
  fixtureLode,
  fixtureSealedQueue,
  phase1FixtureState,
} from './phase1-fixtures';
export type { LodeFixtureOptions, Phase1FixtureOptions } from './phase1-fixtures';

/** X4: seals, open order and Jeweler's Choice. */
export { maybeSeal, rollSealId, sealDrops } from './systems/seals';
export { CHOICE_TUNING, offerChoice, passedShards, rollChoiceGems } from './systems/choice';
export type { BoosterTotals, FragmentStatus } from './boosters';
export {
  boosterTotals,
  boosterValues,
  fragmentStatus,
  neutralBoosterTotals,
  setFragments,
} from './boosters';
export { effectsAt, rollBoosterOffer } from './systems/boosters';
export { SEAL_EFFECTS } from './packs';
/** X5 Workshop: craft price and Radiant rules. */
export { completedSets, craftCost } from './economy';
export {
  RADIANT_BONUS_FRACTION,
  RADIANT_DUPES,
  LUSTRE_STEP,
  familyLustre,
  lustreLevel,
  lustreMult,
  radiantBonus,
  radiantCost,
  radiantIncomeMult,
  radiantReadyIds,
  radiantView,
} from './systems/radiant';
export type { RadiantStatus, RadiantView } from './systems/radiant';

/** Phase 2 (Y0): damage mods, ring and Colossus maths, fixtures for UI labs. */
export type { DamageMods } from './economy';
export { neutralDamageMods } from './economy';
export { damageModsFactor, lodeDps } from './systems/lode';
/** Family layers and mastery: the collection as the Mine's power. */
export { layerFamily, lodeFamily, masteryMult } from './systems/lode';
export {
  familyMastery,
  familyMasteryOf,
  MASTERY_POINTS_PER_GEM,
  radiantCostMultOf,
  starCapOf,
} from './economy';
export {
  emplacementView,
  hardpointStrengths,
  neighbours,
  openHardpoints,
  hardpointCount,
  hardpointOpensAt,
  EXTRA_HARDPOINT_OPEN_DEPTH,
  ultOf,
  slotCharge,
  chevronsFor,
  VETERANCY,
} from './systems/emplacements';
export { colossusCrackStage, colossusView } from './systems/colossus';
export {
  FIXTURE_LOADOUTS,
  FIXTURE_NOW,
  fixtureBattery,
  fixtureBulkWithFusion,
  fixtureColossus,
  fixtureEmplacements,
  depthForOpenHardpoints,
  nextRarity,
  phase2FixtureState,
} from './phase2-fixtures';
export type { ColossusFixtureOptions, Phase2FixtureOptions } from './phase2-fixtures';

/** Coherence pass: where Dust comes from (Mine Power panel, NEW card payoff). */
export { gemPayoff, incomeBreakdown } from './income';
export type { GemPayoff, IncomeBreakdown, IncomeFactor, IncomeFactorId } from './income';

/** Turret expansion (T0): battery view, sockets, Armory, Volley, fixtures for UI labs. */
export { batteryHeat, batteryView } from './battery';
export { socketPoints, socketUnlockMet, socketUnlockProgress, socketView } from './systems/sockets';
export { armoryView, markCost, markOf } from './systems/armory';
export { volleyView } from './systems/volley';
export { critBonusFactor, geodePack } from './systems/lode';
export { colossusDamageMult } from './systems/colossus';
export { volleyActive } from './economy';
export {
  TURRET_FIXTURE_PRESETS,
  VOLLEY_FIXTURE_PHASES,
  fixtureArmory,
  fixtureSockets,
  fixtureVolley,
  turretFixtureState,
} from './turret-fixtures';
export type {
  TurretFixtureOptions,
  TurretFixturePreset,
  VolleyFixturePhase,
} from './turret-fixtures';

// Elemental Realms (E0)
export type { RealmMods } from './economy';
export { neutralRealmMods, ruleStrengths } from './economy';
export { damageLode } from './systems/lode';
export type { AttunePlan } from './systems/realm';
export {
  cycleScore,
  essenceForPrisms,
  familyInPlay,
  inPlayFamilies,
  isSurfaceSet,
  realmView,
  surfaceSetsComplete,
} from './systems/realm';
export type { LodeBreak } from './systems/types';
export {
  FIXTURE_ELEMENT_COLORS,
  fixtureElementalGems,
  fixtureElementalSets,
  fixtureRealmContent,
  fixtureSeeds,
  REALM_FIXTURE_STATES,
  realmFixtureState,
} from './realm-fixtures';
export type { RealmFixtureOptions, RealmFixtureState } from './realm-fixtures';
