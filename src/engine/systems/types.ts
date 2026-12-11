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
import type {
  Content,
  EmplacementTypeId,
  EssencePerkId,
  GemId,
  LodeTraitId,
  PackTier,
  PrismPerkId,
  UpgradeId,
} from '@facet/content';
import type { Mods } from '../economy';
import type { EventEmitter } from '../events';
import type { Rng } from '../rng';
import type {
  AttuneResult,
  BulkOpen,
  GameState,
  OfflineResult,
  OpenResult,
  QueuedPack,
  RevealedCard,
} from '../types';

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
  // Phase 2 ---------------------------------------------------------------
  /**
   * Buy one turret as the player would (Foreman). Returns false, changing
   * nothing, when Dust is short. Dispatches the buyMine action with auto: true.
   */
  buyMine(s: GameState): boolean;
  /**
   * Buy `count` packs of a tier as the player would (Quartermaster): price
   * growth, seals and Fool's Coin apply. Returns false, changing nothing, when
   * the tier is locked or Dust is short. Dispatches buyPack with auto: true.
   */
  buyPacks(s: GameState, tier: PackTier, count: number): boolean;
  /**
   * Apply one gem to the collection exactly like a pack card (Fusion Press):
   * new, star or shatter, Shards and Dust credited, sets settled, tiers unlocked.
   */
  applyGem(s: GameState, id: GemId): RevealedCard;
  // Elemental Realms ------------------------------------------------------
  /**
   * Run every system's lodeBroken hook. The lode system calls it after an online
   * break or boss win. Optional so hand-built test contexts need not supply it.
   */
  lodeBroken?(s: GameState, info: LodeBreak): void;
}

/**
 * Action dispatch hook payloads: one per state-changing action, sent after the
 * action applied. Payload objects may be mutated where noted.
 */
export type ActionEvent =
  | { type: 'tap'; weak: boolean; dust: number }
  /** auto: bought by Foreman (Phase 2). */
  | { type: 'buyMine'; auto?: boolean }
  /**
   * `packs` are the entries just pushed onto the queue; the seals system may set
   * their seal. auto: bought by Quartermaster (Phase 2).
   */
  | { type: 'buyPack'; tier: PackTier; count: number; packs: QueuedPack[]; auto?: boolean }
  | { type: 'buyUpgrade'; id: UpgradeId; level: number }
  | { type: 'buyPrismPerk'; id: PrismPerkId; level: number }
  | { type: 'craftGem'; id: GemId }
  | { type: 'rerollCard'; index: number; result: OpenResult }
  /** `result` may be extended: push to result.haul (and the queue), add to lodesBroken. */
  | { type: 'collectOffline'; elapsedS: number; awayS: number; result: OfflineResult }
  // Phase 2
  | { type: 'setHardpoint'; slot: number; emplacement: EmplacementTypeId | null }
  | { type: 'unlockEmplacement'; id: EmplacementTypeId }
  // Turret expansion
  | { type: 'setSocket'; slot: number; gemId: GemId | null }
  | { type: 'buyMark'; emplacement: EmplacementTypeId; mark: number }
  | { type: 'fireVolley' }
  // Hardpoint redesign
  | { type: 'fireUlt'; slot: number; emplacement: EmplacementTypeId }
  // Elemental Realms
  | { type: 'buyEssencePerk'; id: EssencePerkId }
  | { type: 'collectSeeds'; packs: QueuedPack[] };

/** What lodeBroken hooks receive: the lode that just broke, before the next one spawned. */
export interface LodeBreak {
  depth: number;
  trait: LodeTraitId;
  boss: boolean;
  /** A farm lode (boss waiting): pays its core only. */
  farming: boolean;
  /** The layer is the attuned realm's layer. */
  realmLayer: boolean;
  /** Raw damage past 0 HP (before the next lode's factor). */
  overkill: number;
}

export interface EngineSystem {
  readonly id: string;
  /**
   * Adjust resolved modifiers (Renown, Frenzy, seal base chance). Runs last in
   * computeMods (mods.ts). Must read only state and content: it runs inside every mods
   * recompute, including the persistence offline preview.
   */
  mods?(s: Readonly<GameState>, content: Content, m: Mods): void;
  /**
   * Turret expansion. Every tick and warp step, before income is credited
   * (the Volley timer: income must see a burst that starts this step). dtS > 0.
   */
  preTick?(s: GameState, dtS: number, ctx: SystemContext): void;
  /** Every tick and warp step, after income is credited. dtS > 0. */
  tick?(s: GameState, dtS: number, ctx: SystemContext): void;
  /** After a pack is applied (manual, bulk, auto-opener, offline). */
  packOpened?(s: GameState, result: OpenResult, ctx: SystemContext): void;
  /** After Refine reset the run (s.run is already fresh) and before refine.done is emitted. */
  refine?(s: GameState, ctx: SystemContext): void;
  /** After every other state-changing action. */
  action?(s: GameState, action: ActionEvent, ctx: SystemContext): void;
  /**
   * Phase 2. After a bulk open (openBulk / openPacks) applied every pack, before
   * the action returns. May apply gems and push to bulk.fusions (Fusion Press).
   */
  bulkOpened?(s: GameState, bulk: BulkOpen, ctx: SystemContext): void;
  /**
   * Elemental Realms. After a lode (or boss) broke online and paid, before the
   * next lode spawns. Offline breaks do not call it. (Growth Seeds, Burn reset, Flow.)
   */
  lodeBroken?(s: GameState, info: LodeBreak, ctx: SystemContext): void;
  /**
   * Elemental Realms. After attune() reset the run, Prisms and Prism perks and set
   * realm.current, before attune.done is emitted. `result` may be extended (packs).
   */
  attune?(s: GameState, result: AttuneResult, ctx: SystemContext): void;
}
