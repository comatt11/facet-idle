/**
 * Hardpoint plinths and Mark gems (visual pass). Pure: no DOM.
 *
 * A manned hardpoint stands on a plinth built for its type instead of the
 * shared grey plate, so the six read apart from the base up:
 * Lancer = hazard-striped gun pad, Gatling = brass ammo crate, Mortar =
 * sandbag ring, Prospector = survey pad with a ruler edge, Resonator = coil
 * stack, Prism Lance = rock outcrop with crystals breaking through.
 *
 * Armory Marks build on the plinth, cumulatively: running lights at II,
 * armoured side skirts at III, lit conduits at IV, gold trim at V. A faceted
 * gem in the type's colour sits on the front face from Mark II and grows with
 * each Mark (chip, cut, bright cut, gold-set). Same pixel grid as the turret
 * sprites (3 screen px per sprite px).
 *
 * Grid letters: K outline, T/t top face light/shade, F/f front face and its
 * shade, plus the turret palette (A/a accent, L glow, G/g/d metal, R/r rock,
 * Y/y gold, W white).
 */
import type { EmplacementTypeId } from '@facet/content';
import type { Sprite, TypeLook } from './sprites';

/** Plinth grid: 20 wide (2-column margins hold the Mark III skirts), 14 tall. */
export const PLINTH = {
  w: 20,
  h: 14,
  /** Body columns. */
  x0: 2,
  x1: 17,
  /** Row whose top sits at the plate's top edge (plate centre y - 12). */
  lip: 8,
  /** Front face rows. */
  front0: 9,
  front1: 12,
} as const;

/** Screen px from the plate centre to the plinth's top-left (at 3x). */
export const plinthOrigin = (pixel: number) => ({
  dx: -(PLINTH.w * pixel) / 2,
  dy: -12,
});

const PLINTH_COLORS: Record<string, string> = {
  T: '#4a4270',
  t: '#352e55',
  F: '#2b2444',
  f: '#1f1932',
};

/** Painter for one type's front face: char at (x, row) inside the body, row in front0..front1. */
type FrontPainter = (x: number, row: number) => string;

const FRONT: Record<EmplacementTypeId, FrontPainter> = {
  // Diagonal hazard stripes, the bottom row in shade.
  lancer: (x, row) => {
    const on = (x + row) % 4 < 2;
    if (row === PLINTH.front1) return on ? 'a' : 'K';
    return on ? (row === PLINTH.front0 ? 'A' : 'a') : 'd';
  },
  // A row of brass shell casings in a dark crate.
  gatling: (x, row) => {
    if (row === PLINTH.front1) return 'f';
    if (x % 2 === 1) return 'd';
    return row === PLINTH.front0 ? 'Y' : 'y';
  },
  // Two courses of sandbags, offset by half a bag.
  mortar: (x, row) => {
    const course = row < PLINTH.front0 + 2 ? 0 : 1;
    const u = (x + course * 2) % 4;
    if (u === 0) return 'K';
    return (row - PLINTH.front0) % 2 === 0 ? 'a' : 'D';
  },
  // A survey ruler: accent band, tick marks, dark face.
  prospector: (x, row) => {
    if (row === PLINTH.front0) return 'A';
    if (row === PLINTH.front0 + 1) return x % 2 === 0 ? 'G' : 'F';
    if (row === PLINTH.front0 + 2) return x % 4 === 0 ? 'G' : 'F';
    return 'f';
  },
  // A coil stack: alternating bands, a highlight seam every third column.
  resonator: (x, row) => {
    const band = (row - PLINTH.front0) % 2 === 0;
    if (band && x % 3 === 0) return 'A';
    return band ? 'a' : 'D';
  },
  // Rock with crystals breaking through at both ends.
  'prism-lance': (x, row) => {
    const left = x >= 3 && x <= 5;
    const right = x >= 12 && x <= 14;
    if (left || right) {
      const k = left ? x - 3 : x - 12;
      if (row === PLINTH.front1) return 'a';
      return k === 0 ? 'L' : k === 1 ? 'A' : 'a';
    }
    return (x + row) % 5 === 0 ? 'r' : 'R';
  },
};

/** Extra pixels above the top face (crystal tips, sandbag lumps), as [x, row, char]. */
const CREST: Partial<Record<EmplacementTypeId, readonly [number, number, string][]>> = {
  'prism-lance': [
    [4, 5, 'K'],
    [4, 6, 'L'],
    [4, 7, 'A'],
    [3, 6, 'K'],
    [3, 7, 'L'],
    [5, 6, 'K'],
    [5, 7, 'a'],
    [13, 4, 'K'],
    [13, 5, 'L'],
    [13, 6, 'A'],
    [13, 7, 'A'],
    [12, 5, 'K'],
    [12, 6, 'L'],
    [14, 5, 'K'],
    [14, 6, 'a'],
    [14, 7, 'a'],
  ],
};

const MEMO = new Map<string, Sprite>();

/** The plinth for a type at an Armory Mark (1..5). */
export function plinthSprite(type: EmplacementTypeId, mark: number): Sprite {
  const m = Math.max(1, Math.min(5, Math.round(mark)));
  const key = `${type}:${m}`;
  const hit = MEMO.get(key);
  if (hit) return hit;
  const { w, h, x0, x1, lip, front0, front1 } = PLINTH;
  const g: string[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < w && y >= 0 && y < h) g[y]![x] = c;
  };
  // Top face (rows 0..lip-1): a rounded slab.
  for (let y = 0; y < lip; y++) {
    const inset = y === 0 ? 2 : y === 1 ? 1 : 0;
    for (let x = x0 + inset; x <= x1 - inset; x++) {
      const edge = x === x0 + inset || x === x1 - inset || y === 0;
      set(x, y, edge ? 'K' : y <= 2 ? 'T' : 't');
    }
  }
  // Lip.
  for (let x = x0; x <= x1; x++) set(x, lip, x === x0 || x === x1 ? 'K' : 'g');
  // Front face.
  const paint = FRONT[type];
  for (let y = front0; y <= front1; y++)
    for (let x = x0; x <= x1; x++) set(x, y, x === x0 || x === x1 ? 'K' : paint(x - x0 - 1, y));
  // Bottom outline.
  for (let x = x0 + 1; x < x1; x++) set(x, h - 1, 'K');
  for (const [x, y, c] of CREST[type] ?? []) set(x0 + x - 1, y, c);

  // Mark II: a dark setting for the gem, and running lights at both ends of the front face.
  if (m >= 2) {
    const gw = GEMS[m]![0]!.length + 2;
    const sx0 = w / 2 - gw / 2;
    for (let y = lip; y <= front1; y++)
      for (let x = sx0; x < sx0 + gw; x++)
        set(x, y, x === sx0 || x === sx0 + gw - 1 ? 'K' : y === lip ? 'g' : 'f');
    set(x0 + 2, front0 + 1, 'L');
    set(x1 - 2, front0 + 1, 'L');
    set(x0 + 2, front0 + 2, 'K');
    set(x1 - 2, front0 + 2, 'K');
  }
  // Mark III: armoured skirts on both sides.
  if (m >= 3) {
    for (let y = lip - 3; y < h - 1; y++) {
      const top = y === lip - 3;
      set(0, y, 'K');
      set(1, y, top ? 'K' : y === lip - 2 ? 'G' : y % 2 ? 'g' : 'd');
      set(w - 1, y, 'K');
      set(w - 2, y, top ? 'K' : y === lip - 2 ? 'G' : y % 2 ? 'g' : 'd');
    }
    set(1, h - 1, 'K');
    set(w - 2, h - 1, 'K');
  }
  // Mark IV: conduits run from the gem out to the lights.
  if (m >= 4) {
    for (let x = x0 + 3; x <= x1 - 3; x++) set(x, front1, 'L');
    if (m >= 3) {
      set(1, front0 + 1, 'L');
      set(w - 2, front0 + 1, 'L');
    }
  }
  // Mark V: gold lip and gold skirt caps.
  if (m >= 5) {
    for (let x = x0; x <= x1; x++) set(x, lip, x % 2 ? 'Y' : 'y');
    set(1, lip - 2, 'Y');
    set(w - 2, lip - 2, 'Y');
    for (let x = x0 + 1; x < x1; x++) set(x, h - 1, x % 3 ? 'y' : 'Y');
  }
  const s: Sprite = { rows: g.map((r) => r.join('')), pivot: { x: w / 2, y: lip } };
  MEMO.set(key, s);
  return s;
}

/** The Mark gem, low-poly cut in the type's colour. null below Mark II. */
const GEMS: Record<number, readonly string[]> = {
  2: ['.KKK.', 'KHAaK', '.KaK.'],
  3: ['.KKKKK.', 'KHHAAaK', '.KHAaK.', '..KaK..'],
  4: ['.KKKKK.', 'KWHAAaK', 'KHHAaaK', '.KAAaK.', '..KDK..'],
  5: ['.yKKKKKy.', 'YKWHAAaKY', 'KHHHAAaaK', 'yKHAAaaKy', '..KAaDK..', '...KDK...'],
};

export function markGemSprite(mark: number): Sprite | null {
  const m = Math.max(1, Math.min(5, Math.round(mark)));
  const rows = GEMS[m];
  if (!rows) return null;
  const w = rows[0]!.length;
  return { rows, pivot: { x: w / 2, y: rows.length } };
}

/** Gem placement in plinth pixels: bottom-centre on the front face. */
export const GEM_FOOT = { x: PLINTH.w / 2, y: PLINTH.front1 + 1 } as const;

/** Running light positions in plinth pixels (Mark II+). */
export const LIGHTS: readonly [number, number][] = [
  [PLINTH.x0 + 2, PLINTH.front0 + 1],
  [PLINTH.x1 - 2, PLINTH.front0 + 1],
];

const mix = (a: string, b: string, k: number): string => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  const c = (x: number, y: number) =>
    Math.round(x + (y - x) * k)
      .toString(16)
      .padStart(2, '0');
  return `#${c(r1!, r2!)}${c(g1!, g2!)}${c(b1!, b2!)}`;
};

/** Plinth + gem palette on top of a type's turret palette. */
export function plinthPalette(
  look: TypeLook,
  base: Record<string, string>,
): Record<string, string> {
  return {
    ...base,
    ...PLINTH_COLORS,
    H: mix(look.accent, '#ffffff', 0.55),
    D: mix(look.shade, '#000000', 0.35),
  };
}
