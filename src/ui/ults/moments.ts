/**
 * Ult screen moments, drawn on one low-resolution canvas (UPX screen px per
 * canvas px, scaled up with image-rendering: pixelated) so every stroke reads
 * as chunky pixels like the Mine turrets, and a full-screen frame costs a
 * 130 x 280 canvas. Pure drawing: the stage (UltStage.tsx) owns time, the
 * queue, CSS layers, one-shot particles and shakes.
 */
import type { EmplacementTypeId } from '@facet/content';
import { PIERCE_MAX, PIERCE_STEP_S, ULT_HIT_S, ULT_LOOK, WINDUP_S } from './look';

/** Screen px per canvas px. */
export const UPX = 3;

export interface Pt {
  x: number;
  y: number;
}

/** Geometry in canvas px. */
export interface Scene {
  w: number;
  h: number;
  /** Gem centre. */
  c: Pt;
  /** Hardpoint ellipse radii (canvas px). */
  rx: number;
  ry: number;
}

export interface MomentDraw {
  type: EmplacementTypeId;
  /** Launch point (the slot on the ring), canvas px. */
  from: Pt;
  /** Ring angle of the slot (rad). */
  angle: number;
  lodes: number;
  seed: number;
}

/** Deterministic hash 0..1. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);

/** One pixel square. */
const px = (g: CanvasRenderingContext2D, x: number, y: number, s = 1) =>
  g.fillRect(Math.round(x), Math.round(y), s, s);

/** A line from a to b, drawn over the part from..to (0..1), `s` canvas px wide in the fill colour. */
function pline(g: CanvasRenderingContext2D, a: Pt, b: Pt, s = 1, from = 0, to = 1): void {
  if (to <= from) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  g.lineWidth = s;
  g.strokeStyle = g.fillStyle;
  g.beginPath();
  g.moveTo(a.x + dx * from, a.y + dy * from);
  g.lineTo(a.x + dx * to, a.y + dy * to);
  g.stroke();
}

/** A pixel ring of radius r. */
function pring(g: CanvasRenderingContext2D, c: Pt, rx: number, ry: number, s = 1): void {
  const n = Math.max(8, Math.ceil(Math.max(rx, ry) * 4));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    px(g, c.x + Math.cos(a) * rx - s / 2, c.y + Math.sin(a) * ry - s / 2, s);
  }
}

/** The 0.4 s wind-up at the slot: a growing ring and sparks pulled in. */
function windup(g: CanvasRenderingContext2D, m: MomentDraw, t: number): void {
  const k = clamp01(t / WINDUP_S);
  const look = ULT_LOOK[m.type];
  g.fillStyle = look.color;
  pring(g, m.from, 3 + 9 * k, 3 + 9 * k, 1);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + t * 6;
    const r = (1 - k) * 26 + 2;
    px(g, m.from.x + Math.cos(a) * r - 1, m.from.y + Math.sin(a) * r - 1, 2);
  }
  g.fillStyle = look.hot;
  const s = 2 + Math.round(4 * k);
  px(g, m.from.x - s / 2, m.from.y - s / 2, s);
}

/** A muzzle flash burst at a point that fades over `life` s. */
function flare(
  g: CanvasRenderingContext2D,
  p: Pt,
  age: number,
  life: number,
  color: string,
  hot: string,
  size = 10,
): void {
  const k = clamp01(age / life);
  if (k >= 1) return;
  const r = size * (0.4 + 0.6 * k);
  g.globalAlpha = 1 - k;
  g.fillStyle = color;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    pline(g, p, { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }, 1, 0.3, 1);
  }
  g.fillStyle = hot;
  const s = Math.max(1, Math.round(size * 0.5 * (1 - k)));
  px(g, p.x - s / 2, p.y - s / 2, s);
  g.globalAlpha = 1;
}

/** Point on the screen edge for a seed. */
function edgePoint(s: Scene, u: number, side: number): Pt {
  switch (side % 4) {
    case 0:
      return { x: u * s.w, y: -4 };
    case 1:
      return { x: s.w + 4, y: u * s.h };
    case 2:
      return { x: u * s.w, y: s.h + 4 };
    default:
      return { x: -4, y: u * s.h };
  }
}

// --- Sustains: drawn while a timed ult is active (any screen time) -----------

/** Bullet Storm: tracer streams from every edge into the lode, brass casings down the edges. */
export function drawBulletStorm(
  g: CanvasRenderingContext2D,
  s: Scene,
  time: number,
  heavy: boolean,
): void {
  const look = ULT_LOOK.gatling;
  const n = heavy ? 18 : 9;
  for (let i = 0; i < n; i++) {
    const cyc = time * 2.6 + i * 0.37;
    const id = Math.floor(cyc);
    const ph = cyc - id;
    const from = edgePoint(s, hash(id * 31 + i), Math.floor(hash(id * 17 + i * 3) * 4));
    const to = {
      x: s.c.x + (hash(id + i * 7) - 0.5) * 10,
      y: s.c.y + (hash(id * 3 + i) - 0.5) * 12,
    };
    g.fillStyle = look.color;
    pline(g, from, to, 1, Math.max(0, ph - 0.16), ph);
    g.fillStyle = look.hot;
    pline(g, from, to, 1, Math.max(0, ph - 0.05), ph);
  }
  // Casings tumble down both edges.
  g.fillStyle = '#e2b14a';
  for (let i = 0; i < 14; i++) {
    const y = ((time * 0.75 + i * 0.137) % 1) * (s.h + 10) - 5;
    const left = i % 2 === 0;
    const x = (left ? 3 : s.w - 5) + Math.sin(time * 3 + i) * 2;
    const flip = Math.floor(time * 10 + i) % 2;
    g.fillRect(Math.round(x), Math.round(y), flip ? 2 : 1, flip ? 1 : 2);
  }
}

/** Storm Cage: a lightning web over the lode and between the turrets, redrawn every 90 ms. */
export function drawStormCage(g: CanvasRenderingContext2D, s: Scene, time: number): void {
  const look = ULT_LOOK.tesla;
  const step = Math.floor(time / 0.09);
  const ring = (u: number, r: number): Pt => {
    const a = u * Math.PI * 2;
    return { x: s.c.x + Math.cos(a) * r * s.rx, y: s.c.y + Math.sin(a) * r * s.ry };
  };
  const bolt = (a: Pt, b: Pt, k: number) => {
    let prev = a;
    const segs = 5;
    const nx = -(b.y - a.y);
    const ny = b.x - a.x;
    const nl = Math.hypot(nx, ny) || 1;
    for (let j = 1; j <= segs; j++) {
      const f = j / segs;
      const off = j === segs ? 0 : (hash(step * 13 + k * 7 + j) - 0.5) * 10;
      const p = { x: lerp(a.x, b.x, f) + (nx / nl) * off, y: lerp(a.y, b.y, f) + (ny / nl) * off };
      g.fillStyle = look.color;
      pline(g, prev, p, 2);
      g.fillStyle = look.hot;
      pline(g, prev, p, 1);
      prev = p;
    }
  };
  for (let k = 0; k < 4; k++)
    bolt(s.c, ring(hash(step * 5 + k), 0.35 + 0.35 * hash(step + k * 11)), k);
  for (let k = 0; k < 4; k++) {
    const u = hash(step * 9 + k * 3);
    bolt(ring(u, 0.55), ring(u + 0.12 + 0.1 * hash(step + k), 0.6), k + 10);
  }
}

/** Gold Rush: molten blobs rising off the bottom edge. */
export function drawGoldRush(g: CanvasRenderingContext2D, s: Scene, time: number): void {
  for (let i = 0; i < 12; i++) {
    const ph = (time * 0.5 + i * 0.083) % 1;
    const x = hash(i * 3.7) * s.w;
    const y = s.h - ph * 40;
    g.globalAlpha = 1 - ph;
    g.fillStyle = i % 3 ? ULT_LOOK.smelter.color : ULT_LOOK.smelter.hot;
    px(g, x, y, i % 2 ? 2 : 3);
  }
  g.globalAlpha = 1;
}

// --- One-shot moments --------------------------------------------------------

/** Crack lines for Starfall, fixed per seed. */
function crack(g: CanvasRenderingContext2D, s: Scene, seed: number, k: number): void {
  for (let b = 0; b < 7; b++) {
    let a = (b / 7) * Math.PI * 2 + hash(seed + b) * 0.6;
    let p = { ...s.c };
    const len = 10 + hash(seed * 3 + b) * 22;
    const segs = 5;
    for (let j = 0; j < segs; j++) {
      a += (hash(seed + b * 9 + j) - 0.5) * 0.9;
      const q = { x: p.x + (Math.cos(a) * len) / segs, y: p.y + (Math.sin(a) * len) / segs };
      g.fillStyle = '#0a0612';
      pline(g, p, q, 2, 0, Math.min(1, k * 3));
      g.fillStyle = '#fff7d6';
      pline(g, { x: p.x + 1, y: p.y }, { x: q.x + 1, y: q.y }, 1, 0, Math.min(1, k * 3));
      p = q;
    }
  }
}

/** Draw a one-shot moment at local time t (s from the fire). */
export function drawMoment(g: CanvasRenderingContext2D, s: Scene, m: MomentDraw, t: number): void {
  const look = ULT_LOOK[m.type];
  const hit = ULT_HIT_S[m.type];
  if (t < WINDUP_S) windup(g, m, t);
  const h = t - hit;
  switch (m.type) {
    case 'gatling': {
      if (h < 0) break;
      flare(g, m.from, h, 0.5, look.color, look.hot, 14);
      // White-hot barrels: a blazing core at the slot for the opening beat.
      g.fillStyle = look.hot;
      const s2 = 3 + Math.round(2 * Math.sin(t * 40));
      px(g, m.from.x - s2 / 2, m.from.y - s2 / 2, s2);
      // Opening stream straight into the lode.
      for (let i = 0; i < 4; i++) {
        const ph = (h * 3 + i * 0.25) % 1;
        g.fillStyle = look.hot;
        pline(g, m.from, s.c, 1, Math.max(0, ph - 0.2), ph);
      }
      break;
    }
    case 'railgun': {
      if (t >= WINDUP_S && h < 0) {
        // Charge: a flickering aim line and blue sparks pulled into the coils.
        const k = clamp01((t - WINDUP_S) / (hit - WINDUP_S));
        g.fillStyle = look.color;
        if (Math.floor(t * 30) % 2) pline(g, m.from, s.c, 1);
        for (let i = 0; i < 12; i++) {
          const a = i * 0.52 + t * 9;
          const r = (1 - ((k * 3 + i * 0.08) % 1)) * 22;
          px(g, m.from.x + Math.cos(a) * r, m.from.y + Math.sin(a) * r, 1);
        }
        g.fillStyle = look.hot;
        px(g, m.from.x - 2, m.from.y - 2, 3 + Math.round(3 * k));
      }
      if (h >= 0 && h < 0.6) {
        // Full-height beam through the lode, thinning out.
        const k = h / 0.6;
        const w = Math.max(1, Math.round(14 * (1 - k)));
        g.fillStyle = look.color;
        g.fillRect(Math.round(s.c.x - w / 2 - 2), 0, w + 4, s.h);
        g.fillStyle = look.hot;
        g.fillRect(Math.round(s.c.x - w / 2), 0, w, s.h);
        g.fillStyle = look.hot;
        pline(g, m.from, s.c, Math.max(1, Math.round(4 * (1 - k))));
      }
      // Chain shatters: a shard ring per lode, stepping up the beam.
      const n = Math.min(PIERCE_MAX, Math.max(1, m.lodes));
      for (let i = 0; i < n; i++) {
        const a = h - 0.1 - i * PIERCE_STEP_S;
        if (a < 0 || a > 0.45) continue;
        const k = a / 0.45;
        const y = s.c.y - i * 4;
        g.globalAlpha = 1 - k;
        g.fillStyle = i % 2 ? look.color : '#ffffff';
        for (let j = 0; j < 10; j++) {
          const ang = (j / 10) * Math.PI * 2 + i;
          const r = 4 + 26 * k;
          px(g, s.c.x + Math.cos(ang) * r, y + Math.sin(ang) * r * 0.8, 2);
        }
        g.globalAlpha = 1;
      }
      break;
    }
    case 'orbital': {
      const lock = clamp01((t - WINDUP_S) / 0.7);
      if (t >= WINDUP_S && h < 0.15) {
        // Reticle: four brackets close on the lode and spin a quarter turn.
        const r = lerp(34, 9, lock);
        const rot = lock * Math.PI * 0.5;
        g.fillStyle = Math.floor(t * 12) % 2 || lock >= 1 ? look.color : look.hot;
        for (let q = 0; q < 4; q++) {
          const a = rot + (q * Math.PI) / 2 + Math.PI / 4;
          const cx = s.c.x + Math.cos(a) * r;
          const cy = s.c.y + Math.sin(a) * r;
          const ax = Math.cos(a + Math.PI * 0.75) * 6;
          const ay = Math.sin(a + Math.PI * 0.75) * 6;
          const bx = Math.cos(a - Math.PI * 0.75) * 6;
          const by = Math.sin(a - Math.PI * 0.75) * 6;
          pline(g, { x: cx, y: cy }, { x: cx + ax, y: cy + ay }, 1);
          pline(g, { x: cx, y: cy }, { x: cx + bx, y: cy + by }, 1);
        }
        pline(g, { x: s.c.x - 3, y: s.c.y }, { x: s.c.x + 3, y: s.c.y }, 1);
        pline(g, { x: s.c.x, y: s.c.y - 3 }, { x: s.c.x, y: s.c.y + 3 }, 1);
      }
      const fall = (t - (hit - 0.3)) / 0.3;
      if (fall >= 0 && fall < 1) {
        // The meteor column slams down from the top of the screen.
        const y = lerp(-12, s.c.y, fall * fall);
        g.fillStyle = look.deep;
        g.fillRect(Math.round(s.c.x - 6), 0, 12, Math.round(y));
        g.fillStyle = look.color;
        g.fillRect(Math.round(s.c.x - 4), 0, 8, Math.round(y));
        g.fillStyle = look.hot;
        g.fillRect(Math.round(s.c.x - 2), 0, 4, Math.round(y));
        px(g, s.c.x - 5, y - 5, 10);
        for (let i = 0; i < 8; i++)
          px(g, s.c.x + (hash(i + t * 50) - 0.5) * 18, y - hash(i * 7) * 30, 1);
      }
      if (h >= 0 && h < 0.35) {
        // The pillar lingers a beat after the slam.
        const k = h / 0.35;
        const w = Math.max(1, Math.round(16 * (1 - k)));
        g.globalAlpha = 1 - k;
        g.fillStyle = look.hot;
        g.fillRect(Math.round(s.c.x - w / 2), 0, w, Math.round(s.c.y));
        g.globalAlpha = 1;
      }
      if (h >= 0) {
        const k = clamp01((h - 0.9) / 0.6);
        g.globalAlpha = 1 - k;
        crack(g, s, m.seed, h);
        g.globalAlpha = 1;
      }
      break;
    }
    case 'smelter': {
      if (h < 0) break;
      flare(g, m.from, h, 0.6, look.color, look.hot, 16);
      // Ingots arc from the furnace into the lode.
      for (let i = 0; i < 6; i++) {
        const k = clamp01((h - i * 0.07) / 0.5);
        if (k <= 0 || k >= 1) continue;
        const x = lerp(m.from.x, s.c.x, k);
        const y = lerp(m.from.y, s.c.y, k) - Math.sin(k * Math.PI) * 18;
        g.fillStyle = look.deep;
        g.fillRect(Math.round(x - 2), Math.round(y), 5, 2);
        g.fillStyle = look.color;
        g.fillRect(Math.round(x - 2), Math.round(y - 1), 4, 2);
      }
      break;
    }
    case 'beacon': {
      if (h < 0) break;
      // Spire flare: a pillar of light up from the slot.
      const k = clamp01(h / 0.8);
      g.globalAlpha = 1 - k;
      g.fillStyle = look.color;
      g.fillRect(Math.round(m.from.x - 3), 0, 6, Math.round(m.from.y));
      g.fillStyle = look.hot;
      g.fillRect(Math.round(m.from.x - 1), 0, 2, Math.round(m.from.y));
      g.globalAlpha = 1;
      // Light lines race around the ring twice.
      const race = clamp01(h / 1.2);
      if (race < 1) {
        for (let c = 0; c < 3; c++) {
          const head = m.angle + race * Math.PI * 4 + (c * Math.PI * 2) / 3;
          for (let j = 0; j < 14; j++) {
            const a = head - j * 0.06;
            g.fillStyle = j < 3 ? look.hot : look.color;
            g.globalAlpha = 1 - j / 14;
            px(g, s.c.x + Math.cos(a) * s.rx - 1, s.c.y + Math.sin(a) * s.ry - 1, 2);
          }
        }
        g.globalAlpha = 1;
      }
      break;
    }
    case 'tesla': {
      if (h < 0) break;
      // Opening strike from the coil to the lode.
      if (h < 0.3) {
        g.fillStyle = look.hot;
        let p = m.from;
        for (let j = 1; j <= 6; j++) {
          const f = j / 6;
          const q = {
            x: lerp(m.from.x, s.c.x, f) + (j < 6 ? (hash(j + Math.floor(h * 30)) - 0.5) * 12 : 0),
            y:
              lerp(m.from.y, s.c.y, f) +
              (j < 6 ? (hash(j * 3 + Math.floor(h * 30)) - 0.5) * 12 : 0),
          };
          pline(g, p, q, 2);
          p = q;
        }
      }
      flare(g, s.c, h, 0.5, look.color, look.hot, 18);
      break;
    }
  }
}
