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
export { computeMods, packCost, packsBoughtThisRun } from './economy';
/** Mine and seam maths for the Mine screen. */
export { mineCost, mineCostAt, mineCostFor, nextSeamAt, seamMultiplier, seamsFor } from './economy';
export { prismsForScore } from './economy';
export type { Mods, TurretFire } from './economy';
export { turretFire, turretMult } from './economy';
export { achievementProgress } from './achievements';
export type { AchievementProgress } from './achievements';
