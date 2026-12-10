/**
 * Glints (X6): an app-level overlay above every screen and the pack opening.
 * A small bright gem meanders across the play column for 8 s with a sparkle
 * trail; tap it for its prize. The catch freezes it for a beat, bursts a ring,
 * pops the prize label and flies the prize to the HUD (Dust) or the Packs tab.
 * While Frenzy runs, <html data-frenzy> turns the HUD Dust counter gold.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameEvents, GameStore } from '@facet/engine';
import { formatNumber } from '@facet/engine';
import { dispatch } from '../dispatch';
import { centerOf, collectTo, fx, fxReducedMotion, pendingBatch } from '../fx';
import { EVENT_HAPTICS, playHaptic } from '../opening/useHaptics';
import { useStore } from '../store-context';
import type { GlintPath } from './path';
import { columnViewport, GLINT_HIT, makePath, pointAt } from './path';
import './glint.css';

const GOLD = ['#fff6c8', '#ffd54a', '#ffb02e', '#ffffff'];
const PACK_COLORS = ['#ffffff', '#b6e3ff', '#b388ff', '#ffd54a'];
const TRAIL_MS = 70;
const CATCH_FREEZE_MS = 160;
const LABEL_MS = 1400;

interface Flight {
  id: number;
  path: GlintPath;
  /** performance.now() at spawn. */
  bornAt: number;
  missed: boolean;
}

interface CaughtLabel {
  id: number;
  x: number;
  y: number;
  title: string;
  sub: string | null;
}

type CatchPayload = GameEvents['glint.catch'];

function prizeTitle(store: GameStore, e: CatchPayload): string {
  switch (e.prize) {
    case 'frenzy':
      return 'Frenzy! Dust x3';
    case 'strike':
      return `+${formatNumber(e.dust)} Dust`;
    case 'pack': {
      const q = e.packs[0];
      if (!q) return 'Pack';
      const pack = store.content.packs.find((p) => p.id === q.tier)?.name ?? q.tier;
      const seal = q.seal ? store.content.seals.find((s) => s.id === q.seal)?.name : null;
      return seal ? `${seal} ${pack}` : pack;
    }
  }
}

function streakLine(streak: number): string | null {
  if (streak < 2) return null;
  const next = Math.min(50, streak * 10);
  return `Streak ${streak} · next prize +${next}%`;
}

const haptic = (
  store: GameStore,
  name: 'glint.spawn' | 'glint.catch',
  fallback: Parameters<typeof playHaptic>[0],
) => {
  // X8 owns haptic mappings; until it maps these events, play a local pattern.
  if (EVENT_HAPTICS[name] || !store.state.peek().settings.haptics) return;
  playHaptic(fallback);
};

function packsTabPoint(): { x: number; y: number } | null {
  if (typeof document === 'undefined') return null;
  for (const el of document.querySelectorAll('.nav__btn'))
    if (el.textContent?.includes('Packs')) return centerOf(el.querySelector('.nav__icon') ?? el);
  return null;
}

let nextId = 1;

/** Eat the next click anywhere (capture phase) if it comes within 600 ms. */
function swallowNextClick(): void {
  if (typeof document === 'undefined') return;
  const until = performance.now() + 600;
  const eat = (e: Event) => {
    document.removeEventListener('click', eat, true);
    if (performance.now() <= until) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  document.addEventListener('click', eat, true);
  setTimeout(() => document.removeEventListener('click', eat, true), 650);
}

export function GlintLayer() {
  const store = useStore();
  const glint = store.state.value.glint;
  const active = glint.active;
  const [flight, setFlight] = useState<Flight | null>(null);
  const [labels, setLabels] = useState<CaughtLabel[]>([]);
  const btn = useRef<HTMLButtonElement>(null);
  const pos = useRef({ x: 0, y: 0 });
  const caughtAt = useRef<number | null>(null);

  // Spawn: a new active Glint gets a path. Mid-life (reload) it resumes where it would be.
  useEffect(() => {
    if (active && !flight) {
      const age = Math.max(0, 8 - active.leftS);
      setFlight({
        id: nextId++,
        path: makePath(columnViewport()),
        bornAt: performance.now() - age * 1000,
        missed: false,
      });
    } else if (!active && flight && !flight.missed && caughtAt.current === null) {
      // Expired untouched: fade out, then clear.
      setFlight({ ...flight, missed: true });
      const t = setTimeout(() => setFlight(null), 350);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [active !== null]);

  // Motion and sparkle trail. Layout effect: the Glint is placed before its first paint.
  useLayoutEffect(() => {
    if (!flight || flight.missed) return;
    const el = btn.current;
    const reduced = fxReducedMotion();
    let raf = 0;
    let lastTrail = 0;
    const place = (now: number) => {
      const t = reduced ? 0 : (now - flight.bornAt) / 1000;
      const p = pointAt(flight.path, t);
      pos.current = p;
      if (el) el.style.transform = `translate(${p.x - GLINT_HIT / 2}px, ${p.y - GLINT_HIT / 2}px)`;
      if (!reduced && now - lastTrail > TRAIL_MS) {
        lastTrail = now;
        fx()?.burst({
          x: p.x,
          y: p.y,
          count: 2,
          colors: GOLD,
          speed: 40,
          gravity: 30,
          lifeMs: 520,
          size: 2,
          shape: 'star',
        });
      }
      if (!reduced && caughtAt.current === null) raf = requestAnimationFrame(place);
    };
    place(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [flight]);

  // Spawn and catch feedback.
  useEffect(() => {
    const offSpawn = store.events.on('glint.spawn', () => haptic(store, 'glint.spawn', 'light'));
    const offCatch = store.events.on('glint.catch', (e) => {
      haptic(store, 'glint.catch', [
        ['medium', 0],
        ['success', 110],
      ]);
      const at = { ...pos.current };
      // Keep the prize label on screen; particles still start at the catch point.
      const col = columnViewport();
      const labelX = Math.min(Math.max(at.x, col.left + 110), col.left + col.width - 110);
      const ps = fx();
      if (ps) {
        ps.ring({ x: at.x, y: at.y, radius: 70, color: '#ffe48a', lifeMs: 420, width: 5 });
        ps.burst({
          x: at.x,
          y: at.y,
          count: 26,
          colors: GOLD,
          speed: 260,
          gravity: 120,
          lifeMs: 700,
          size: 3,
          shape: 'star',
        });
      }
      const id = nextId++;
      setLabels((l) => [
        ...l,
        { id, x: labelX, y: at.y, title: prizeTitle(store, e), sub: streakLine(e.streak) },
      ]);
      setTimeout(() => setLabels((l) => l.filter((x) => x.id !== id)), LABEL_MS);

      // The prize flies out after the freeze beat.
      setTimeout(() => {
        if (e.prize === 'pack') {
          const to = packsTabPoint();
          const p = fx();
          if (p && to)
            p.fly({ from: at, to, count: 10, colors: PACK_COLORS, size: 3, durationMs: 700 });
        } else {
          const batch = e.dust > 0 ? pendingBatch({ dust: e.dust }) : null;
          const safety = setTimeout(() => batch?.releaseAll(), 2000);
          collectTo('dust', at, {
            count: e.prize === 'frenzy' ? 10 : 16,
            colors: GOLD,
            size: 3,
            durationMs: 650,
            onArrive: () => {
              clearTimeout(safety);
              batch?.releaseAll();
            },
          });
        }
      }, CATCH_FREEZE_MS);
    });
    return () => {
      offSpawn();
      offCatch();
    };
  }, [store]);

  // Frenzy styling hook for the HUD (no edits to Hud.tsx).
  const frenzy = glint.frenzyLeftS > 0;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (frenzy) root.dataset.frenzy = '1';
    else delete root.dataset.frenzy;
    return () => {
      delete root.dataset.frenzy;
    };
  }, [frenzy]);

  const onCatch = (ev: Event) => {
    ev.preventDefault();
    if (caughtAt.current !== null || !store.state.peek().glint.active) return;
    // The Glint keeps moving, so the click that follows this pointerdown can land on
    // whatever is under it (a Collection gem opened its sheet). Swallow that click.
    if (ev.type === 'pointerdown') swallowNextClick();
    caughtAt.current = performance.now();
    btn.current?.classList.add('glint--caught');
    const done = () => {
      caughtAt.current = null;
      setFlight(null);
    };
    if (
      dispatch(() => store.actions.catchGlint()) === undefined &&
      store.state.peek().glint.active
    ) {
      done();
      return;
    }
    setTimeout(done, CATCH_FREEZE_MS);
  };

  return (
    <div class="glint-layer" aria-live="polite">
      {flight && (
        <button
          key={flight.id}
          ref={btn}
          type="button"
          class={`glint ${flight.missed ? 'glint--missed' : ''}`}
          style={{ width: `${GLINT_HIT}px`, height: `${GLINT_HIT}px` }}
          aria-label="Catch the Glint"
          data-testid="glint"
          onPointerDown={onCatch}
          onClick={onCatch}
        >
          <GlintGem />
        </button>
      )}
      {labels.map((l) => (
        <div
          key={l.id}
          class="glint-prize"
          style={{ left: `${l.x}px`, top: `${l.y}px` }}
          data-testid="glint-prize"
        >
          <span class="glint-prize__title">{l.title}</span>
          {l.sub && <span class="glint-prize__sub">{l.sub}</span>}
        </div>
      ))}
    </div>
  );
}

/** A small, bright, chunky cut gem with a four-point star flare. */
function GlintGem() {
  return (
    <svg class="glint__gem" viewBox="-20 -20 40 40" aria-hidden="true">
      <path
        class="glint__flare"
        d="M0 -19 L2.4 -2.4 L19 0 L2.4 2.4 L0 19 L-2.4 2.4 L-19 0 L-2.4 -2.4 Z"
      />
      <path d="M0 -10 L8 -3 L5 8 L-5 8 L-8 -3 Z" fill="#ffd54a" />
      <path d="M0 -10 L8 -3 L0 0 Z" fill="#fff2a8" />
      <path d="M0 -10 L-8 -3 L0 0 Z" fill="#ffe372" />
      <path d="M-8 -3 L0 0 L-5 8 Z" fill="#f0a91c" />
      <path d="M8 -3 L0 0 L5 8 Z" fill="#ffc12e" />
      <path d="M-5 8 L0 0 L5 8 Z" fill="#d98a0e" />
      <circle cx="-2.5" cy="-5" r="1.6" fill="#ffffff" />
    </svg>
  );
}
