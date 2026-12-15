/**
 * Impacts (T5 owns): what happens where a bolt lands. Each socket element has
 * its own impact, crits add a star in their Hot Bolts colour, unsocketed bolts
 * keep the white flash square. Everything is computed from the time since the
 * bolt landed (no particle state), batched into a few paths per frame. Rock
 * chips are the one stateful effect (capped).
 */
import type { Family } from '@facet/content';
import { FAMILIES, withRealmFamilies } from '@facet/content';
import type { TurretPlace } from '../layout';
import type { BatteryLook } from '../look';
import { critColors } from './bolts';

/** Seconds an impact stays on screen. */
export const IMPACT_S = 0.16;
const MAX_CHIPS = 160;

/** Impact styles: one per socket element, plus the plain flash. */
export type ImpactKind = Family | 'plain';

// Elemental Realms: drawn as a plain flash in their colour until E6 adds shapes.
export const IMPACT_KINDS: readonly ImpactKind[] = ['plain', ...FAMILIES];

/** How each impact is drawn: fill or stroke, colour. */
const STYLE: Record<ImpactKind, { mode: 'fill' | 'stroke'; color: string }> = {
  plain: { mode: 'fill', color: '#ffffff' },
  /** Scorch: embers kicked up and drifting upward. */
  ember: { mode: 'fill', color: '#ff8a2b' },
  /** Undertow: a ripple ring spreading over the face. */
  tide: { mode: 'stroke', color: '#5fd4ff' },
  /** Overgrowth: pixel leaves fanning back and falling. */
  verdant: { mode: 'fill', color: '#74e65a' },
  /** Arc: a forked spark that flickers. */
  storm: { mode: 'stroke', color: '#c9ecff' },
  /** Eclipse: motes pulled into the hit point. */
  umbra: { mode: 'fill', color: '#b06bff' },
  /** Flare: a cross of light rays. */
  lumen: { mode: 'stroke', color: '#fff3b3' },
  ...withRealmFamilies<{ mode: 'fill' | 'stroke'; color: string }>({
    blaze: { mode: 'fill', color: '#ffd27a' },
    torrent: { mode: 'fill', color: '#9be7ff' },
    rime: { mode: 'fill', color: '#f0fbff' },
    bloom: { mode: 'fill', color: '#f2d14a' },
    mirage: { mode: 'fill', color: '#f5dfb0' },
    alloy: { mode: 'fill', color: '#e2b36b' },
  }),
};

export interface ImpactBatch {
  paths: Record<ImpactKind, Path2D>;
  used: Set<ImpactKind>;
  crit: Path2D;
  crits: number;
}

export function newImpactBatch(): ImpactBatch {
  const paths = {} as Record<ImpactKind, Path2D>;
  for (const k of IMPACT_KINDS) paths[k] = new Path2D();
  return { paths, used: new Set(), crit: new Path2D(), crits: 0 };
}

const square = (p: Path2D, x: number, y: number, r: number) => p.rect(x - r, y - r, r * 2, r * 2);

/** Flattened diamond ring (stroked). */
function ring(p: Path2D, x: number, y: number, r: number): void {
  const ry = r * 0.6;
  p.moveTo(x - r, y);
  p.lineTo(x, y - ry);
  p.lineTo(x + r, y);
  p.lineTo(x, y + ry);
  p.closePath();
}

/** 4-point star centred on x, y. */
function star(p: Path2D, x: number, y: number, r: number): void {
  const w = r * 0.3;
  p.moveTo(x, y - r);
  p.lineTo(x + w, y - w);
  p.lineTo(x + r, y);
  p.lineTo(x + w, y + w);
  p.lineTo(x, y + r);
  p.lineTo(x - w, y + w);
  p.lineTo(x - r, y);
  p.lineTo(x - w, y - w);
  p.closePath();
}

/**
 * Add the impact of one landed bolt. `a` is 0..1 through IMPACT_S, `h` a 0..1
 * hash of the shot (scatter), (dx, dy) the bolt direction.
 */
export function addImpact(
  b: ImpactBatch,
  kind: ImpactKind,
  crit: boolean,
  hx: number,
  hy: number,
  t: TurretPlace,
  a: number,
  h: number,
  pixel: number,
): void {
  const s = Math.max(1, pixel);
  const fade = 1 - a;
  const p = b.paths[kind];
  b.used.add(kind);
  // Bolt direction and its normal: effects kick back toward the turret.
  const bx = -t.dx;
  const by = -t.dy;
  const nx = -t.dy;
  const ny = t.dx;
  switch (kind) {
    case 'plain':
      if (a < 0.5) square(p, hx, hy, 2.5 * pixel * (1 - a * 2) + 1);
      break;
    case 'ember':
      for (let k = 0; k < 3; k++) {
        const side = (k - 1 + (h - 0.5)) * 3.5 * s;
        const rise = a * (8 + 6 * ((h * (k + 3)) % 1)) * s;
        const x = hx + bx * 3 * s * a + nx * side * (0.5 + a);
        const y = hy + by * 3 * s * a + ny * side * (0.5 + a) - rise;
        square(p, x, y, s * (0.5 + 0.9 * fade));
      }
      if (a < 0.3) square(p, hx, hy, 1.6 * s * (1 - a / 0.3) + 0.5);
      break;
    case 'tide': {
      // Ripple: flat pixel rings (diamond outlines are far cheaper than ellipses).
      ring(p, hx, hy, (1.5 + a * 7) * s);
      if (a > 0.25) ring(p, hx, hy, (a - 0.25) * 6 * s);
      break;
    }
    case 'verdant':
      // Pixel leaves: a bright square with a smaller one trailing, fanning back and falling.
      for (let k = 0; k < 3; k++) {
        const ang = (k - 1) * 0.7 + (h - 0.5) * 0.6;
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const vx = bx * c - by * sn;
        const vy = bx * sn + by * c;
        const d = (2 + a * 9) * s;
        const x = hx + vx * d;
        const y = hy + vy * d + a * a * 6 * s;
        const r = s * (0.5 + 0.8 * fade);
        square(p, x, y, r);
        square(p, x - vx * r * 1.6, y - vy * r * 1.6 + r * 0.6, r * 0.5);
      }
      break;
    case 'storm': {
      if (a > 0.7) break;
      // Two short forks; the zigzag re-rolls every ~2 frames (h shifts with a).
      const flick = Math.floor(a * 8);
      for (let f = 0; f < 2; f++) {
        let x = hx;
        let y = hy;
        p.moveTo(x, y);
        const base = (f === 0 ? -0.6 : 0.6) + (h - 0.5) * 0.8;
        for (let seg = 0; seg < 3; seg++) {
          const jit = ((h * 7.3 + flick * 0.37 + seg * 0.61 + f * 0.29) % 1) - 0.5;
          const ang = base + jit * 1.4;
          const c = Math.cos(ang);
          const sn = Math.sin(ang);
          const step = 3 * s * (1 - a * 0.5);
          x += (bx * c - by * sn) * step;
          y += (bx * sn + by * c) * step;
          p.lineTo(x, y);
        }
      }
      if (a < 0.25) square(p, hx, hy, 1.4 * s);
      break;
    }
    case 'umbra':
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + h * 6.283;
        const d = (8 * fade + 0.5) * s;
        square(p, hx + Math.cos(ang) * d, hy + Math.sin(ang) * d * 0.7, s * (0.5 + 0.6 * a));
      }
      if (a > 0.6) square(p, hx, hy, s * (a - 0.6) * 5);
      break;
    case 'lumen': {
      const r = (2 + 8 * Math.sin(Math.min(1, a * 1.6) * Math.PI * 0.5)) * s * fade + s;
      p.moveTo(hx - r, hy);
      p.lineTo(hx + r, hy);
      p.moveTo(hx, hy - r);
      p.lineTo(hx, hy + r);
      const d = r * 0.55;
      p.moveTo(hx - d, hy - d);
      p.lineTo(hx + d, hy + d);
      p.moveTo(hx - d, hy + d);
      p.lineTo(hx + d, hy - d);
      break;
    }
  }
  if (crit && a < 0.85) {
    star(b.crit, hx, hy, (2.5 + 5 * Math.sin(Math.min(1, a * 3) * Math.PI * 0.5) * fade) * s + 1);
    b.crits++;
  }
}

/** Draw every impact and the crit stars. */
export function drawImpacts(
  fx: CanvasRenderingContext2D,
  b: ImpactBatch,
  look: BatteryLook,
  pixel: number,
): void {
  const w = Math.max(1, pixel);
  for (const kind of b.used) {
    const st = STYLE[kind];
    if (st.mode === 'fill') {
      fx.fillStyle = st.color;
      fx.fill(b.paths[kind]);
    } else {
      fx.strokeStyle = st.color;
      fx.lineWidth = kind === 'storm' ? w : w * 0.9;
      fx.stroke(b.paths[kind]);
    }
  }
  if (b.crits) {
    const [body, core] = critColors(look.critTier);
    fx.fillStyle = body;
    fx.fill(b.crit);
    fx.strokeStyle = core;
    fx.lineWidth = Math.max(0.75, w * 0.6);
    fx.stroke(b.crit);
  }
}

export interface Chips {
  /** Two chips fly back from a landed bolt (capped). */
  spawn(t: TurretPlace, hx: number, hy: number): void;
  draw(fx: CanvasRenderingContext2D, dt: number, pixel: number): void;
  clear(): void;
}

export function createChips(): Chips {
  let chips: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  return {
    spawn(t, hx, hy) {
      if (chips.length >= MAX_CHIPS) return;
      for (let k = 0; k < 2; k++) {
        chips.push({
          x: hx,
          y: hy,
          vx: -t.dx * 70 + (Math.random() * 2 - 1) * 60,
          vy: -t.dy * 70 - 40 + (Math.random() * 2 - 1) * 40,
          life: 0.35,
        });
      }
    },
    draw(fx, dt, pixel) {
      if (!chips.length) return;
      fx.fillStyle = '#e6dbff';
      const s = Math.max(1, pixel);
      chips = chips.filter((ch) => {
        ch.life -= dt;
        if (ch.life <= 0) return false;
        ch.vy += 300 * dt;
        ch.x += ch.vx * dt;
        ch.y += ch.vy * dt;
        fx.fillRect(ch.x, ch.y, s, s);
        return true;
      });
    },
    clear() {
      chips = [];
    },
  };
}
