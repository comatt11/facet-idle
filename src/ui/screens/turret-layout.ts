/**
 * Where every turret stands. Pure: no DOM. Turrets fill concentric ellipses
 * around the gem, inner ring first; when they no longer fit, the whole battery
 * steps down to a smaller pixel size so every turret stays on screen.
 */
import {
  BARREL,
  BARREL_MUZZLE_X,
  BARREL_PIVOT,
  BASE,
  BASE_PIVOT,
  spriteSize,
} from './turret-sprite';

/** Stage the turrets are drawn in (CSS px), gem at its centre. */
export const STAGE = { w: 340, h: 280 } as const;
/** Innermost ring: clears the 136 px trillion gem. */
const INNER = { rx: 96, ry: 84 } as const;
/** Bolts stop this far from the gem centre: on its face. */
const HIT_RADIUS = 30;
/** Screen px per sprite pixel, largest first. */
export const PIXEL_STEPS = [2, 1.5, 1, 0.75, 0.5] as const;

export const BASE_SIZE = spriteSize(BASE);
export const BARREL_SIZE = spriteSize(BARREL);

export interface TurretPlace {
  /** Base centre, relative to the gem centre. */
  x: number;
  y: number;
  /** Barrel pivot, relative to the gem centre. */
  px: number;
  py: number;
  /** Unit vector from the pivot toward the gem. */
  dx: number;
  dy: number;
  /** Aim angle (rad). */
  aim: number;
  /** Bolt start and end distances from the pivot along (dx, dy). */
  muzzle: number;
  hit: number;
}

export interface TurretLayout {
  pixel: number;
  rings: number;
  places: TurretPlace[];
}

/** Ramanujan's ellipse perimeter. */
const perimeter = (a: number, b: number): number =>
  Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function ringsFor(pixel: number): { rx: number; ry: number; cap: number }[] {
  const spacing = (BASE_SIZE.w + 1) * pixel;
  const step = (BASE_SIZE.h + 1) * pixel;
  const maxRx = STAGE.w / 2 - (BASE_SIZE.w * pixel) / 2;
  const maxRy = STAGE.h / 2 - (BASE_SIZE.h * pixel) / 2;
  const rings: { rx: number; ry: number; cap: number }[] = [];
  for (let k = 0; ; k++) {
    const rx = INNER.rx + k * step;
    const ry = INNER.ry + k * step;
    if (rx > maxRx || ry > maxRy) break;
    rings.push({ rx, ry, cap: Math.max(1, Math.floor(perimeter(rx, ry) / spacing)) });
  }
  return rings;
}

const RINGS = PIXEL_STEPS.map((p) => ({ pixel: p, rings: ringsFor(p) }));

/** Turrets that fit at each pixel size. */
export const capacityAt = (pixel: number): number =>
  (RINGS.find((r) => r.pixel === pixel)?.rings ?? []).reduce((n, r) => n + r.cap, 0);

function place(x: number, y: number, pixel: number): TurretPlace {
  const px = x + (BASE_PIVOT.x + 0.5 - BASE_SIZE.w / 2) * pixel;
  const py = y + (BASE_PIVOT.y + 0.5 - BASE_SIZE.h / 2) * pixel;
  const dist = Math.hypot(px, py) || 1;
  const dx = -px / dist;
  const dy = -py / dist;
  const muzzle = (BARREL_MUZZLE_X - BARREL_PIVOT.x) * pixel;
  return {
    x,
    y,
    px,
    py,
    dx,
    dy,
    aim: Math.atan2(dy, dx),
    muzzle,
    hit: Math.max(muzzle + 6, dist - HIT_RADIUS),
  };
}

/** Lay out `count` turrets. Every turret gets a place; none are dropped. */
export function layoutTurrets(count: number): TurretLayout {
  const n = Math.max(0, Math.floor(count));
  const smallest = RINGS[RINGS.length - 1]!;
  const fit = RINGS.find((r) => r.rings.reduce((s, x) => s + x.cap, 0) >= n) ?? smallest;
  const places: TurretPlace[] = [];
  let left = n;
  const rings = fit.rings;
  const total = rings.reduce((s, r) => s + r.cap, 0);
  rings.forEach((r, k) => {
    if (left <= 0) return;
    // Past capacity (thousands of turrets) the rings share the overflow proportionally.
    const take = n > total ? Math.ceil((n * r.cap) / total) : Math.min(left, r.cap);
    const m = Math.min(left, take);
    left -= m;
    // Start on the left of the gem; alternate rings offset by half a slot.
    const offset = Math.PI + (k % 2 ? Math.PI / Math.max(1, m) : 0);
    for (let j = 0; j < m; j++) {
      const a = offset + (j / m) * Math.PI * 2;
      places.push(place(Math.cos(a) * r.rx, Math.sin(a) * r.ry, fit.pixel));
    }
  });
  return { pixel: fit.pixel, rings: rings.length, places };
}
