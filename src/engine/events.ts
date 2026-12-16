/**
 * Engine event names (WP0 contract). The audio module (WP8) maps every one of
 * these to a clip; the UI (WP3/WP5) listens for juice. Add names here, never ad hoc.
 */
import type {
  AchievementId,
  Currency,
  EmplacementTypeId,
  Family,
  GemId,
  LodeTraitId,
  PackTier,
  Rarity,
  RealmId,
  SealId,
} from '@facet/content';
import type {
  AttuneResult,
  BoosterFragmentSource,
  BoosterOffer,
  ChoiceOffer,
  GlintPrize,
  OpenResult,
  OwnedBooster,
  QueuedPack,
  RefineResult,
  RevealedCard,
} from './types';

export interface GameEvents {
  'pack.hover': { tier: string };
  'pack.tell.rare': { tier: string };
  'pack.tell.epic': { tier: string };
  'pack.tear': { tier: string };
  'card.flip': { card: RevealedCard };
  'card.reveal.common': { card: RevealedCard };
  'card.reveal.uncommon': { card: RevealedCard };
  'card.reveal.rare': { card: RevealedCard };
  'card.reveal.epic': { card: RevealedCard };
  'card.reveal.legendary': { card: RevealedCard };
  'card.reveal.mythic': { card: RevealedCard };
  'card.new': { card: RevealedCard };
  'card.shatter': { card: RevealedCard };
  'hud.dust.tick': { dust: number };
  'hud.shards.count': { shards: number };
  'upgrade.buy': { id: string; level: number };
  'set.complete': { setId: string };
  'refine.start': Record<string, never>;
  'refine.done': RefineResult;
  /** Not a sound hook, but the UI needs them. */
  'pack.opened': OpenResult;
  'pack.bought': { tier: string; count: number };
  'tier.unlocked': { tier: string };
  'key.dropped': { amount: number };
  'achievement.unlocked': { id: string };
  // Phase 1 ---------------------------------------------------------------
  /** HP crossed 75 / 50 / 25%: stage 1 / 2 / 3. */
  'lode.crack': { depth: number; stage: number };
  'lode.break': {
    depth: number;
    trait: LodeTraitId;
    boss: boolean;
    dust: number;
    shards: number;
    /** Packs dropped (Geode, boss); also emitted as pack.granted. */
    packs: QueuedPack[];
  };
  'boss.start': { depth: number; durationS: number };
  'boss.win': { depth: number; packs: QueuedPack[]; firstClear: boolean };
  /** Nothing is lost. readyInS: estimate until idle damage wins. */
  'boss.fail': { depth: number; readyInS: number };
  /** Free packs added to the queue by any source. Drives drop flights to the Packs tab. */
  'pack.granted': { packs: QueuedPack[] };
  'glint.spawn': { prize: GlintPrize; leftS: number };
  'glint.catch': { prize: GlintPrize; streak: number; dust: number; packs: QueuedPack[] };
  'frenzy.start': { durationS: number; mult: number };
  'frenzy.end': Record<string, never>;
  /** Emitted by the opening UI when the seal cracks (it owns reveal timing). */
  'seal.crack': { seal: SealId; tier: string };
  'choice.offered': { index: number; offer: ChoiceOffer };
  'choice.picked': { gemId: GemId; shards: number };
  /** Boosters (schema 9): fragments earned (sets are counted when the pack completes them). */
  'booster.fragment': { amount: number; source: BoosterFragmentSource };
  /** A booster formed: its rarity and the effects dealt face up. */
  'booster.offered': { offer: BoosterOffer };
  /** The player kept one effect of the offer. */
  'booster.formed': { booster: OwnedBooster };
  'trophy.unlocked': { id: AchievementId };
  'trophy.claimed': { id: AchievementId; reward: { currency: Currency; amount: number } | null };
  'milestone.claimed': { step: number };
  'commission.done': { slot: number; id: string };
  /** All three Commissions of the day are claimed; the crate can be opened. */
  'crate.ready': Record<string, never>;
  'gem.crafted': { gemId: GemId };
  'gem.radiant': { gemId: GemId };
  // Phase 2 ---------------------------------------------------------------
  /** A hardpoint opened this run (the run reached its depth). */
  'hardpoint.open': { slot: number };
  /** Hardpoint redesign (schema 7): a slot's ult finished charging. */
  'ult.ready': { slot: number; type: EmplacementTypeId };
  /**
   * The player fired a slot's ult. durationS > 0 for timed ults (Bullet Storm,
   * Gold Rush, Storm Cage); lodes = lodes it broke (Piercer, Starfall); bossWon
   * = it ended a boss fight; colossus = Colossus damage dealt.
   */
  'ult.fire': {
    slot: number;
    type: EmplacementTypeId;
    durationS: number;
    lodes: number;
    bossWon: boolean;
    colossus: number;
  };
  /** A timed ult ran out. */
  'ult.end': { type: EmplacementTypeId };
  /** A type was placed in (or cleared from, type null) a slot. */
  'emplacement.placed': { slot: number; type: EmplacementTypeId | null };
  'emplacement.unlocked': { id: EmplacementTypeId };
  /**
   * Emitted by the bulk grid as a fusion slams together (it owns the timing,
   * like seal.crack). Pitch climbs a semitone per chain link.
   */
  'fusion.slam': { from: Rarity; chain: number };
  /** Foreman bought turrets this step. */
  'auto.turret': { count: number };
  /** Quartermaster bought packs this step. */
  'auto.pack': { tier: PackTier; count: number };
  'colossus.arrive': { family: Family; maxHp: number; number: number };
  /** Every 10% of HP lost: stage 1..9. */
  'colossus.crack': { stage: number };
  'colossus.defeat': { family: Family; number: number; packs: QueuedPack[] };
  // Turret expansion ------------------------------------------------------
  /** A Gem Socket opened (depth record or Refine count met). */
  'socket.open': { slot: number };
  /** A socket's gem changed (null = emptied). `reward` = first-socket pack of that family. */
  'socket.set': {
    slot: number;
    gemId: GemId | null;
    family: Family | null;
    reward: QueuedPack[];
  };
  /** An Armory Mark was bought. `reward` = Mark III pack / Mark V Key. */
  'mark.bought': {
    type: EmplacementTypeId;
    mark: number;
    reward: { packs: QueuedPack[]; keys: number };
  };
  /** A Volley charge filled (charges = banked after it, in manual mode). */
  'volley.ready': { charges: number };
  /** A Volley started firing. */
  'volley.fire': { auto: boolean; durationS: number; mult: number };
  /** The Volley burst ended. */
  'volley.end': Record<string, never>;
  /** A turret purchase struck a Seam: the battery's plating rank is now `rank`. */
  'seam.struck': { rank: number; turrets: number };
  // Elemental Realms ------------------------------------------------------
  /** Attune confirmed; the run is about to reset. The Attune sequence starts on this. */
  'attune.start': { realm: RealmId; from: RealmId | null };
  /** Attune applied: the new realm is current. */
  'attune.done': AttuneResult;
  /** A realm family's Complete set was made: its Sigil. */
  'sigil.earned': { realm: RealmId; essence: number };
  /** A broken lode dropped a Seed (Growth). */
  'seed.planted': { seeds: number };
  /** Seeds were collected: their packs went to the queue. */
  'seed.ripe': { packs: QueuedPack[] };
  /** An Essence perk was bought. */
  'essence.perk': { id: string };
}

export type GameEventName = keyof GameEvents;

export const EVENT_NAMES = [
  'pack.hover',
  'pack.tell.rare',
  'pack.tell.epic',
  'pack.tear',
  'card.flip',
  'card.reveal.common',
  'card.reveal.uncommon',
  'card.reveal.rare',
  'card.reveal.epic',
  'card.reveal.legendary',
  'card.reveal.mythic',
  'card.new',
  'card.shatter',
  'hud.dust.tick',
  'hud.shards.count',
  'upgrade.buy',
  'set.complete',
  'refine.start',
  'refine.done',
  'pack.opened',
  'pack.bought',
  'tier.unlocked',
  'key.dropped',
  'achievement.unlocked',
  'lode.crack',
  'lode.break',
  'boss.start',
  'boss.win',
  'boss.fail',
  'pack.granted',
  'glint.spawn',
  'glint.catch',
  'frenzy.start',
  'frenzy.end',
  'seal.crack',
  'choice.offered',
  'choice.picked',
  'booster.fragment',
  'booster.offered',
  'booster.formed',
  'trophy.unlocked',
  'trophy.claimed',
  'milestone.claimed',
  'commission.done',
  'crate.ready',
  'gem.crafted',
  'gem.radiant',
  'hardpoint.open',
  'ult.ready',
  'ult.fire',
  'ult.end',
  'emplacement.placed',
  'emplacement.unlocked',
  'fusion.slam',
  'auto.turret',
  'auto.pack',
  'colossus.arrive',
  'colossus.crack',
  'colossus.defeat',
  'socket.open',
  'socket.set',
  'mark.bought',
  'volley.ready',
  'volley.fire',
  'volley.end',
  'seam.struck',
  'attune.start',
  'attune.done',
  'sigil.earned',
  'seed.planted',
  'seed.ripe',
  'essence.perk',
] as const satisfies readonly GameEventName[];

export const revealEventFor = (rarity: Rarity): GameEventName => `card.reveal.${rarity}`;

export type Listener<E extends GameEventName> = (payload: GameEvents[E]) => void;

export interface EventEmitter {
  on<E extends GameEventName>(event: E, listener: Listener<E>): () => void;
  off<E extends GameEventName>(event: E, listener: Listener<E>): void;
  emit<E extends GameEventName>(event: E, payload: GameEvents[E]): void;
}

/** Minimal synchronous emitter. Pure; safe in the engine and in tests. */
export function createEmitter(): EventEmitter {
  const listeners = new Map<GameEventName, Set<(p: unknown) => void>>();
  return {
    on(event, listener) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener as (p: unknown) => void);
      return () => this.off(event, listener);
    },
    off(event, listener) {
      listeners.get(event)?.delete(listener as (p: unknown) => void);
    },
    emit(event, payload) {
      listeners.get(event)?.forEach((l) => l(payload));
    },
  };
}
