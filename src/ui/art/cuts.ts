/**
 * Cut geometry for the SVG gem generator. Pure: no DOM.
 *
 * Style target: chunky low-poly collectible gems from classic 3D platformers.
 * Every cut is an outline polygon in a 100x100 box. Facets are derived from
 * the outline: an outer bevel band of quads, then a pyramid of triangles
 * rising to an apex offset toward the light. Shading is posterised.
 */
import type { Cut } from '@facet/content';

export type Point = readonly [number, number];
export type Polygon = readonly Point[];

export interface Facet {
  points: Polygon;
  /** -1 (shadow) .. 1 (highlight). Lighting from the top left. */
  shade: number;
  /** 0 = outer bevel band, 1 = inner pyramid (the bright core). */
  ring: number;
}

export interface CutGeometry {
  outline: Polygon;
  /** Inner ring where the bevel band meets the pyramid. */
  table: Polygon;
  /** Peak of the pyramid, offset toward the light so the gem reads as raised. */
  apex: Point;
  facets: readonly Facet[];
  centroid: Point;
}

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

const OUTLINES: Readonly<Record<Cut, { points: Polygon }>> = {
  round: { points: ring(16, 46, 46) },
  oval: { points: ring(16, 35, 47) },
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
  },
  cushion: { points: superellipse(16, 46, 0.62) },
  trillion: { points: trillion() },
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
  },
  // Elemental Realms (E0 placeholders; E4 draws the real droplet, spire and ingot cuts).
  droplet: {
    points: [
      [50, 3],
      [60, 22],
      [72, 42],
      [78, 62],
      [72, 82],
      [50, 96],
      [28, 82],
      [22, 62],
      [28, 42],
      [40, 22],
    ],
  },
  spire: {
    points: [
      [50, 2],
      [66, 24],
      [70, 60],
      [60, 92],
      [50, 96],
      [40, 92],
      [30, 60],
      [34, 24],
    ],
  },
  ingot: {
    points: [
      [26, 22],
      [74, 22],
      [90, 40],
      [90, 70],
      [80, 80],
      [20, 80],
      [10, 70],
      [10, 40],
    ],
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

const LIGHT: Point = [-0.6, -0.8];

/**
 * Posterised lighting: chunky low-poly gems read best with a few hard tones,
 * not a smooth ramp. Faces facing the light snap to bright, away to dark.
 */
function shadeOf(points: Polygon, c: Point, ringIndex: number, i: number): number {
  const m = centroidOf(points);
  const dx = m[0] - c[0];
  const dy = m[1] - c[1];
  const len = Math.hypot(dx, dy) || 1;
  const dot = (dx / len) * LIGHT[0] + (dy / len) * LIGHT[1];
  const steps = [-0.85, -0.45, -0.1, 0.35, 0.8];
  // Alternate neighbours by one step so every face reads as its own plane.
  const t = Math.round(((dot + 1) / 2) * (steps.length - 1)) + (i % 2 === 0 ? 0 : -1);
  const v = steps[Math.max(0, Math.min(steps.length - 1, t))]!;
  // The inner pyramid is the lit core: softer shadows.
  return ringIndex === 1 ? Math.max(v, -0.5) : v;
}

const cache = new Map<Cut, CutGeometry>();

export function cutGeometry(cut: Cut): CutGeometry {
  const hit = cache.get(cut);
  if (hit) return hit;
  const { points: outline } = OUTLINES[cut];
  const c = centroidOf(outline);
  const facets: Facet[] = [];
  const n = outline.length;
  const apex: Point = [c[0] - 4, c[1] - 5];
  // Bevel ring: pulled toward the apex so the top-left band is thin and the
  // bottom-right band is wide, which fakes a raised, tilted stone.
  const table: Point[] = outline.map(([x, y]) => [
    apex[0] + (x - c[0]) * 0.62,
    apex[1] + (y - c[1]) * 0.62,
  ]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const band: Polygon = [outline[i]!, outline[j]!, table[j]!, table[i]!];
    facets.push({ points: band, shade: shadeOf(band, c, 0, i), ring: 0 });
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const tri: Polygon = [table[i]!, table[j]!, apex];
    facets.push({ points: tri, shade: shadeOf(tri, apex, 1, i + 1), ring: 1 });
  }
  const geom: CutGeometry = { outline, table, apex, facets, centroid: c };
  cache.set(cut, geom);
  return geom;
}

export function toPoints(poly: Polygon): string {
  return poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}
