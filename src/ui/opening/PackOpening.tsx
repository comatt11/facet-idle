/**
 * Pack opening screen body. Owns the reveal machine, timers, particle canvas,
 * gestures and root-level treatments (shake, flash, blackout, Mythic dim).
 *
 * Props take the open functions so WP5 wires the real store actions and the
 * debug panel wires mocks. Engine events (pack.tear, card.flip, card.reveal.*,
 * card.new, card.shatter) are emitted from here because the reveal timing lives
 * in the UI; WP2 should emit pack.opened / pack.bought only.
 */
import type { Family, PackTier, Rarity, SealId } from '@facet/content';
import type { GemPayoff, OpenResult } from '@facet/engine';
import { gemPayoff } from '@facet/engine';
import { useAudio } from '../audio/audio-context';
import {
  centerOf,
  collectTo,
  cssVar,
  fx as fxLayer,
  pendingBatch,
  setFxReducedMotion,
  shake,
  type PendingBatch,
} from '../fx';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AttunePackBanner } from '../attune/AttunePackBanner';
import { setBannerHold } from '../components/Banners';
import { familyColor } from '../packs/seals';
import { haptic } from '../platform/haptics';
import { useStore } from '../store-context';
import { BulkGrid } from './BulkGrid';
import { Card } from './Card';
import { Pack, TEAR_LINE } from './Pack';
import { SummaryBar } from './SummaryBar';
import { attachGestures } from './gestures';
import { makeGemResolver } from './mock';
import { speedForLevel, useReducedMotion } from './motion';
import { bestRarity, rarityIndex } from './rarity';
import {
  activeRarity,
  initialState,
  step,
  type Effect,
  type RevealEvent,
  type RevealState,
} from './revealMachine';

export interface PackOpeningProps {
  tier: PackTier;
  /** Opens one pack. Return null when none is queued. */
  openOne: () => OpenResult | null;
  /** Opens up to 10. Return [] when none is queued. */
  openMany: (count: number) => OpenResult[];
  queued: number;
  onCollection?: () => void;
  /** Quick Tear level, 0 = design timings. */
  quickTearLevel?: number;
  /** Test hook: observe state changes. */
  onState?: (s: RevealState) => void;
  /** Seal (and Family-seal family) of the pack shown, i.e. the one the next open takes. */
  seal?: SealId | null;
  family?: Family | null;
  /**
   * Reroll card `index` of the last single open (1 Key). Return the updated open,
   * or null when it failed. Omit to hide rerolls.
   */
  onReroll?: (index: number) => OpenResult | null;
  /** Keys on hand, for the reroll button state. */
  keys?: number;
}

/** Taps on the summary cards open the next pack, but not this soon after it shows. */
const SUMMARY_TAP_GUARD_MS = 400;

/** Taps while a Legendary or Mythic charges: fraction of the pause, strength. */
const ANTICIPATE_TAPS = [
  [0, 'light'],
  [0.38, 'light'],
  [0.62, 'light'],
  [0.8, 'medium'],
  [0.92, 'medium'],
] as const;

export function PackOpening({
  tier,
  openOne,
  openMany,
  queued,
  onCollection,
  quickTearLevel = 0,
  onState,
  seal = null,
  family = null,
  onReroll,
  keys = 0,
}: PackOpeningProps) {
  const store = useStore();
  const audio = useAudio();
  const settings = store.state.value.settings;
  const reducedMotion = useReducedMotion(settings.reducedMotion);
  const speed = speedForLevel(quickTearLevel);
  const resolveGem = useMemo(() => makeGemResolver(store.content), [store.content]);
  const opts = useMemo(
    () => ({ resolveGem, speed, reducedMotion }),
    [resolveGem, speed, reducedMotion],
  );

  const [state, setState] = useState<RevealState>(initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const rootRef = useRef<HTMLDivElement>(null);
  const packRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const blackoutRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Side timers (shatter, collect flights); cleared on unmount only. */
  const later = useRef(new Set<ReturnType<typeof setTimeout>>());
  /** Shards / new gems credited by the engine but not yet flown to their counter. */
  const inFlight = useRef<PendingBatch | null>(null);
  // Counters stay on the root as data attributes so tests can see that a treatment fired.
  const [fx, setFx] = useState<{ shake: number; flash: number; blackout: number }>({
    shake: 0,
    flash: 0,
    blackout: 0,
  });
  const [charge, setCharge] = useState<{ best: Rarity; ms: number } | null>(null);
  /** Card picked on the summary for a reroll. */
  const [rerollPick, setRerollPick] = useState<number | null>(null);
  const rerollPickRef = useRef(rerollPick);
  rerollPickRef.current = rerollPick;
  /** When the summary appeared (performance.now()). */
  const summaryAt = useRef(0);
  /** Family-seal tint for the next tear burst. */
  const tint = useRef<string | null>(null);
  setFxReducedMotion(reducedMotion);

  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };

  const after = (ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      later.current.delete(id);
      fn();
    }, ms);
    later.current.add(id);
  };

  const colorsFor = (preset: string): string[] => {
    if (preset === 'tear') {
      const t0 = tint.current;
      return t0 ? [t0, '#ffffff', t0] : [cssVar(`--tier-${tier}`), '#ffffff', '#d9c7ff'];
    }
    const c = cssVar(`--rarity-${preset}`);
    return preset === 'mythic'
      ? ['#ff5ab3', '#ffc145', '#5ad37a', '#4aa3ff', '#b05cff', '#ffffff']
      : [c, '#ffffff', c];
  };

  const cardEl = (i: number): HTMLElement | null =>
    cardsRef.current?.querySelectorAll<HTMLElement>('.card')[i] ?? null;

  /** Viewport point for a card's gem (or the pack when cardIndex is null). */
  const pointFor = (cardIndex: number | null) => {
    const el =
      cardIndex === null
        ? packRef.current
        : (cardEl(cardIndex)?.querySelector('.gem-spin') ?? cardEl(cardIndex));
    if (el) return centerOf(el);
    const rb = rootRef.current?.getBoundingClientRect();
    return {
      x: (rb?.left ?? 0) + (rb?.width ?? 0) / 2,
      y: (rb?.top ?? 0) + (rb?.height ?? 0) * 0.4,
    };
  };

  /** Viewport point of the middle of the pack's tear line (where the cards come out). */
  const tearPoint = () => {
    const b = packRef.current?.getBoundingClientRect();
    return b ? { x: b.left + b.width / 2, y: b.top + b.height * TEAR_LINE } : pointFor(null);
  };

  const hapticsOn = () => store.state.peek().settings.haptics;

  const burstAt = (preset: string, cardIndex: number | null, count: number) => {
    const ps = fxLayer();
    if (!ps) return;
    const big = preset === 'legendary' || preset === 'mythic';
    const colors = colorsFor(preset);
    if (preset === 'tear') {
      // The strip rips left to right, then the opening erupts: a fountain of foil
      // dust and sparks straight up, scraps of the strip off to the side.
      const { x, y } = tearPoint();
      const ringColor = tint.current ?? cssVar(`--tier-${tier}`);
      tint.current = null;
      const up = -Math.PI / 2;
      after(Math.round(150 / speed), () => {
        ps.ring({ x, y, radius: 130, color: ringColor, lifeMs: 420, width: 6 });
        ps.burst({
          x,
          y,
          count,
          colors,
          speed: 520,
          gravity: 760,
          lifeMs: 1000,
          size: 2.8,
          shape: 'dust',
          angle: up,
          spread: 0.6,
        });
        ps.burst({
          x,
          y,
          count: 14,
          colors: ['#ffffff', colors[0]!],
          speed: 640,
          gravity: 300,
          lifeMs: 420,
          size: 2.2,
          shape: 'spark',
          angle: up,
          spread: 0.45,
        });
        ps.burst({
          x,
          y: y - 20,
          count: 6,
          colors: ['#ffffff', ringColor],
          speed: 120,
          gravity: -30,
          lifeMs: 900,
          size: 4,
          shape: 'star',
        });
      });
      ps.burst({
        x: x + 40,
        y,
        count: 8,
        colors: [ringColor, '#ffffff'],
        speed: 260,
        gravity: 700,
        lifeMs: 800,
        size: 4,
        shape: 'shard',
        angle: -Math.PI / 4,
        spread: 0.5,
      });
      return;
    }
    const { x, y } = pointFor(cardIndex);
    ps.burst({
      x,
      y,
      count,
      colors,
      speed: big ? 360 : 200,
      gravity: big ? 120 : 260,
      lifeMs: big ? 1500 : 900,
      size: big ? 3.5 : 2.5,
      shape: 'spark',
    });
    const r = rarityIndex(preset as Rarity);
    if (r >= 2) {
      // Rare and up: twinkles hang in the air and a shockwave ring.
      ps.burst({
        x,
        y,
        count: 4 + r * 4,
        colors: ['#ffffff', colors[0]!],
        speed: 140,
        gravity: -20,
        lifeMs: 1100,
        size: 4 + r,
        shape: 'star',
      });
      ps.ring({ x, y, radius: 50 + r * 40, color: colors[0]!, lifeMs: 380 + r * 90, width: 2 + r });
    }
    if (preset === 'mythic') {
      ps.ring({ x, y, radius: 420, color: '#ffffff', lifeMs: 1100, width: 10 });
    }
  };

  /** Rarity flash on the overlay layer. Opacity scales with rarity. */
  const flashFor = (rarity: Rarity) => {
    const el = flashRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const peak = rarity === 'mythic' ? 1 : rarity === 'legendary' ? 0.9 : 0.45;
    el.style.setProperty(
      '--flash-color',
      rarity === 'mythic' ? '#ffffff' : cssVar(`--rarity-${rarity}`),
    );
    el.animate([{ opacity: 0 }, { opacity: peak, offset: 0.12 }, { opacity: 0 }], {
      duration: Math.round((rarity === 'epic' ? 380 : 700) / speed),
      easing: 'ease-out',
    });
  };

  const blackoutFor = () => {
    const el = blackoutRef.current;
    if (!el || typeof el.animate !== 'function') return;
    el.animate(
      [
        { opacity: 0 },
        { opacity: 0.96, offset: 0.14 },
        { opacity: 0.85, offset: 0.7 },
        { opacity: 0 },
      ],
      { duration: Math.round(2200 / speed), easing: 'ease-in-out' },
    );
  };

  /**
   * After a card lands: NEW celebration (gem flies to the collection counter),
   * duplicate shatter (glass shards burst, Shards fly to the Shards counter).
   * Amounts are held back on the counters until the particles arrive.
   */
  const onLand = (i: number) => {
    const view = stateRef.current.cards[i];
    if (!view) return;
    const { card, gem } = view;
    const r = rarityIndex(gem.rarity);
    const batch = inFlight.current;
    const at = pointFor(i);
    const tick = (k: number) =>
      audio?.playClip('collect', { rate: 1 + Math.min(k, 8) * 0.06, gain: 0.6 });
    if (card.isNew) {
      after(Math.round(380 / speed), () => {
        fxLayer()?.ring({
          x: at.x,
          y: at.y,
          radius: 70,
          color: cssVar('--accent', '#b388ff'),
          lifeMs: 420,
          width: 3,
        });
        fxLayer()?.burst({
          x: at.x,
          y: at.y,
          count: 8,
          colors: ['#ffffff', gem.colors[1]],
          speed: 160,
          gravity: -30,
          lifeMs: 800,
          size: 5,
          shape: 'star',
        });
        if (!reducedMotion) audio?.playClip('whoosh', { gain: 0.5 });
        collectTo('collection', at, {
          count: 3 + r,
          colors: [gem.colors[0], gem.colors[1], '#ffffff'],
          size: 3.5,
          durationMs: 700,
          onArrive: () => {
            batch?.release('collection', 1);
            tick(4);
          },
        });
      });
    }
    if (card.shards > 0) {
      after(Math.round(380 / speed), () => {
        const ps = fxLayer();
        ps?.burst({
          x: at.x,
          y: at.y,
          count: 14 + r * 4,
          colors: [gem.colors[0], gem.colors[1], '#ffffff'],
          speed: 260,
          gravity: 700,
          lifeMs: 900,
          size: 5,
          shape: 'shard',
        });
        let k = 0;
        collectTo('shards', at, {
          count: Math.min(10, 3 + Math.round(Math.log2(1 + card.shards))),
          colors: [cssVar('--accent', '#b388ff'), '#ffffff', gem.colors[1]],
          durationMs: 650,
          onArrive: () => batch?.release('shards', card.shards),
          onEach: () => tick(k++),
        });
      });
    }
  };

  const run = useCallback(
    (effects: Effect[]) => {
      for (const e of effects) {
        switch (e.type) {
          case 'wait':
            clearTimer();
            timer.current = setTimeout(() => {
              timer.current = null;
              dispatch({ type: 'timer' });
            }, e.ms);
            break;
          case 'emit':
            store.events.emit(e.event, e.payload);
            break;
          case 'particles':
            burstAt(e.preset, e.cardIndex, e.count);
            break;
          case 'shake':
            shake(shakeRef.current, e.px, Math.round(e.ms / Math.sqrt(speed)));
            setFx((f) => ({ ...f, shake: f.shake + 1 }));
            break;
          case 'flash':
            flashFor(e.rarity);
            setFx((f) => ({ ...f, flash: f.flash + 1 }));
            break;
          case 'blackout':
            blackoutFor();
            setFx((f) => ({ ...f, blackout: f.blackout + 1 }));
            break;
          case 'charge': {
            setCharge({ best: e.best, ms: e.ms });
            const ps = fxLayer();
            const r = rarityIndex(e.best);
            const p = pointFor(null);
            ps?.gather({
              x: p.x,
              y: p.y,
              radius: 90 + r * 12,
              count: [6, 8, 16, 30, 48, 72][r] ?? 8,
              colors: colorsFor(r >= 2 ? e.best : 'tear'),
              lifeMs: e.ms,
              size: 2 + r * 0.4,
            });
            if (r >= 4) audio?.playClip('charge', { rate: 1.1 - (e.ms / 1000) * 0.2 });
            break;
          }
          case 'land':
            onLand(e.cardIndex);
            break;
          case 'deal':
            // One flick per card as it leaves the pack, pitch stepping up.
            for (let k = 0; k < e.count; k++)
              after(k * e.staggerMs, () => {
                audio?.playClip('deal', { rate: 1 + k * 0.06, gain: 0.8 });
                if (hapticsOn()) void haptic('light');
              });
            break;
          case 'anticipate': {
            // Legendary / Mythic: a riser that peaks on the flip and taps that quicken.
            if (rarityIndex(e.rarity) >= 4 && e.ms > 0) {
              audio?.playClip('charge', { rate: Math.min(2, 750 / e.ms), gain: 0.8 });
              if (hapticsOn())
                for (const [at, kind] of ANTICIPATE_TAPS)
                  after(Math.round(e.ms * at), () => void haptic(kind));
            } else if (hapticsOn()) void haptic('light');
            break;
          }
          case 'tint':
            tint.current = familyColor(store.content, e.family as Family);
            break;
        }
      }
    },
    [store, tier, speed, reducedMotion, audio],
  );

  const dispatch = useCallback(
    (ev: RevealEvent) => {
      const { state: next, effects } = step(stateRef.current, ev, opts);
      // Any transition cancels the pending timer; a new 'wait' effect re-arms it.
      if (ev.type !== 'timer') clearTimer();
      stateRef.current = next;
      setState(next);
      onState?.(next);
      run(effects);
    },
    [opts, run, onState],
  );

  /** Hold back this open's Shards and new gems until their flights land. */
  const holdBack = (rs: readonly OpenResult[]) => {
    inFlight.current?.releaseAll();
    inFlight.current = pendingBatch({
      shards: rs.reduce((t, r) => t + r.shards, 0),
      collection: rs.reduce((t, r) => t + r.newGems, 0),
    });
  };

  const openNext = useCallback(
    (mode: 'tap' | 'hold') => {
      const r = openOne();
      if (!r) return;
      holdBack([r]);
      dispatch({ type: 'open', result: r, mode });
    },
    [openOne, dispatch],
  );
  const openTen = useCallback(() => {
    const rs = openMany(10);
    if (rs.length === 1) {
      holdBack(rs);
      dispatch({ type: 'open', result: rs[0]!, mode: 'tap' });
    } else if (rs.length > 1) {
      holdBack(rs);
      dispatch({ type: 'openMany', results: rs });
      // The pack erupts as it is flung away.
      if (!reducedMotion) burstAt('tear', null, 40);
      // Bulk: one flight per counter from the grid once it has slid in.
      const batch = inFlight.current;
      const shards = rs.reduce((t, r) => t + r.shards, 0);
      const fresh = rs.reduce((t, r) => t + r.newGems, 0);
      after(Math.round(500 / speed), () => {
        const grid = cardsRef.current;
        const from = grid ? centerOf(grid) : pointFor(null);
        if (fresh > 0)
          collectTo('collection', from, {
            count: Math.min(14, 3 + fresh),
            colors: [cssVar('--rarity-rare'), cssVar('--rarity-epic'), '#ffffff'],
            onArrive: () => batch?.release('collection', fresh),
          });
        if (shards > 0)
          collectTo('shards', from, {
            count: Math.min(14, 4 + Math.round(Math.log2(1 + shards))),
            colors: [cssVar('--accent', '#b388ff'), '#ffffff'],
            onArrive: () => batch?.release('shards', shards),
            onEach: () => audio?.playClip('collect', { gain: 0.4, rate: 1 + Math.random() * 0.3 }),
          });
      });
    }
  }, [openMany, dispatch, speed, audio, reducedMotion]);

  const reroll = useCallback(
    (index: number) => {
      if (!onReroll || stateRef.current.phase.kind !== 'summary') return;
      const r = onReroll(index);
      if (!r) return;
      const card = r.cards[index];
      inFlight.current?.releaseAll();
      inFlight.current = pendingBatch({
        shards: card?.shards ?? 0,
        collection: card?.isNew ? 1 : 0,
      });
      setRerollPick(null);
      dispatch({ type: 'reroll', index, result: r });
    },
    [onReroll, dispatch],
  );
  useEffect(() => {
    if (state.phase.kind !== 'summary') setRerollPick(null);
    else summaryAt.current = performance.now();
  }, [state.phase.kind]);

  // Whatever is still held when the summary shows lands shortly after (skips,
  // reduced motion, cards that never got a flight). Leaving the screen releases all.
  useEffect(() => {
    if (state.phase.kind !== 'summary') return;
    const batch = inFlight.current;
    const id = setTimeout(() => batch?.releaseAll(), 900);
    return () => clearTimeout(id);
  }, [state.phase.kind]);
  useEffect(
    () => () => {
      inFlight.current?.releaseAll();
      later.current.forEach(clearTimeout);
      later.current.clear();
    },
    [],
  );

  useEffect(() => () => clearTimer(), []);
  // Reward banners wait for the reveal: the engine credits a pack when it opens, so a
  // "first Epic" banner would otherwise show before the card flips. Idle counts: the open
  // that earns the banner happens on the tap that leaves idle.
  const revealing = !['summary', 'bulk'].includes(state.phase.kind);
  useEffect(() => {
    setBannerHold(revealing);
    return () => setBannerHold(false);
  }, [revealing]);

  // Pack gestures: tap opens, hold opens with the long tell, swipe up opens 10.
  useEffect(() => {
    const el = packRef.current;
    if (!el) return;
    return attachGestures(el, {
      onTap: () => {
        const k = stateRef.current.phase.kind;
        if (k === 'idle' || k === 'summary') openNext('tap');
        else dispatch({ type: 'tap' });
      },
      onHold: () => {
        const k = stateRef.current.phase.kind;
        if (k === 'idle' || k === 'summary') openNext('hold');
      },
      onSwipeUp: () => {
        const k = stateRef.current.phase.kind;
        if (k === 'idle' || k === 'summary') openTen();
      },
    });
  }, [openNext, openTen, dispatch]);

  // Below the pack: tap reveals the next card. On the summary the cards cover the
  // stage (the pack is hidden), so a tap there opens the next pack, unless it picks a
  // card to reroll or cancels a pick. Swipe up on the summary also opens the next pack.
  useEffect(() => {
    const el = cardsRef.current;
    if (!el) return;
    return attachGestures(el, {
      onTap: (e) => {
        const k = stateRef.current.phase.kind;
        if (k === 'summary') {
          // Pointer capture retargets pointerup to this layer: hit-test the tap point.
          const { clientX, clientY } = e as PointerEvent;
          const hit = document.elementFromPoint(clientX, clientY);
          if (hit?.closest('[data-pickable]')) return;
          if (rerollPickRef.current !== null) {
            setRerollPick(null);
            return;
          }
          // A tap that was meant for the last card must not open the next pack.
          if (performance.now() - summaryAt.current < SUMMARY_TAP_GUARD_MS) return;
          openNext('tap');
          return;
        }
        if (k !== 'idle') dispatch({ type: 'tap' });
      },
      onSwipeUp: () => {
        if (stateRef.current.phase.kind === 'summary') openNext('tap');
      },
    });
  }, [openNext, dispatch]);

  // Keyboard: Enter/Space = open next or advance, Escape = skip.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dispatch({ type: 'skip' });
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const k = stateRef.current.phase.kind;
        if (k === 'idle' || k === 'summary') openNext('tap');
        else dispatch({ type: 'tap' });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [dispatch, openNext]);

  useEffect(() => {
    if (state.phase.kind !== 'tell') setCharge(null);
    if (state.phase.kind === 'fan' && !reducedMotion) audio?.playClip('whoosh', { gain: 0.7 });
  }, [state.phase.kind]);

  // Deal geometry, once per open. Each card starts inside the pack (just under the
  // tear line, sized to fit behind the pack's front) and knows the way to centre
  // stage for a showcase flip. Slots come from layout offsets, so the transforms
  // already on the cards do not skew them.
  useLayoutEffect(() => {
    const pack = packRef.current;
    const grid = cardsRef.current;
    if (!pack || !grid || !state.result) return;
    const pb = pack.getBoundingClientRect();
    const gb = grid.getBoundingClientRect();
    const px = pb.left + pb.width / 2 - gb.left;
    const tearY = pb.top + pb.height * TEAR_LINE - gb.top;
    const centreY = pb.top + pb.height / 2 - gb.top;
    grid.querySelectorAll<HTMLElement>('.fan .card').forEach((el) => {
      const w = el.offsetWidth || 1;
      const h = el.offsetHeight;
      const sx = el.offsetLeft + w / 2;
      const sy = el.offsetTop + h / 2;
      const s = Math.min(0.9, (pb.width * 0.6) / w);
      el.style.setProperty('--from-s', s.toFixed(3));
      el.style.setProperty('--from-x', `${(px - sx).toFixed(1)}px`);
      el.style.setProperty('--from-y', `${(tearY + 8 + (h * s) / 2 - sy).toFixed(1)}px`);
      el.style.setProperty('--from-rot', `${((Math.random() * 2 - 1) * 24).toFixed(1)}deg`);
      el.style.setProperty('--cx', `${(px - sx).toFixed(1)}px`);
      el.style.setProperty('--cy', `${(centreY - sy).toFixed(1)}px`);
      el.style.setProperty('--cs', Math.min(1.7, 196 / w).toFixed(3));
    });
  }, [state.result]);

  const phase = state.phase;
  const active = activeRarity(state);
  /** Best rarity inside: colours the charge, the seam and the light that spills out. */
  const best = useMemo(
    () => (state.cards.length ? bestRarity(state.cards.map((c) => c.gem.rarity)) : undefined),
    [state.result],
  );
  /** What each NEW card adds (income, set progress), read once per open. */
  const payoffs = useMemo<(GemPayoff | null)[]>(() => {
    const s = store.state.peek();
    return state.cards.map((v) =>
      v.card.isNew && v.card.gemId in s.collection
        ? gemPayoff(s, store.content, v.card.gemId)
        : null,
    );
  }, [state.result]);
  const lit = phase.kind === 'tell' || phase.kind === 'tear' || phase.kind === 'fan';
  const bulkView = phase.kind === 'bulk' || (phase.kind === 'summary' && !!state.bulk);
  const busy = phase.kind !== 'idle' && phase.kind !== 'summary';
  const fanned = phase.kind === 'fan' || phase.kind === 'reveal' || phase.kind === 'summary';
  const resultTier = state.result?.tier ?? state.bulk?.[0]?.tier ?? tier;
  // While a pack opens, the pack on stage is that pack (the props already point at the next one).
  const opening = busy && phase.kind !== 'bulk' && state.result;
  const packTier = opening ? state.result!.tier : tier;
  const packSeal = opening ? (state.result!.seal ?? null) : seal;
  const packFamily = opening
    ? packSeal === 'family'
      ? (state.cards.find((c) => c.gem.family !== null)?.gem.family ?? null)
      : null
    : family;
  const single = phase.kind === 'summary' && !state.bulk && state.result !== null;
  const canReroll = (i: number) => {
    const v = state.cards[i];
    return !!onReroll && single && !!v && v.gem.family !== null;
  };
  const picked = rerollPick !== null ? state.cards[rerollPick] : undefined;

  return (
    <div
      ref={rootRef}
      class="opening"
      data-testid="opening"
      data-phase={phase.kind}
      data-stage={phase.kind === 'reveal' ? phase.stage : undefined}
      data-active-rarity={active ?? undefined}
      data-reduced-motion={reducedMotion ? '' : undefined}
      data-shake={fx.shake}
      data-flash={fx.flash}
      data-blackout={fx.blackout}
      style={{ '--speed': String(speed), '--tier-color': `var(--tier-${resultTier})` }}
    >
      <div class="opening__backdrop" aria-hidden="true" />
      <div class="opening__tint" aria-hidden="true" />
      <AttunePackBanner result={state.result} active={phase.kind !== 'idle' && !bulkView} />
      <div ref={flashRef} class="opening__fx opening__flash" aria-hidden="true" />
      <div ref={blackoutRef} class="opening__fx opening__blackout" aria-hidden="true" />

      <div ref={shakeRef} class="opening__shake">
        <div class="opening__stage">
          <Pack
            ref={packRef}
            tier={packTier}
            seal={packSeal}
            family={packFamily}
            phase={phase}
            queued={queued}
            charge={lit ? best : undefined}
            chargeMs={charge?.ms}
            cards={state.cards.length}
            away={state.rerolling !== null}
          />
        </div>

        <div
          ref={cardsRef}
          class="opening__cards"
          data-testid="cards"
          data-mode={bulkView ? 'bulk' : 'fan'}
        >
          {bulkView ? (
            <BulkGrid
              cards={state.bulkCards}
              tier={resultTier}
              reducedMotion={reducedMotion}
              speed={speed}
            />
          ) : (
            <div
              class="fan"
              data-count={state.cards.length}
              data-cols={state.cards.length >= 5 ? 3 : 2}
            >
              {state.cards.map((v, i) => (
                <Card
                  key={`${state.result?.tier}-${i}-${v.card.gemId}`}
                  view={v}
                  tier={resultTier}
                  stage={phase.kind === 'reveal' && phase.index === i ? phase.stage : null}
                  fanned={fanned}
                  index={v.order}
                  reducedMotion={reducedMotion}
                  speed={speed}
                  showcase={rarityIndex(v.gem.rarity) >= 4}
                  payoff={payoffs[i] ?? null}
                  selected={rerollPick === i}
                  {...(canReroll(i)
                    ? { onTap: () => setRerollPick((p) => (p === i ? null : i)) }
                    : {})}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div class="opening__bar">
        {phase.kind === 'summary' && picked && rerollPick !== null ? (
          <div class="reroll-bar" data-testid="reroll-bar">
            <span class="reroll-bar__text">
              Reroll <b>{picked.gem.name}</b> into a new card of this pack?
            </span>
            <button
              type="button"
              class={`btn ${keys >= 1 ? '' : 'btn--dim'}`}
              data-testid="reroll"
              onClick={() => reroll(rerollPick)}
            >
              Reroll · 1 ⚷
            </button>
            <button type="button" class="btn btn--ghost" onClick={() => setRerollPick(null)}>
              Cancel
            </button>
          </div>
        ) : phase.kind === 'summary' ? (
          <SummaryBar
            state={state}
            canOpenNext={queued > 0}
            canOpenTen={queued > 0}
            onOpenNext={() => openNext('tap')}
            onOpenTen={openTen}
            {...(onCollection ? { onCollection } : {})}
            {...(single && onReroll ? { rerollHint: true } : {})}
          />
        ) : busy ? (
          <button
            type="button"
            class="btn btn--ghost opening__skip"
            data-testid="skip"
            onClick={() => dispatch({ type: 'skip' })}
          >
            Skip
          </button>
        ) : (
          <p class="opening__hint">Tap to open · hold for a slow open · swipe up to open 10</p>
        )}
      </div>
    </div>
  );
}
