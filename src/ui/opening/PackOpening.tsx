/**
 * Pack opening screen body. Owns the reveal machine, timers, particle canvas,
 * gestures and root-level treatments (shake, flash, blackout, Mythic dim).
 *
 * Props take the open functions so WP5 wires the real store actions and the
 * debug panel wires mocks. Engine events (pack.tear, card.flip, card.reveal.*,
 * card.new, card.shatter) are emitted from here because the reveal timing lives
 * in the UI; WP2 should emit pack.opened / pack.bought only.
 */
import type { PackTier, Rarity } from '@facet/content';
import type { OpenResult } from '@facet/engine';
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
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { setBannerHold } from '../components/Banners';
import { useStore } from '../store-context';
import { BulkGrid } from './BulkGrid';
import { Card } from './Card';
import { Pack } from './Pack';
import { SummaryBar } from './SummaryBar';
import { attachGestures } from './gestures';
import { makeGemResolver } from './mock';
import { speedForLevel, useReducedMotion } from './motion';
import { rarityIndex } from './rarity';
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
}

export function PackOpening({
  tier,
  openOne,
  openMany,
  queued,
  onCollection,
  quickTearLevel = 0,
  onState,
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
    if (preset === 'tear') return [cssVar(`--tier-${tier}`), '#ffffff', '#d9c7ff'];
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
      y: (rb?.top ?? 0) + (rb?.height ?? 0) * 0.28,
    };
  };

  const burstAt = (preset: string, cardIndex: number | null, count: number) => {
    const ps = fxLayer();
    if (!ps) return;
    const { x, y } = pointFor(cardIndex);
    const big = preset === 'legendary' || preset === 'mythic';
    const colors = colorsFor(preset);
    if (preset === 'tear') {
      ps.ring({ x, y, radius: 120, color: cssVar(`--tier-${tier}`), lifeMs: 420, width: 6 });
      ps.burst({
        x,
        y: y - 30,
        count,
        colors,
        speed: 300,
        gravity: 520,
        lifeMs: 900,
        size: 2.6,
        shape: 'dust',
      });
      ps.burst({
        x,
        y: y - 30,
        count: 10,
        colors: ['#ffffff'],
        speed: 380,
        gravity: 200,
        lifeMs: 380,
        size: 2,
        shape: 'spark',
      });
      return;
    }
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
  }, [openMany, dispatch, speed, audio]);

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

  // Below the pack: tap reveals the next card; swipe up on the summary opens the next pack.
  useEffect(() => {
    const el = cardsRef.current;
    if (!el) return;
    return attachGestures(el, {
      onTap: () => {
        const k = stateRef.current.phase.kind;
        if (k === 'summary') return;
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

  // Fan origin: cards start at the pack and slide to their grid slot.
  useEffect(() => {
    if (state.phase.kind !== 'fan' && state.phase.kind !== 'tear') return;
    const pack = packRef.current;
    const grid = cardsRef.current;
    if (!pack || !grid) return;
    const pb = pack.getBoundingClientRect();
    grid.querySelectorAll<HTMLElement>('.card').forEach((el) => {
      const b = el.getBoundingClientRect();
      el.style.setProperty('--from-x', `${pb.left + pb.width / 2 - (b.left + b.width / 2)}px`);
      el.style.setProperty('--from-y', `${pb.top + pb.height / 2 - (b.top + b.height / 2)}px`);
      el.style.setProperty('--from-rot', `${(Math.random() * 2 - 1) * 28}deg`);
    });
  }, [state.phase.kind]);

  const phase = state.phase;
  const active = activeRarity(state);
  const busy = phase.kind !== 'idle' && phase.kind !== 'summary';
  const fanned = phase.kind === 'fan' || phase.kind === 'reveal' || phase.kind === 'summary';
  const resultTier = state.result?.tier ?? state.bulk?.[0]?.tier ?? tier;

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
      <div ref={flashRef} class="opening__fx opening__flash" aria-hidden="true" />
      <div ref={blackoutRef} class="opening__fx opening__blackout" aria-hidden="true" />

      <div ref={shakeRef} class="opening__shake">
        <div class="opening__stage">
          <Pack
            ref={packRef}
            tier={tier}
            phase={phase}
            queued={queued}
            charge={charge?.best}
            chargeMs={charge?.ms}
          />
        </div>

        <div ref={cardsRef} class="opening__cards" data-testid="cards">
          {phase.kind === 'bulk' || (phase.kind === 'summary' && state.bulk) ? (
            <BulkGrid
              cards={state.bulkCards}
              tier={resultTier}
              reducedMotion={reducedMotion}
              speed={speed}
            />
          ) : (
            <div class="fan" data-count={state.cards.length}>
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
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div class="opening__bar">
        {phase.kind === 'summary' ? (
          <SummaryBar
            state={state}
            canOpenNext={queued > 0}
            canOpenTen={queued > 0}
            onOpenNext={() => openNext('tap')}
            onOpenTen={openTen}
            {...(onCollection ? { onCollection } : {})}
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
