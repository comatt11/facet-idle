/**
 * Pack opening screen body. Owns the reveal machine, timers, particle canvas,
 * gestures and root-level treatments (shake, flash, blackout, Mythic dim).
 *
 * Props take the open functions so WP5 wires the real store actions and the
 * debug panel wires mocks. Engine events (pack.tear, card.flip, card.reveal.*,
 * card.new, card.shatter) are emitted from here because the reveal timing lives
 * in the UI; WP2 should emit pack.opened / pack.bought only.
 */
import type { PackTier } from '@facet/content';
import type { OpenResult } from '@facet/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useStore } from '../store-context';
import { BulkGrid } from './BulkGrid';
import { Card } from './Card';
import { Pack } from './Pack';
import { SummaryBar } from './SummaryBar';
import { attachGestures } from './gestures';
import { makeGemResolver } from './mock';
import { speedForLevel, useReducedMotion } from './motion';
import { createParticleSystem, type ParticleSystem } from './particles';
import {
  activeRarity,
  initialState,
  step,
  type Effect,
  type RevealEvent,
  type RevealState,
} from './revealMachine';
import { useHaptics } from './useHaptics';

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
  useHaptics(store);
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<ParticleSystem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fx, setFx] = useState<{ shake: number; flash: number; blackout: number }>({
    shake: 0,
    flash: 0,
    blackout: 0,
  });

  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };

  const colorsFor = (preset: string): string[] => {
    const root = rootRef.current;
    const cs = root ? getComputedStyle(root) : null;
    const v = (name: string) => cs?.getPropertyValue(name).trim() || '#fff';
    if (preset === 'tear') return [v(`--tier-${tier}`), '#ffffff', '#d9c7ff'];
    return [v(`--rarity-${preset}`), '#ffffff', v(`--rarity-${preset}`)];
  };

  const burstAt = (preset: string, cardIndex: number | null, count: number) => {
    const ps = particles.current;
    const root = rootRef.current;
    if (!ps || !root) return;
    const rb = root.getBoundingClientRect();
    let x = rb.width / 2;
    let y = rb.height * 0.28;
    const target =
      cardIndex === null
        ? packRef.current
        : cardsRef.current?.querySelectorAll<HTMLElement>('.card')[cardIndex];
    if (target) {
      const b = target.getBoundingClientRect();
      x = b.left - rb.left + b.width / 2;
      y = b.top - rb.top + b.height / 2;
    }
    const big = preset === 'legendary' || preset === 'mythic';
    ps.burst({
      x,
      y,
      count,
      colors: colorsFor(preset),
      speed: big ? 320 : preset === 'tear' ? 260 : 180,
      gravity: preset === 'tear' ? 420 : big ? 120 : 260,
      lifeMs: big ? 1400 : 900,
      size: big ? 3.5 : 2.5,
      shape: preset === 'tear' ? 'dust' : 'spark',
    });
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
            setFx((f) => ({ ...f, shake: f.shake + 1 }));
            break;
          case 'flash':
            setFx((f) => ({ ...f, flash: f.flash + 1 }));
            break;
          case 'blackout':
            setFx((f) => ({ ...f, blackout: f.blackout + 1 }));
            break;
        }
      }
    },
    [store, tier],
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

  const openNext = useCallback(
    (mode: 'tap' | 'hold') => {
      const r = openOne();
      if (r) dispatch({ type: 'open', result: r, mode });
    },
    [openOne, dispatch],
  );
  const openTen = useCallback(() => {
    const rs = openMany(10);
    if (rs.length === 1) dispatch({ type: 'open', result: rs[0]!, mode: 'tap' });
    else if (rs.length > 1) dispatch({ type: 'openMany', results: rs });
  }, [openMany, dispatch]);

  // Particle canvas lifecycle.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ps = createParticleSystem(c);
    ps.resize();
    particles.current = ps;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => ps.resize()) : null;
    ro?.observe(c);
    return () => {
      ro?.disconnect();
      ps.destroy();
      particles.current = null;
    };
  }, []);

  useEffect(() => () => clearTimer(), []);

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
      <canvas ref={canvasRef} class="opening__particles" aria-hidden="true" />
      <div class="opening__fx opening__flash" key={`flash-${fx.flash}`} aria-hidden="true" />
      <div class="opening__fx opening__blackout" key={`bo-${fx.blackout}`} aria-hidden="true" />

      <div class="opening__stage" key={`shake-${fx.shake}`}>
        <Pack ref={packRef} tier={tier} phase={phase} queued={queued} />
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
