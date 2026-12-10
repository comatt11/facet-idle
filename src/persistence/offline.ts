/**
 * Offline earnings (design doc, "Offline progress, save/load and versioning").
 *
 *   awayS    = max(0, now - lastSeen) / 1000
 *   capS     = 8 h base + 4 h per Long Shift level + 4 h Tide set + 8 h Sleeper's Pillow
 *   rate     = 0.5 base + 0.1 per Night Crew level, 1.0 with the Hourglass Shard relic, capped at 1
 *   elapsedS = min(awayS, capS)
 *   dust     = elapsedS * incomeAtSave * rate
 *
 * Income is the value sampled at save time (state.incomeAtSave), never a recompute.
 * Offline packs: Auto-Opener Mk II opens min(queue, floor(elapsedS / intervalS)) queued packs.
 * Rolling pack contents is the engine's job (collectOffline); this module only
 * reports how many packs the engine should open, so `opened` here is always [].
 *
 * Return Haul (X7): one pack per 2 h away (cap 4 + 1 per Long Shift level), one
 * tier under the best unlocked. The preview lists them unsealed; collectOffline
 * rolls their seals.
 */
import type { Content } from '@facet/content';
import type { GameState, OfflineResult } from '@facet/engine';
import { computeMods, previewHaul } from '@facet/engine';

export const OFFLINE_BASE_CAP_S = 8 * 3600;
export const OFFLINE_BASE_RATE = 0.5;
export const OFFLINE_MAX_RATE = 1;
/** Tide family set bonus (design doc, set table): offline cap +4 h. */
export const TIDE_SET_CAP_BONUS_S = 4 * 3600;
/** Relic effect / gem ids the engine recognises as "offline earnings at 100% rate". */
export const FULL_RATE_RELIC_IDS: readonly string[] = ['hourglass-shard', 'offline-full-rate'];

export interface OfflineParams {
  capS: number;
  rate: number;
  /** Seconds of absence per offline pack, or null without Auto-Opener Mk II. */
  autoOpenIntervalS: number | null;
}

export interface OfflineBudget extends OfflineParams {
  awayS: number;
  elapsedS: number;
  capped: boolean;
  dust: number;
  /** Queued packs the engine should open offline. */
  packsToOpen: number;
}

/**
 * Offline parameters come from the engine's resolved modifiers, so the
 * welcome-back preview always matches what collectOffline grants (Long Shift,
 * Night Crew, Tide set, Hourglass Shard, Sleeper's Pillow, Mk II, Tinker's Gear).
 */
export function offlineParams(state: GameState, content: Content): OfflineParams {
  const m = computeMods(state, content);
  return {
    capS: m.offlineCapS,
    rate: Math.min(OFFLINE_MAX_RATE, m.offlineRate),
    autoOpenIntervalS: m.offlineAutoOpenerIntervalS,
  };
}

export function computeOfflineBudget(
  state: GameState,
  nowMs: number,
  content: Content,
): OfflineBudget {
  const params = offlineParams(state, content);
  const awayS = Math.max(0, (nowMs - state.lastSeen) / 1000);
  const elapsedS = Math.min(awayS, params.capS);
  const income = Math.max(0, state.incomeAtSave);
  const dust = elapsedS * income * params.rate;
  const packsToOpen =
    params.autoOpenIntervalS === null
      ? 0
      : Math.min(state.packQueue.length, Math.floor(elapsedS / params.autoOpenIntervalS));
  return { ...params, awayS, elapsedS, capped: awayS > params.capS, dust, packsToOpen };
}

export function computeOffline(state: GameState, nowMs: number, content: Content): OfflineResult {
  const b = computeOfflineBudget(state, nowMs, content);
  return {
    elapsedS: b.elapsedS,
    awayS: b.awayS,
    dust: b.dust,
    opened: [],
    haul: previewHaul(state, b.awayS, content),
    lodesBroken: 0,
    colossusDamage: 0,
  };
}
