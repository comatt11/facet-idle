/**
 * Hardpoint turret sprites (3x pixel scale on the Mine stage). Each type has
 * its own base and head so the six read apart by silhouette alone:
 * Lancer = twin-rail railgun, Gatling = triple-barrel drum, Mortar = squat
 * bunker with a fat tube lobbing upward, Prospector = tripod with a dish,
 * Resonator = tuning-fork pylon (no head: an orb floats between the prongs),
 * Prism Lance = crystal emitter.
 *
 * Grid letters: K outline, G/g metal light/shade, d dark metal, R/r rock,
 * A/a type accent and its shade, L accent glow. '.' is transparent.
 */
import type { EmplacementTypeId } from '@facet/content';

export interface Sprite {
  rows: readonly string[];
  /** Pivot in sprite pixels (base: where the head mounts; head: rotation point). */
  pivot: { x: number; y: number };
}

export interface TypeLook {
  base: Sprite;
  /** Drawn rotated toward the gem (pointing right at angle 0). null = no head. */
  head: Sprite | null;
  /** Head muzzle x in head pixels (shots leave here). */
  muzzleX: number;
  /** Aim mode: at the gem, lobbed upward (mortar), or fixed (pylon). */
  aim: 'gem' | 'lob' | 'none';
  accent: string;
  shade: string;
  glow: string;
  /** Short label for the strip and the picker. */
  short: string;
}

const SHARED: Record<string, string> = {
  K: '#1a1428',
  G: '#d5dcea',
  g: '#7f8aa3',
  d: '#3f3a58',
  R: '#564a72',
  r: '#3a3150',
};

// --- Bases (14 wide) --------------------------------------------------------

const PEDESTAL: Sprite = {
  rows: [
    '.....KKKK.....',
    '....KgGGgK....',
    '....KGLLGK....',
    '...KKgGGgKK...',
    '..KaAKggKAaK..',
    '.KaAAKddKAAaK.',
    '.KaAKKddKKAaK.',
    '..KKKddddKKK..',
    '.KKKKKKKKKKKK.',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 2.5 },
};

const BOX: Sprite = {
  rows: [
    '..KKKKKKKKKK..',
    '.KgGGGGGGGGgK.',
    '.KgGdLLLLdGgK.',
    '.KgGGGGGGGGgK.',
    'KKKKKKKKKKKKKK',
    'KAaKAaKAaKAaKK',
    'KaAKaAKaAKaAdK',
    'KKKKKKKKKKKKKK',
    '.KddddddddddK.',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 2.5 },
};

const BUNKER: Sprite = {
  rows: [
    '....KKKKKK....',
    '...KgGLLGgK...',
    '..KKKKKKKKKK..',
    '.KAaAaAaAaAaK.',
    'KAaKKKKKKKKaAK',
    'KaAKddddddKAaK',
    'KAaKKKKKKKKaAK',
    '.KKKKKKKKKKKK.',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 1.5 },
};

const TRIPOD: Sprite = {
  rows: [
    '.....KKKK.....',
    '....KgLLgK....',
    '....KGAAGK....',
    '.....KggK.....',
    '....KKddKK....',
    '...KaK..KaK...',
    '..KaK.KK.KaK..',
    '..KAK.KK.KAK..',
    '.KaK..Ka..KaK.',
    'KKK..KKKK..KKK',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 2 },
};

const PYLON: Sprite = {
  rows: [
    '..KK......KK..',
    '.KAaK....KaAK.',
    '.KLaK....KaLK.',
    '.KAaK....KaAK.',
    '.KAaK....KaAK.',
    '.KAaKK..KKaAK.',
    '..KAaaKKaaAK..',
    '...KKAAAAKK...',
    '.....KggK.....',
    '....KgGGgK....',
    '...KgGddGgK...',
    '..KKKKKKKKKK..',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  // The orb floats between the prongs.
  pivot: { x: 7, y: 3.5 },
};

const CRYSTAL: Sprite = {
  rows: [
    '......KK......',
    '.....KLAK.....',
    '....KLAAaK....',
    '...KLAAAaaK...',
    '...KgGLLGgK...',
    '..KKgGGGGgKK..',
    '.KaAKKddKKAaK.',
    '.KAaKddddKaAK.',
    '..KKKKKKKKKK..',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 3.5 },
};

// --- Heads (pointing right) -------------------------------------------------

const RAILS: Sprite = {
  rows: [
    '...KKKKKKKKKKKKK',
    '..KGGGGGGGGGGGAK',
    '.KgKKKKKKKKKKKKK',
    'KgaaLK..........',
    'KgaaLK..........',
    '.KgKKKKKKKKKKKKK',
    '..KGGGGGGGGGGGAK',
    '...KKKKKKKKKKKKK',
  ],
  pivot: { x: 2, y: 4 },
};

const TRIPLE: Sprite = {
  rows: [
    '.KKKKKK.......',
    'KgAAAAgKKKKKKK',
    'KAaAAaAGGGGGGK',
    'KAAAAAAKKKKKKK',
    'KAaLLaAggggggK',
    'KAAAAAAKKKKKKK',
    'KAaAAaAGGGGGGK',
    'KgAAAAgKKKKKKK',
    '.KKKKKK.......',
  ],
  pivot: { x: 3, y: 4.5 },
};

const TUBE: Sprite = {
  rows: [
    '.......KKK',
    '.KKKKKKKGK',
    'KgGGGGGGGK',
    'KaAAaAAadK',
    'KaAAaAAadK',
    'KgGGGGGGGK',
    '.KKKKKKKGK',
    '.......KKK',
  ],
  pivot: { x: 1.5, y: 4 },
};

const DISH: Sprite = {
  rows: [
    '.......KK',
    '......KLK',
    '.....KaLK',
    'KK..KAaLK',
    'KgKKKKaLK',
    'KgGGGGLLK',
    'KgKKKKaLK',
    'KK..KAaLK',
    '.....KaLK',
    '......KLK',
    '.......KK',
  ],
  pivot: { x: 1, y: 5.5 },
};

const PRISM: Sprite = {
  rows: [
    '..KK.........',
    '.KLAK........',
    'KLAAaKKKKKKK.',
    'KLAAAaGGGGGLK',
    'KLAAAaddddGLK',
    'KLAAAaGGGGGLK',
    'KLAAaKKKKKKK.',
    '.KLAK........',
    '..KK.........',
  ],
  pivot: { x: 2.5, y: 4.5 },
};

export const LOOKS: Record<EmplacementTypeId, TypeLook> = {
  lancer: {
    base: PEDESTAL,
    head: RAILS,
    muzzleX: 16,
    aim: 'gem',
    accent: '#ff5a3c',
    shade: '#b52a1e',
    glow: '#ffd0a0',
    short: 'LNC',
  },
  gatling: {
    base: BOX,
    head: TRIPLE,
    muzzleX: 14,
    aim: 'gem',
    accent: '#ffc83d',
    shade: '#c4861a',
    glow: '#fff1b0',
    short: 'GAT',
  },
  mortar: {
    base: BUNKER,
    head: TUBE,
    muzzleX: 10,
    aim: 'lob',
    accent: '#6fcf5a',
    shade: '#3d8a35',
    glow: '#d8ffb0',
    short: 'MRT',
  },
  prospector: {
    base: TRIPOD,
    head: DISH,
    muzzleX: 9,
    aim: 'gem',
    accent: '#2fd3c7',
    shade: '#1a8a8a',
    glow: '#c4fff9',
    short: 'PRO',
  },
  resonator: {
    base: PYLON,
    head: null,
    muzzleX: 0,
    aim: 'none',
    accent: '#ff5ad1',
    shade: '#a8288a',
    glow: '#ffd0f4',
    short: 'RES',
  },
  'prism-lance': {
    base: CRYSTAL,
    head: PRISM,
    muzzleX: 13,
    aim: 'gem',
    accent: '#9b6bff',
    shade: '#5a3ab8',
    glow: '#ffffff',
    short: 'PRL',
  },
};

export function paletteFor(look: TypeLook): Record<string, string> {
  return { ...SHARED, A: look.accent, a: look.shade, L: look.glow };
}

export const spriteSize = (s: Sprite) => ({ w: s.rows[0]?.length ?? 0, h: s.rows.length });

/** One SVG path per colour: each pixel run becomes `M x y h n v1 h-n z`. */
export function spritePaths(
  s: Sprite,
  palette: Record<string, string>,
): { fill: string; d: string }[] {
  const byColor = new Map<string, string>();
  s.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x] ?? '.';
      let n = 1;
      while (row[x + n] === c) n++;
      if (palette[c]) byColor.set(c, `${byColor.get(c) ?? ''}M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
  });
  return [...byColor].map(([c, d]) => ({ fill: palette[c] ?? '#000', d }));
}

/** Rasterise at 1 canvas px per sprite pixel; draw scaled with smoothing off. */
export function rasterize(s: Sprite, palette: Record<string, string>): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const { w, h } = spriteSize(s);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  s.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x] ?? '.'];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

/** Filled-pixel mask, for tests: silhouettes must differ between types. */
export const silhouette = (s: Sprite): string =>
  s.rows.map((r) => r.replace(/[^.]/g, '#')).join('/');
