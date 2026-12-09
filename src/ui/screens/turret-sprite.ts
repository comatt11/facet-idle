/**
 * Pixel-art turret: an upright base (14×12) and a barrel (12×6) drawn pointing
 * right, rotated toward the gem around its pivot. Sprites are character grids;
 * each compiles to one <path> per colour.
 */

const PALETTE: Record<string, string> = {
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
/** Pivot inside the barrel sprite, and the muzzle x, in barrel pixels. */
export const BARREL_PIVOT = { x: 2, y: 2 };
export const BARREL_MUZZLE_X = 11;

export const spriteSize = (rows: readonly string[]) => ({
  w: rows[0]?.length ?? 0,
  h: rows.length,
});

/** One path per colour: each pixel run on a row becomes `M x y h n v1 h-n z`. */
export function toPaths(rows: readonly string[]): { fill: string; d: string }[] {
  const byColor = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x] ?? '.';
      let n = 1;
      while (row[x + n] === c) n++;
      if (c !== '.' && PALETTE[c]) {
        byColor.set(c, `${byColor.get(c) ?? ''}M${x} ${y}h${n}v1h-${n}z`);
      }
      x += n;
    }
  });
  return [...byColor].map(([c, d]) => ({ fill: PALETTE[c] ?? '#000', d }));
}

export const BASE_PATHS = toPaths(BASE);
export const BARREL_PATHS = toPaths(BARREL);
