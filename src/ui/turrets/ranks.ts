/**
 * Seam ranks (T4 owns): six plating palettes that repeat with one, two and
 * three chevron pips: 18 ranks. rank = Derived.battery.rank (Seams struck this
 * run). Rank 0 is the starting battery, pixel for pixel. Ranks past 18 keep
 * the top look.
 *
 * Platings, in order: steel (the starting blue), bronze, silver, cobalt,
 * violet, gold. Later platings also change the silhouette so a rank reads at
 * the smallest pixel size: silver adds side fins, cobalt lights the crest,
 * gold does both and adds a lit core.
 */
import { BARREL, BARREL_TWIN, BASE, PALETTE } from './sprites';

export const RANK_COUNT = 18;
export const PLATING_COUNT = 6;
export const MAX_PIPS = 3;

export interface RankStyle {
  /** Plating palette index 0..5. */
  plating: number;
  /** Chevron pips 0..3 (0 below the first Seam). */
  pips: number;
}

export function rankStyle(rank: number): RankStyle {
  const r = Math.min(RANK_COUNT, Math.max(0, Math.floor(Number.isFinite(rank) ? rank : 0)));
  if (r === 0) return { plating: 0, pips: 0 };
  return { plating: Math.floor((r - 1) / MAX_PIPS), pips: ((r - 1) % MAX_PIPS) + 1 };
}

export interface Plating {
  /** Display name for sheets and tooltips (not a game noun). */
  name: string;
  /** Head metal and its shade (G, g). */
  head: [string, string];
  /** Body plate and its shade (B, b). */
  body: [string, string];
  /** Trim: hazard stripes at rank 0, chevron pips, crest (Y). */
  trim: string;
  /** Pip highlight (W). */
  shine: string;
}

export const PLATINGS: readonly Plating[] = [
  {
    name: 'Steel',
    head: ['#d5dcea', '#7f8aa3'],
    body: ['#3d7bff', '#2c4fb8'],
    trim: '#ffc83d',
    shine: '#fff2b8',
  },
  {
    name: 'Bronze',
    head: ['#f3cfa0', '#a8703f'],
    body: ['#c0702f', '#7f421d'],
    trim: '#ffe08a',
    shine: '#fffbe6',
  },
  {
    name: 'Silver',
    head: ['#f6f8fc', '#9aa6b8'],
    body: ['#b9c4d6', '#6f7b90'],
    trim: '#4fe3ff',
    shine: '#e6fcff',
  },
  {
    name: 'Cobalt',
    head: ['#bcd6ff', '#5b74b5'],
    body: ['#2348c8', '#142a7c'],
    trim: '#7dfcff',
    shine: '#ffffff',
  },
  {
    name: 'Violet',
    head: ['#ead9ff', '#8c6bc4'],
    body: ['#7434dc', '#46199a'],
    trim: '#ff8af2',
    shine: '#ffe6fb',
  },
  {
    name: 'Gold',
    head: ['#fff4c8', '#d19a2a'],
    body: ['#f2b822', '#a2650c'],
    trim: '#ffffff',
    shine: '#fff8dc',
  },
];

/** Pip columns (left edge, each pip 2x2 on body rows 7-8) for 1, 2 and 3 pips. */
const PIP_COLS: readonly (readonly number[])[] = [[], [6], [4, 8], [3, 6, 9]];

const setPx = (rows: string[], x: number, y: number, c: string) => {
  const row = rows[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  rows[y] = row.slice(0, x) + c + row.slice(x + 1);
};

/** Base sprite rows for a rank. Rank 0 is BASE unchanged. */
export function baseRows(rank: number): readonly string[] {
  const { plating, pips } = rankStyle(rank);
  if (pips === 0) return BASE;
  const rows = BASE.slice();
  // Clear the hazard stripes to plain plate, then set the pips.
  for (const y of [7, 8]) rows[y] = rows[y]!.replace(/Y/g, 'B');
  for (const x of PIP_COLS[pips] ?? []) {
    setPx(rows, x, 7, 'W');
    setPx(rows, x + 1, 7, 'Y');
    setPx(rows, x, 8, 'Y');
    setPx(rows, x + 1, 8, 'Y');
  }
  if (plating >= 2) {
    // Swept fins either side of the body, in head metal.
    for (const [x, y, c] of [
      [2, 6, 'K'],
      [1, 7, 'K'],
      [2, 7, 'G'],
      [0, 8, 'K'],
      [1, 8, 'G'],
      [2, 8, 'g'],
      [0, 9, 'K'],
    ] as const) {
      setPx(rows, x, y, c);
      setPx(rows, 13 - x, y, c === 'G' ? 'g' : c);
    }
  }
  if (plating >= 3) {
    // Lit crest along the head top.
    for (let x = 5; x <= 8; x++) setPx(rows, x, 0, 'Y');
  }
  if (plating >= 5) {
    // Gold: a lit core and shine across the head.
    setPx(rows, 6, 2, 'W');
    setPx(rows, 7, 2, 'W');
    setPx(rows, 4, 1, 'W');
  }
  return rows;
}

/** Palette for a plating: overrides metal, plate, trim and shine. */
export function platingPalette(plating: number): Record<string, string> {
  const p = PLATINGS[Math.min(PLATING_COUNT - 1, Math.max(0, plating))]!;
  return {
    ...PALETTE,
    G: p.head[0],
    g: p.head[1],
    B: p.body[0],
    b: p.body[1],
    Y: p.trim,
    W: p.shine,
  };
}

/** Base sprite palette for a rank. Rank 0 is PALETTE unchanged. */
export const basePalette = (rank: number): Record<string, string> =>
  rank <= 0 ? { ...PALETTE } : platingPalette(rankStyle(rank).plating);

/** Heat steps drawn on the barrel: 0 cool, 3 white-hot. */
export const HEAT_STEPS = 3;
export const heatStep = (heat: number): number =>
  heat > 0 ? Math.min(HEAT_STEPS, Math.ceil(Math.min(1, heat) * HEAT_STEPS - 1e-9)) : 0;

/** Barrel metal (light, shade) per band from the muzzle, at each heat step. */
const HEAT_BANDS: readonly (readonly [string, string])[][] = [
  [],
  [['#ff9a6b', '#b8452f']],
  [
    ['#ffd27a', '#ff7a3a'],
    ['#ff9a6b', '#b8452f'],
  ],
  [
    ['#fff8e0', '#ffe08a'],
    ['#ffb04a', '#ff6a2a'],
    ['#ff9a6b', '#b8452f'],
  ],
];
/** Barrel columns per heat band, counted back from the muzzle. */
const HEAT_BAND_W = 2;

/**
 * Barrel rows and palette for a rank, barrel type and heat step: barrel metal
 * takes the plating's head colours, and the last few columns glow with heat.
 */
export function barrelSprite(
  rank: number,
  barrel: 'single' | 'twin',
  heat: number,
): { rows: readonly string[]; palette: Record<string, string> } {
  const src = barrel === 'twin' ? BARREL_TWIN : BARREL;
  const palette = basePalette(rank);
  const bands = HEAT_BANDS[heatStep(heat)] ?? [];
  if (!bands.length) return { rows: src, palette };
  // Band k paints light pixels as digit k+1 and shade pixels as digit k+4.
  bands.forEach(([hi, lo], k) => {
    palette[String(k + 1)] = hi;
    palette[String(k + 4)] = lo;
  });
  // Muzzle-side columns: G/P become band light, g becomes band shade.
  const w = src[0]!.length;
  const rows = src.map((row) =>
    [...row]
      .map((c, x) => {
        const band = Math.floor((w - 2 - x) / HEAT_BAND_W);
        if (band < 0 || band >= bands.length) return c;
        if (c === 'G' || c === 'P') return String(band + 1);
        if (c === 'g') return String(band + 4);
        return c;
      })
      .join(''),
  );
  return { rows, palette };
}
