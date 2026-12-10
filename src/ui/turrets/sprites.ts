/**
 * Pixel-art turret: an upright base (14×12) and a barrel (12×6) drawn pointing
 * right, rotated toward the gem around its pivot. Sprites are character grids;
 * each compiles to one <path> per colour.
 */

export const PALETTE: Record<string, string> = {
  K: '#1a1428', // outline
  G: '#d5dcea', // metal
  g: '#7f8aa3', // metal shade
  B: '#3d7bff', // steel blue
  b: '#2c4fb8', // steel shade
  Y: '#ffc83d', // hazard stripe
  P: '#c79bff', // energy core
  R: '#564a72', // rock
  r: '#3a3150', // rock shade
};

export const BASE = [
  '....KKKKKK....',
  '...KgGGGGgK...',
  '..KgGGPPGGgK..',
  '..KgGPPPPGgK..',
  '..KggGGGGggK..',
  '...KKKKKKKK...',
  '...KbBBBBbK...',
  '..KbBYBBYBbK..',
  '..KbYBBYBBbK..',
  '.KKKKKKKKKKKK.',
  'rRRRRRRRRRRRRr',
  '.rrrrrrrrrrrr.',
];
/** Pivot of the barrel on the base (the core), in base pixels. */
export const BASE_PIVOT = { x: 7, y: 3 };

export const BARREL = ['..KKKKKKKK.', '.KgGGGGGGPK', 'KgGgggggGPK', '.KgggggggKK', '..KKKKKKKK.'];
/**
 * Twin Barrels: two bores in the same 11x5 box, at sprite rows 1 and 3, so
 * each bore sits TWIN_BORE_OFFSET sprite pixels either side of the aim line.
 */
export const BARREL_TWIN = [
  '..KKKKKKKKK',
  '.KgGGGGGGPK',
  'KgGgKKKKKKK',
  '.KgggggggPK',
  '..KKKKKKKKK',
];
/** Bores of the twin barrel sit this many sprite pixels either side of the aim line (x layout.pixel). */
export const TWIN_BORE_OFFSET = 1;
/** Pivot inside the barrel sprite, and the muzzle x, in barrel pixels. */
export const BARREL_PIVOT = { x: 2, y: 2 };
export const BARREL_MUZZLE_X = 11;

export const spriteSize = (rows: readonly string[]) => ({
  w: rows[0]?.length ?? 0,
  h: rows.length,
});

/** One path per colour: each pixel run on a row becomes `M x y h n v1 h-n z`. */
export function toPaths(
  rows: readonly string[],
  palette: Readonly<Record<string, string>> = PALETTE,
): { fill: string; d: string }[] {
  const byColor = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x] ?? '.';
      let n = 1;
      while (row[x + n] === c) n++;
      if (c !== '.' && palette[c]) {
        byColor.set(c, `${byColor.get(c) ?? ''}M${x} ${y}h${n}v1h-${n}z`);
      }
      x += n;
    }
  });
  return [...byColor].map(([c, d]) => ({ fill: palette[c] ?? '#000', d }));
}

/** Rasterise a sprite at 1 canvas px per sprite pixel (scale up with smoothing off). */
export function spriteCanvas(
  rows: readonly string[],
  palette: Readonly<Record<string, string>> = PALETTE,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const { w, h } = spriteSize(rows);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x] ?? '.'];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return c;
}
