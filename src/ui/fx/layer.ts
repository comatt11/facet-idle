/**
 * App-wide FX layer: one fixed, full-viewport particle canvas above every screen
 * and overlay (the design's "one canvas"), plus DOM helpers for pops, screen
 * shake and collect-to-HUD flights. All coordinates are viewport pixels.
 *
 * Reduced motion (settings or OS) turns every helper into a no-op except the
 * callbacks, so game feedback still lands (counters still update).
 */
import { createParticleSystem, type ParticleSystem, type Point } from '../opening/particles';

let system: ParticleSystem | null = null;
let canvas: HTMLCanvasElement | null = null;
let reduced = false;

export const setFxReducedMotion = (on: boolean): void => {
  reduced = on;
};
export const fxReducedMotion = (): boolean => reduced;

/** The shared particle system, created on first use. Null under reduced motion or without DOM. */
export function fx(): ParticleSystem | null {
  if (reduced || typeof document === 'undefined') return null;
  if (!system) {
    canvas = document.createElement('canvas');
    canvas.className = 'fx-layer';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.testid = 'fx-layer';
    document.body.appendChild(canvas);
    system = createParticleSystem(canvas);
    system.resize();
    addEventListener('resize', () => system?.resize());
  }
  return system;
}

/** Test hook: drop the layer. */
export function resetFxLayer(): void {
  system?.destroy();
  canvas?.remove();
  system = null;
  canvas = null;
}

export const centerOf = (el: Element): Point => {
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
};

/** Visible elements marked data-fx-target="name" (the HUD counter, the nav tab...). */
export function targets(name: string): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return [...document.querySelectorAll<HTMLElement>(`[data-fx-target="${name}"]`)].filter((el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight;
  });
}

/** Topmost visible target: the last one in document order (overlays come later). */
export const targetPoint = (name: string): Point | null => {
  const t = targets(name);
  const el = t[t.length - 1];
  return el ? centerOf(el) : null;
};

const canAnimate = (el: Element | null | undefined): el is HTMLElement =>
  !!el && typeof (el as HTMLElement).animate === 'function';

/** Squash-and-stretch pop. `strength` 1 = a normal counter bump. */
export function pop(el: Element | null | undefined, strength = 1): void {
  if (reduced || !canAnimate(el)) return;
  const s = 0.18 * strength;
  el.animate(
    [
      { transform: 'scale(1)' },
      { transform: `scale(${1 + s * 1.4}, ${1 - s * 0.6})`, offset: 0.25 },
      { transform: `scale(${1 - s * 0.3}, ${1 + s * 0.5})`, offset: 0.55 },
      { transform: 'scale(1)' },
    ],
    { duration: 320, easing: 'ease-out' },
  );
}

export const popTarget = (name: string, strength = 1): void =>
  targets(name).forEach((el) => pop(el, strength));

/** Decaying random shake. Transform only, so it stays on the compositor. */
export function shake(el: Element | null | undefined, px: number, ms: number): void {
  if (reduced || px <= 0 || !canAnimate(el)) return;
  const steps = Math.max(4, Math.round(ms / 28));
  const frames: Keyframe[] = [{ transform: 'translate(0,0)' }];
  for (let i = 1; i < steps; i++) {
    const k = px * (1 - i / steps);
    const x = (Math.random() * 2 - 1) * k;
    const y = (Math.random() * 2 - 1) * k * 0.7;
    const r = (Math.random() * 2 - 1) * k * 0.12;
    frames.push({
      transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(2)}deg)`,
    });
  }
  frames.push({ transform: 'translate(0,0)' });
  el.animate(frames, { duration: ms, easing: 'linear' });
}

export interface CollectOptions {
  count: number;
  colors: readonly string[];
  size?: number;
  durationMs?: number;
  /** Called once when the first particle lands (bump the counter here). */
  onArrive?: () => void;
  /** Called for every particle that lands (tick sound, small pop). */
  onEach?: () => void;
}

/**
 * collectTo for the screen under a modal (the Mine keeps breaking lodes behind
 * Welcome back): while a modal is up the flights are skipped, so they do not
 * streak across its text, and onArrive fires at once so the counter still moves.
 */
export function collectToBehindModals(name: string, from: Point, o: CollectOptions): void {
  if (typeof document !== 'undefined' && document.querySelector('.modal-backdrop')) {
    o.onArrive?.();
    return;
  }
  collectTo(name, from, o);
}

/**
 * Fly particles from a point to the named target and pop the target as they
 * land. Without a visible target, or under reduced motion, onArrive fires
 * immediately so the number still updates.
 */
export function collectTo(name: string, from: Point, o: CollectOptions): void {
  const to = targetPoint(name);
  const ps = fx();
  if (!to || !ps) {
    o.onArrive?.();
    return;
  }
  const dur = o.durationMs ?? 650;
  ps.fly({
    from,
    to,
    count: o.count,
    colors: o.colors,
    size: o.size ?? 3,
    durationMs: dur,
    onFirst: () => {
      o.onArrive?.();
      popTarget(name, 1);
    },
    onEach: () => {
      o.onEach?.();
      ps.burst({
        x: to.x,
        y: to.y,
        count: 2,
        colors: o.colors,
        speed: 90,
        gravity: 0,
        lifeMs: 300,
        size: 2,
        shape: 'star',
      });
    },
  });
}

/** Read a CSS custom property off the root (rarity and tier colours). */
export function cssVar(name: string, fallback = '#ffffff'): string {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
