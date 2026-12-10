/**
 * Volley effects (T3). On the fx canvas, after bolts and impacts, in three
 * batched fills per frame while a Volley fires (300 turrets hold 60 fps at 4x):
 * a salvo wave sweeps from the inner ring outward (bright on the first wave,
 * softer every SALVO_EVERY_S after), and every barrel tip burns white-hot.
 *
 * The core glow (violet, growing with the meter; gold and breathing once a
 * charge is ready; full while firing) is a CSS layer: see coreGlow.
 *
 * The salvo clock lives per canvas context, so two batteries never share it.
 */
import type { TurretLayout } from '../layout';
import type { BatteryLook, VolleyPhase } from '../look';

/** Seconds a salvo wave takes from the inner ring to the outer edge. */
export const SALVO_S = 0.55;
/** A softer wave repeats this often while a Volley fires. */
export const SALVO_EVERY_S = 1.1;
/** Radial width (CSS px) of the salvo front. */
const FRONT = 26;

interface FxState {
  phase: VolleyPhase;
  /** tS the Volley started (first salvo). */
  firedAt: number;
  /** Layout the radii below belong to. */
  places: TurretLayout['places'] | null;
  radii: Float32Array;
  minR: number;
  maxR: number;
}

const states = new WeakMap<CanvasRenderingContext2D, FxState>();

function stateFor(fx: CanvasRenderingContext2D, layout: TurretLayout): FxState {
  let st = states.get(fx);
  if (!st) {
    st = {
      phase: 'none',
      firedAt: -1e9,
      places: null,
      radii: new Float32Array(0),
      minR: 0,
      maxR: 1,
    };
    states.set(fx, st);
  }
  if (st.places !== layout.places) {
    const n = layout.places.length;
    const radii = new Float32Array(n);
    let minR = Infinity;
    let maxR = 0;
    for (let i = 0; i < n; i++) {
      const p = layout.places[i]!;
      const r = Math.hypot(p.x, p.y);
      radii[i] = r;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
    }
    st.places = layout.places;
    st.radii = radii;
    st.minR = n > 0 ? minR : 0;
    st.maxR = n > 0 ? Math.max(maxR, minR + 1) : 1;
  }
  return st;
}

/**
 * Core glow behind the gem for a meter fill (0..1) and phase: a CSS layer in
 * the stage (VolleyButton.tsx), scaled and faded on the compositor, which costs
 * nothing per frame where a canvas gradient over the gem cost ~100 ms/s at 4x.
 */
export function coreGlow(phase: VolleyPhase, fill: number): { scale: number; opacity: number } {
  if (phase === 'charging') {
    const f = Math.min(1, Math.max(0, fill));
    return { scale: 0.5 + 0.35 * f, opacity: 0.12 + 0.6 * f * f };
  }
  if (phase === 'ready') return { scale: 0.92, opacity: 0.85 };
  if (phase === 'firing') return { scale: 1, opacity: 1 };
  return { scale: 0.5, opacity: 0 };
}

/**
 * Where the salvo front is (0..1 from inner to outer ring) and how bright,
 * `since` seconds after the Volley started; null between waves.
 */
export function salvoFront(since: number): { at: number; strength: number } | null {
  if (since < 0) return null;
  const wave = Math.floor(since / SALVO_EVERY_S);
  const u = (since - wave * SALVO_EVERY_S) / SALVO_S;
  if (u >= 1) return null;
  return { at: u, strength: wave === 0 ? 1 : 0.55 };
}

export function drawVolleyFx(
  fx: CanvasRenderingContext2D,
  layout: TurretLayout,
  look: BatteryLook,
  tS: number,
  _dt: number,
): void {
  const st = stateFor(fx, layout);
  const phase = look.volley;
  if (phase === 'firing' && st.phase !== 'firing') st.firedAt = tS;
  st.phase = phase;
  if (phase === 'none') return;

  if (phase === 'firing' && layout.places.length > 0) {
    const places = layout.places;
    const p = layout.pixel;
    const since = tS - st.firedAt;

    // White-hot barrels: a square at every barrel tip, in two interleaved
    // groups that flicker against each other (two fills, no per-turret maths).
    const tipsA = new Path2D();
    const tipsB = new Path2D();
    const s = Math.max(1.2, 1.7 * p);
    for (let i = 0; i < places.length; i++) {
      const t = places[i]!;
      const x = t.px + t.dx * t.muzzle;
      const y = t.py + t.dy * t.muzzle;
      (i & 1 ? tipsB : tipsA).rect(x - s, y - s, s * 2, s * 2);
    }
    const flick = 0.5 + 0.5 * Math.sin(tS * 19);
    fx.fillStyle = `rgba(255,244,214,${0.45 + 0.35 * flick})`;
    fx.fill(tipsA);
    fx.fillStyle = `rgba(255,244,214,${0.8 - 0.35 * flick})`;
    fx.fill(tipsB);

    // Salvo: turrets near the sweeping front flare; the front itself is a faint ellipse.
    const front = salvoFront(since);
    if (front) {
      const r = st.minR - FRONT + (st.maxR - st.minR + FRONT * 2) * front.at;
      const flare = new Path2D();
      const big = Math.max(2, 3 * p);
      for (let i = 0; i < places.length; i++) {
        const d = Math.abs(st.radii[i]! - r);
        if (d > FRONT) continue;
        const t = places[i]!;
        const k = big * (1 - d / FRONT);
        const x = t.px + t.dx * t.muzzle;
        const y = t.py + t.dy * t.muzzle;
        flare.rect(x - k, y - k, k * 2, k * 2);
      }
      fx.fillStyle = `rgba(255,255,255,${0.9 * front.strength})`;
      fx.fill(flare);
    }
  }
}
