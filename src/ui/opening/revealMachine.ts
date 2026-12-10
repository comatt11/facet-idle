/**
 * The 7-step reveal state machine: idle → (seal) → tell → tear → fan → reveal (per card:
 * pre → flip → land) → summary. Bulk opens go idle → bulk → summary. A sealed pack
 * cracks its seal first (SEAL_MS beat, emits seal.crack). From the summary a card can
 * be rerolled: it flips face down and re-runs pre → flip → land, then back to summary.
 *
 * Pure: no DOM, no timers. `step(state, event)` returns the next state plus a
 * list of effects (wait, emit, particles, shake...) that the component
 * interprets. Haptics and audio both hang off the emitted events (useHaptics). That keeps the sequence unit-testable and lets Quick Tear,
 * reduced motion and skip all fall out of the same table.
 */
import type { GemDef, Rarity } from '@facet/content';
import type { GameEventName, GameEvents, OpenResult, RevealedCard } from '@facet/engine';
import type { Tell } from './rarity';
import {
  FAN_MS,
  FAN_STAGGER_MS,
  HOLD_TELL_MS,
  TEAR_MS,
  TELL_MS_BY_BEST,
  TREATMENT,
  bestRarity,
  rarityIndex,
  tellFor,
} from './rarity';

export type Stage = 'pre' | 'flip' | 'land';

export type Phase =
  | { kind: 'idle' }
  | { kind: 'seal'; hold: boolean }
  | { kind: 'tell'; tell: Tell; hold: boolean }
  | { kind: 'tear' }
  | { kind: 'fan' }
  | { kind: 'reveal'; index: number; stage: Stage }
  | { kind: 'summary' }
  | { kind: 'bulk' };

export interface CardView {
  card: RevealedCard;
  gem: GemDef;
  /** Position in the fan (0 = first revealed). Mythic always last. */
  order: number;
  revealed: boolean;
}

export interface RevealState {
  phase: Phase;
  result: OpenResult | null;
  cards: CardView[];
  /** Card indices in reveal order. */
  order: number[];
  /** Bulk results, sorted highest rarity first, when phase is bulk/summary-after-bulk. */
  bulk: OpenResult[] | null;
  bulkCards: CardView[];
  /** Card index being re-revealed after a reroll; the reveal returns to the summary. */
  rerolling: number | null;
}

export type RevealEvent =
  | { type: 'open'; result: OpenResult; mode: 'tap' | 'hold' }
  | { type: 'openMany'; results: OpenResult[] }
  /** A card of the single open on the summary was rerolled: `result` is the updated open. */
  | { type: 'reroll'; index: number; result: OpenResult }
  | { type: 'timer' }
  | { type: 'tap' }
  | { type: 'skip' }
  | { type: 'reset' };

export type Effect =
  | { type: 'wait'; ms: number }
  | { type: 'emit'; event: GameEventName; payload: GameEvents[GameEventName] }
  | { type: 'particles'; preset: 'tear' | Rarity; cardIndex: number | null; count: number }
  | { type: 'shake'; px: number; ms: number }
  /** Tear burst tinted by a Family seal (family id) instead of the tier colour. */
  | { type: 'tint'; family: string }
  | { type: 'flash'; rarity: Rarity }
  | { type: 'blackout'; ms: number }
  /** Anticipation: glow and particles gather on the pack for `ms` (skipped under reduced motion). */
  | { type: 'charge'; best: Rarity; ms: number }
  /** A card finished flipping: rings, shatter, NEW celebration, collect flights. */
  | { type: 'land'; cardIndex: number }
  /** Cards leave the pack one by one, `staggerMs` apart (a tick and a tap each). */
  | { type: 'deal'; count: number; staggerMs: number }
  /** The pause before an Epic+ flip: riser and quickening taps for `ms`. */
  | { type: 'anticipate'; cardIndex: number; rarity: Rarity; ms: number };

export interface MachineOptions {
  resolveGem: (id: string) => GemDef;
  /** Reveal speed multiplier (Quick Tear). 1 = design timings; 2 = twice as fast. */
  speed: number;
  /** No shake, slow-mo, particles or blackout. Glow stays. */
  reducedMotion: boolean;
}

export const initialState = (): RevealState => ({
  phase: { kind: 'idle' },
  result: null,
  cards: [],
  order: [],
  bulk: null,
  bulkCards: [],
  rerolling: null,
});

/** The seal-crack beat before the tell (design: 300 ms, its own sound). */
export const SEAL_MS = 300;
/** Heavy seal: the pack lands with a thud when it tears. */
export const HEAVY_THUD = { px: 4, ms: 180 } as const;

const toViews = (result: OpenResult, resolveGem: MachineOptions['resolveGem']): CardView[] =>
  result.cards.map((card) => ({ card, gem: resolveGem(card.gemId), order: 0, revealed: false }));

/** Reveal order: slot order, except Mythics move to the end. */
export const revealOrder = (cards: readonly CardView[]): number[] => {
  const idx = cards.map((_, i) => i);
  const mythic = idx.filter((i) => cards[i]!.gem.rarity === 'mythic');
  const rest = idx.filter((i) => cards[i]!.gem.rarity !== 'mythic');
  return [...rest, ...mythic];
};

const scale = (ms: number, o: MachineOptions) => Math.max(0, Math.round(ms / o.speed));

const revealEvents = (card: RevealedCard, rarity: Rarity): Effect[] => {
  const fx: Effect[] = [{ type: 'emit', event: `card.reveal.${rarity}`, payload: { card } }];
  if (card.isNew) fx.push({ type: 'emit', event: 'card.new', payload: { card } });
  if (card.shards > 0) fx.push({ type: 'emit', event: 'card.shatter', payload: { card } });
  return fx;
};

/** Effects for entering a stage of the reveal of card `i`. */
function enterStage(
  state: RevealState,
  i: number,
  stage: Stage,
  o: MachineOptions,
): { state: RevealState; effects: Effect[] } {
  const view = state.cards[i]!;
  const t = TREATMENT[view.gem.rarity];
  const effects: Effect[] = [];
  if (stage === 'pre') {
    const pre = o.reducedMotion ? 0 : t.preMs;
    if (pre === 0) return enterStage(state, i, 'flip', o);
    if (t.blackout) effects.push({ type: 'blackout', ms: scale(300, o) });
    effects.push({ type: 'anticipate', cardIndex: i, rarity: view.gem.rarity, ms: scale(pre, o) });
    effects.push({ type: 'wait', ms: scale(pre, o) });
    return { state: { ...state, phase: { kind: 'reveal', index: i, stage } }, effects };
  }
  if (stage === 'flip') {
    effects.push({ type: 'emit', event: 'card.flip', payload: { card: view.card } });
    effects.push({ type: 'wait', ms: scale(o.reducedMotion ? 250 : t.flipMs, o) });
    return { state: { ...state, phase: { kind: 'reveal', index: i, stage } }, effects };
  }
  // land
  const cards = state.cards.map((c, j) => (j === i ? { ...c, revealed: true } : c));
  effects.push(...revealEvents(view.card, view.gem.rarity));
  if (!o.reducedMotion) {
    if (t.particles > 0)
      effects.push({
        type: 'particles',
        preset: view.gem.rarity,
        cardIndex: i,
        count: t.particles,
      });
    if (t.shakePx > 0) effects.push({ type: 'shake', px: t.shakePx, ms: t.shakeMs });
    if (t.flash) effects.push({ type: 'flash', rarity: view.gem.rarity });
  }
  effects.push({ type: 'land', cardIndex: i });
  effects.push({ type: 'wait', ms: scale(t.landMs, o) });
  return { state: { ...state, cards, phase: { kind: 'reveal', index: i, stage } }, effects };
}

const nextIndex = (state: RevealState, i: number): number | null => {
  const pos = state.order.indexOf(i);
  return pos >= 0 && pos + 1 < state.order.length ? state.order[pos + 1]! : null;
};

const toSummary = (state: RevealState): { state: RevealState; effects: Effect[] } => ({
  state: {
    ...state,
    cards: state.cards.map((c) => ({ ...c, revealed: true })),
    phase: { kind: 'summary' },
    rerolling: null,
  },
  effects: [],
});

/** Timer or tap during a card reveal: next stage, next card, or the summary. */
function advanceReveal(state: RevealState, i: number, stage: Stage, o: MachineOptions) {
  if (stage === 'pre') return enterStage(state, i, 'flip', o);
  if (stage === 'flip') return enterStage(state, i, 'land', o);
  if (state.rerolling !== null) return toSummary(state);
  const next = nextIndex(state, i);
  return next === null ? toSummary(state) : enterStage(state, next, 'pre', o);
}

/** The tell: anticipation shake and charge sized by the best rarity inside. */
function enterTell(state: RevealState, hold: boolean, o: MachineOptions) {
  const best = bestRarity(state.cards.map((c) => c.gem.rarity));
  const tell = tellFor(best);
  const effects: Effect[] = [];
  if (tell !== 'none')
    effects.push({
      type: 'emit',
      event: `pack.tell.${tell}`,
      payload: { tier: state.result!.tier },
    });
  const ms = o.reducedMotion ? 0 : hold ? HOLD_TELL_MS : TELL_MS_BY_BEST[best];
  if (!o.reducedMotion) effects.push({ type: 'charge', best, ms: scale(ms, o) });
  effects.push({ type: 'wait', ms: scale(ms, o) });
  return { state: { ...state, phase: { kind: 'tell', tell, hold } } as RevealState, effects };
}

const startReveal = (state: RevealState, o: MachineOptions) => {
  const first = state.order[0];
  if (first === undefined) return toSummary(state);
  return enterStage(state, first, 'pre', o);
};

export function step(
  state: RevealState,
  event: RevealEvent,
  o: MachineOptions,
): { state: RevealState; effects: Effect[] } {
  const p = state.phase;
  switch (event.type) {
    case 'reset':
      return { state: initialState(), effects: [] };

    case 'open': {
      const views = toViews(event.result, o.resolveGem);
      const order = revealOrder(views);
      const cards = views.map((v, i) => ({ ...v, order: order.indexOf(i) }));
      const hold = event.mode === 'hold';
      const base: RevealState = { ...initialState(), result: event.result, cards, order };
      const seal = event.result.seal;
      if (seal) {
        return {
          state: { ...base, phase: { kind: 'seal', hold } },
          effects: [
            {
              type: 'emit',
              event: 'seal.crack',
              payload: { seal, tier: event.result.tier },
            },
            { type: 'wait', ms: scale(o.reducedMotion ? 120 : SEAL_MS, o) },
          ],
        };
      }
      return enterTell(base, hold, o);
    }

    case 'reroll': {
      if (p.kind !== 'summary' || state.bulk || !state.result) return { state, effects: [] };
      const fresh = event.result.cards[event.index];
      if (!fresh) return { state, effects: [] };
      const cards = state.cards.map((c, j) =>
        j === event.index
          ? { ...c, card: fresh, gem: o.resolveGem(fresh.gemId), revealed: false }
          : c,
      );
      const next: RevealState = { ...state, result: event.result, cards, rerolling: event.index };
      return enterStage(next, event.index, 'pre', o);
    }

    case 'openMany': {
      const bulk = [...event.results].sort(
        (a, b) =>
          rarityIndex(bestRarity(b.cards.map((c) => o.resolveGem(c.gemId).rarity))) -
          rarityIndex(bestRarity(a.cards.map((c) => o.resolveGem(c.gemId).rarity))),
      );
      const bulkCards = bulk
        .flatMap((r) => toViews(r, o.resolveGem))
        .sort((a, b) => rarityIndex(b.gem.rarity) - rarityIndex(a.gem.rarity))
        .map((v, i) => ({ ...v, order: i, revealed: true }));
      const effects: Effect[] = [
        { type: 'emit', event: 'pack.tear', payload: { tier: bulk[0]?.tier ?? 'rough' } },
      ];
      // Bulk: no shake, no slow-mo; Legendary and Mythic still get their sound and haptic.
      for (const v of bulkCards) {
        if (v.gem.rarity === 'legendary' || v.gem.rarity === 'mythic') {
          effects.push(...revealEvents(v.card, v.gem.rarity));
        }
      }
      effects.push({
        type: 'wait',
        ms: scale(FAN_MS + FAN_STAGGER_MS * Math.min(bulkCards.length, 12), o),
      });
      return {
        state: { ...initialState(), bulk, bulkCards, phase: { kind: 'bulk' } },
        effects,
      };
    }

    case 'skip':
      if (p.kind === 'idle') return { state, effects: [] };
      if (p.kind === 'bulk')
        return { state: { ...state, phase: { kind: 'summary' } }, effects: [] };
      return toSummary(state);

    case 'timer':
      switch (p.kind) {
        case 'seal':
          return enterTell(state, p.hold, o);
        case 'tell': {
          const r = state.result!;
          const fx: Effect[] = [{ type: 'emit', event: 'pack.tear', payload: { tier: r.tier } }];
          if (!o.reducedMotion) {
            if (r.seal === 'family') {
              const fam = state.cards.find((c) => c.gem.family !== null)?.gem.family;
              if (fam) fx.push({ type: 'tint', family: fam });
            }
            fx.push({ type: 'particles', preset: 'tear', cardIndex: null, count: 32 });
            if (r.seal === 'heavy') fx.push({ type: 'shake', ...HEAVY_THUD });
          }
          fx.push({ type: 'wait', ms: scale(o.reducedMotion ? 120 : TEAR_MS, o) });
          return { state: { ...state, phase: { kind: 'tear' } }, effects: fx };
        }
        case 'tear': {
          const fx: Effect[] = [];
          if (!o.reducedMotion)
            fx.push({
              type: 'deal',
              count: state.cards.length,
              staggerMs: scale(FAN_STAGGER_MS, o),
            });
          fx.push({
            type: 'wait',
            ms: scale(
              o.reducedMotion ? 120 : FAN_MS + FAN_STAGGER_MS * (state.cards.length - 1),
              o,
            ),
          });
          return { state: { ...state, phase: { kind: 'fan' } }, effects: fx };
        }
        case 'fan':
          return startReveal(state, o);
        case 'reveal':
          return advanceReveal(state, p.index, p.stage, o);
        case 'bulk':
          return { state: { ...state, phase: { kind: 'summary' } }, effects: [] };
        default:
          return { state, effects: [] };
      }

    case 'tap':
      switch (p.kind) {
        case 'seal':
        case 'tell':
        case 'tear':
        case 'fan':
          // Tap during the intro: jump straight to the first flip.
          return startReveal({ ...state, phase: { kind: 'fan' } }, o);
        case 'reveal':
          return advanceReveal(state, p.index, p.stage, o);
        case 'bulk':
          return { state: { ...state, phase: { kind: 'summary' } }, effects: [] };
        default:
          return { state, effects: [] };
      }
  }
}

/** Totals for the summary bar. Works for singles and bulk. */
export function summarize(state: RevealState): {
  newGems: number;
  stars: number;
  shards: number;
  keys: number;
  packs: number;
} {
  const results = state.bulk ?? (state.result ? [state.result] : []);
  return {
    newGems: results.reduce((s, r) => s + r.newGems, 0),
    stars: results.reduce((s, r) => s + r.starsGained, 0),
    shards: results.reduce((s, r) => s + r.shards, 0),
    keys: results.reduce((s, r) => s + r.keysDropped, 0),
    packs: results.length,
  };
}

/** Rarity of the card currently being revealed, for root-level treatments. */
export const activeRarity = (state: RevealState): Rarity | null =>
  state.phase.kind === 'reveal' ? (state.cards[state.phase.index]?.gem.rarity ?? null) : null;
