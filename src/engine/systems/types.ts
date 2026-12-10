/**
 * Engine systems contract (Phase 1, X0). A system is one file under
 * src/engine/systems/ with optional hooks. store.ts calls the hooks; a system
 * thread edits its own file and never store.ts.
 *
 * Every hook receives the action's draft state: mutate it freely, but replace
 * (never mutate) objects that came from the previous state and that draft() did
 * not copy (collection entries, queue entries, nested lode/glint objects are
 * copied; see draft() in store.ts). Hooks are pure: no clock, no DOM, no timers.
 */
import type { Content, GemId, PackTier, PrismPerkId, UpgradeId } from '@facet/content';
import type { Mods } from '../economy';
import type { EventEmitter } from '../events';
import type { Rng } from '../rng';
import type { GameState, OfflineResult, OpenResult, QueuedPack } from '../types';

/** What the store hands a hook. */
export interface SystemContext {
  readonly content: Content;
  readonly events: EventEmitter;
  /** Injected clock (unix ms). Use only for timestamps such as firstFound. */
  readonly now: () => number;
  /** Modifiers resolved at the start of the action. */
  readonly mods: Mods;
  /** Add Dust and count it in stats.totalDustEarned. */
  addDust(s: GameState, amount: number): void;
  /** Add Shards and count them in stats.totalShardsEarned (emits hud.shards.count). */
  addShards(s: GameState, amount: number): void;
  /** Append free packs to the queue and emit pack.granted. */
  grantPacks(s: GameState, packs: QueuedPack[]): void;
  /** Draw from the save's RNG; the state is written back to s.rng when fn returns. */
  withRng<T>(s: GameState, fn: (rng: Rng) => T): T;
  /** Dust per second right now for the draft. */
  income(s: GameState): number;
}

/**
 * Action dispatch hook payloads: one per state-changing action, sent after the
 * action applied. Payload objects may be mutated where noted.
 */
export type ActionEvent =
  | { type: 'tap'; weak: boolean; dust: number }
  | { type: 'buyMine' }
  /** `packs` are the entries just pushed onto the queue; the seals system may set their seal. */
  | { type: 'buyPack'; tier: PackTier; count: number; packs: QueuedPack[] }
  | { type: 'buyUpgrade'; id: UpgradeId; level: number }
  | { type: 'buyPrismPerk'; id: PrismPerkId; level: number }
  | { type: 'craftGem'; id: GemId }
  | { type: 'rerollCard'; index: number; result: OpenResult }
  /** `result` may be extended: push to result.haul (and the queue), add to lodesBroken. */
  | { type: 'collectOffline'; elapsedS: number; awayS: number; result: OfflineResult };

export interface EngineSystem {
  readonly id: string;
  /**
   * Adjust resolved modifiers (Renown, Frenzy, seal base chance). Runs last in
   * computeMods (mods.ts). Must read only state and content: it runs inside every mods
   * recompute, including the persistence offline preview.
   */
  mods?(s: Readonly<GameState>, content: Content, m: Mods): void;
  /** Every tick and warp step, after income is credited. dtS > 0. */
  tick?(s: GameState, dtS: number, ctx: SystemContext): void;
  /** After a pack is applied (manual, bulk, auto-opener, offline). */
  packOpened?(s: GameState, result: OpenResult, ctx: SystemContext): void;
  /** After Refine reset the run (s.run is already fresh) and before refine.done is emitted. */
  refine?(s: GameState, ctx: SystemContext): void;
  /** After every other state-changing action. */
  action?(s: GameState, action: ActionEvent, ctx: SystemContext): void;
}
