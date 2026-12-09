/**
 * Cut geometry for the SVG gem generator. Pure: no DOM.
 *
 * Every cut is an outline polygon in a 100x100 box. Facets are derived from
 * the outline so the eight cuts share one renderer:
 * - "brilliant" cuts build three rings (girdle, crown, table) with the crown
 *   ring offset by half a step, which gives kite and triangle facets.
 * - "step" cuts (emerald) build concentric rings with aligned vertices, which
 *   gives the long rectangular facets of a step cut.
 */
import type { Cut } from '@facet/content';

export type Point = readonly [number, number];
export type Polygon = readonly Point[];

export interface Facet {
  points: Polygon;
  /** -1 (shadow) .. 1 (highlight). Lighting from the top left. */
  shade: number;
  /** 0 = girdle facets, 1 = crown, 2 = table. */
  ring: number;
}

export interface CutGeometry {
  outline: Polygon;
  table: Polygon;
  facets: readonly Facet[];
  centroid: Point;
}

type Style = 'brilliant' | 'step';

const C = 50;

function ring(n: number, rx: number, ry: number, rot = 0): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    pts.push([C + rx * Math.sin(a), C - ry * Math.cos(a)]);
  }
  return pts;
}

function superellipse(n: number, r: number, k: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    pts.push([
      C + r * Math.sign(cs) * Math.pow(Math.abs(cs), k),
      C + r * Math.sign(sn) * Math.pow(Math.abs(sn), k),
    ]);
  }
  return pts;
}

/** Three corners with bowed sides. */
function trillion(): Point[] {
  const corners: Point[] = [
    [50, 5],
    [93, 80],
    [7, 80],
  ];
  const pts: Point[] = [];
  const bulge = -7;
  for (let i = 0; i < 3; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 3]!;
    const nx = -(b[1] - a[1]);
    const ny = b[0] - a[0];
    const len = Math.hypot(nx, ny);
    for (let s = 0; s < 4; s++) {
      const t = s / 4;
      const w = Math.sin(t * Math.PI) * bulge;
      pts.push([
        a[0] + (b[0] - a[0]) * t + (nx / len) * w,
        a[1] + (b[1] - a[1]) * t + (ny / len) * w,
      ]);
    }
  }
  return pts;
}

const OUTLINES: Readonly<Record<Cut, { points: Polygon; style: Style }>> = {
  round: { points: ring(16, 46, 46), style: 'brilliant' },
  oval: { points: ring(16, 35, 47), style: 'brilliant' },
  pear: {
    points: [
      [50, 3],
      [61, 20],
      [72, 38],
      [78, 56],
      [74, 76],
      [62, 92],
      [50, 97],
      [38, 92],
      [26, 76],
      [22, 56],
      [28, 38],
      [39, 20],
    ],
    style: 'brilliant',
  },
  marquise: {
    points: [
      [50, 2],
      [65, 15],
      [76, 34],
      [79, 50],
      [76, 66],
      [65, 85],
      [50, 98],
      [35, 85],
      [24, 66],
      [21, 50],
      [24, 34],
      [35, 15],
    ],
    style: 'brilliant',
  },
  emerald: {
    points: [
      [33, 5],
      [67, 5],
      [84, 20],
      [84, 80],
      [67, 95],
      [33, 95],
      [16, 80],
      [16, 20],
    ],
    style: 'step',
  },
  cushion: { points: superellipse(16, 46, 0.62), style: 'brilliant' },
  trillion: { points: trillion(), style: 'brilliant' },
  heart: {
    points: [
      [50, 26],
      [60, 11],
      [72, 6],
      [84, 12],
      [92, 27],
      [89, 46],
      [78, 64],
      [64, 80],
      [50, 95],
      [36, 80],
      [22, 64],
      [11, 46],
      [8, 27],
      [16, 12],
      [28, 6],
      [40, 11],
    ],
    style: 'brilliant',
  },
};

function centroidOf(poly: Polygon): Point {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const cross = p[0] * q[1] - q[0] * p[1];
    a += cross;
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

function scaleTo(poly: Polygon, c: Point, k: number): Point[] {
  return poly.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);
}

function midpoints(poly: Polygon): Point[] {
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  });
}

const LIGHT: Point = [-0.55, -0.83];

function shadeOf(points: Polygon, c: Point, ringIndex: number, i: number): number {
  const m = centroidOf(points);
  const dx = m[0] - c[0];
  const dy = m[1] - c[1];
  const len = Math.hypot(dx, dy) || 1;
  const dot = (dx / len) * LIGHT[0] + (dy / len) * LIGHT[1];
  // Outer facets catch more light contrast; alternate neighbours so edges read.
  const contrast = ringIndex === 0 ? 1 : 0.7;
  const jitter = i % 2 === 0 ? 0.18 : -0.18;
  return Math.max(-1, Math.min(1, dot * contrast + jitter));
}

const cache = new Map<Cut, CutGeometry>();

export function cutGeometry(cut: Cut): CutGeometry {
  const hit = cache.get(cut);
  if (hit) return hit;
  const { points: outline, style } = OUTLINES[cut];
  const c = centroidOf(outline);
  const facets: Facet[] = [];
  let table: Polygon;
  const n = outline.length;

  if (style === 'step') {
    const rings = [outline, scaleTo(outline, c, 0.8), scaleTo(outline, c, 0.62)];
    table = scaleTo(outline, c, 0.44);
    rings.push(table);
    for (let r = 0; r < rings.length - 1; r++) {
      const a = rings[r]!;
      const b = rings[r + 1]!;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const pts: Polygon = [a[i]!, a[j]!, b[j]!, b[i]!];
        facets.push({
          points: pts,
          shade: shadeOf(pts, c, Math.min(r, 1), i),
          ring: Math.min(r, 1),
        });
      }
    }
  } else {
    const crown = scaleTo(midpoints(outline), c, 0.74);
    table = scaleTo(outline, c, 0.42);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const h = (i + n - 1) % n;
      // Girdle ring: triangle fan between outline edge and crown vertex.
      const t1: Polygon = [outline[i]!, outline[j]!, crown[i]!];
      facets.push({ points: t1, shade: shadeOf(t1, c, 0, i), ring: 0 });
      const t2: Polygon = [outline[i]!, crown[i]!, crown[h]!];
      facets.push({ points: t2, shade: shadeOf(t2, c, 0, i + 1), ring: 0 });
      // Crown ring: kites between crown edge and table.
      const k1: Polygon = [crown[h]!, crown[i]!, table[i]!];
      facets.push({ points: k1, shade: shadeOf(k1, c, 1, i), ring: 1 });
      const k2: Polygon = [crown[i]!, table[j]!, table[i]!];
      facets.push({ points: k2, shade: shadeOf(k2, c, 1, i + 1), ring: 1 });
    }
  }
  const geom: CutGeometry = { outline, table, facets, centroid: c };
  cache.set(cut, geom);
  return geom;
}

export function toPoints(poly: Polygon): string {
  return poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}
