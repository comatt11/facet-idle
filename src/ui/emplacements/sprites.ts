/**
 * Hardpoint turret sprites (3x pixel scale on the Mine stage). Each type has
 * its own base and head so the six read apart by silhouette alone:
 * Lancer = twin-rail railgun, Gatling = triple-barrel drum, Mortar = squat
 * bunker with a fat tube lobbing upward, Prospector = tripod with a dish,
 * Resonator = tuning-fork pylon (no head: an orb floats between the prongs),
 * Prism Lance = crystal emitter.
 *
 * Grid letters: K outline, G/g metal light/shade, d dark metal, R/r rock,
 * A/a type accent and its shade, L accent glow, W white-hot core, Y/y gold
 * trim and its shade. '.' is transparent.
 *
 * Armory Marks (T7): markLook(type, mark) layers the Mark art on the Mark I
 * sprites, cumulatively: a stripe at II, a heavier barrel at III (a wider
 * prong pair on the Resonator), a lit core at IV, gold trim at V (the ring
 * adds V's idle glint). Mark I is LOOKS itself, so an all-Mark-I ring is
 * pixel-identical to the Phase 2 ring. Heavy heads keep the Mark I width and
 * pivot x, so mounts, muzzles and impacts never move.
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
  W: '#ffffff',
  Y: '#ffd166',
  y: '#b8862b',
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

// --- Armory Marks -------------------------------------------------------------

/** Row overlays: a space keeps the pixel under it, any other letter (or '.') replaces it. */
type RowPatch = Readonly<Record<number, string>>;

interface MarkArt {
  /** Mark II: an accent stripe on the base. */
  stripe: RowPatch;
  /** Mark III: a heavier head (same width and pivot x), or a base overlay for the Resonator. */
  heavy: Sprite | RowPatch;
  /** Mark IV: a lit core on the base, and on the heavy head. */
  core: RowPatch;
  headCore?: RowPatch;
  /** Mark V: gold trim on the base and the heavy head. */
  trim: { base: RowPatch; head?: RowPatch };
  /** Base row (sprite px) the Mark V glint runs along. */
  glintRow: number;
}

const MARK_ART: Record<EmplacementTypeId, MarkArt> = {
  lancer: {
    stripe: { 7: '..KaAAAAAAaK..' },
    heavy: {
      rows: [
        '...KKKKKKKKKKKKK',
        '..KGGGGGGGGGGGAK',
        '..KgggggggggggaK',
        '.KgKKKKKKKKKKKKK',
        'KgaaLK..........',
        'KgaaLK..........',
        '.KgKKKKKKKKKKKKK',
        '..KgggggggggggaK',
        '..KGGGGGGGGGGGAK',
        '...KKKKKKKKKKKKK',
      ],
      pivot: { x: 2, y: 5 },
    },
    core: { 5: '.KaAAKWLKAAaK.', 6: '.KaAKKLWKKAaK.' },
    headCore: { 4: 'KgWWLK          ', 5: 'KgWWLK          ' },
    trim: {
      base: { 3: '...KYgGGgYK...', 4: '..YaAKggKAaY..', 8: '.KYyYYyYYyYYK.' },
      head: { 0: '...KYYYYYYYYYYYK', 9: '...KYYYYYYYYYYYK' },
    },
    glintRow: 8,
  },
  gatling: {
    stripe: { 8: '.KAdAdAdAdAdK.' },
    heavy: {
      rows: [
        '.KKKKKK.......',
        'KgAAAAgKKKKKKK',
        'KAaAAaAGGGGGdK',
        'KAaAAaAggggKdK',
        'KAAAAAAKKKKKKK',
        'KAaLLaAGGGGGGK',
        'KAAAAAAKKKKKKK',
        'KAaAAaAggggKdK',
        'KAaAAaAGGGGGdK',
        'KgAAAAgKKKKKKK',
        '.KKKKKK.......',
      ],
      pivot: { x: 3, y: 5.5 },
    },
    core: { 2: '.KgGLWWWWLGgK.' },
    headCore: { 5: '   WW         ' },
    trim: {
      base: { 0: '..KYYYYYYYYK..', 4: 'KYyYyYyYyYyYyK' },
      head: { 0: '.YYYYYY.......', 10: '.YYYYYY.......' },
    },
    glintRow: 4,
  },
  mortar: {
    stripe: { 7: '.KAAAAAAAAAAK.' },
    heavy: {
      rows: [
        '.......KKK',
        '.KKKKKKKGK',
        'KgGGKGGGGK',
        'KaAAKAAadK',
        'KaAAKAAadK',
        'KaAAKAAadK',
        'KaAAKAAadK',
        'KgGGKGGGGK',
        '.KKKKKKKGK',
        '.......KKK',
      ],
      pivot: { x: 1.5, y: 5 },
    },
    core: { 5: 'KaAKdLWWLdKAaK' },
    headCore: { 3: '        L ', 4: '        W ', 5: '        W ', 6: '        L ' },
    trim: {
      base: { 2: '..KYYYYYYYYK..', 4: 'YAaKKKKKKKKaAY', 6: 'YAaKKKKKKKKaAY' },
      head: { 1: '.KYYYYYYGK', 8: '.KYYYYYYGK' },
    },
    glintRow: 2,
  },
  prospector: {
    stripe: { 4: '....KAAAAK....', 8: '.KAK..KA..KAK.' },
    heavy: {
      rows: [
        '.......KK',
        '......KLK',
        '.....KaLK',
        '....KAaLK',
        'KK.KAAaLK',
        'KgKKKKaLK',
        'KgGGGGLLK',
        'KgKKKKaLK',
        'KK.KAAaLK',
        '....KAaLK',
        '.....KaLK',
        '......KLK',
        '.......KK',
      ],
      pivot: { x: 1, y: 6.5 },
    },
    core: { 1: '....KLWWLK....', 7: '..KAK.WL.KAK..' },
    headCore: { 6: '      WW ' },
    trim: {
      base: { 0: '.....YYYY.....', 9: 'YYY..YyyY..YYY' },
      head: { 0: '.......YY', 12: '.......YY' },
    },
    glintRow: 9,
  },
  resonator: {
    stripe: { 9: '....KAAAAK....' },
    heavy: {
      0: '.KKK......KKK.',
      1: 'KAAaK....KaAAK',
      2: 'KALaK....KaLAK',
      3: 'KAAaK....KaAAK',
      4: 'KAAaK....KaAAK',
      5: 'KAAaKK..KKaAAK',
      6: '.KAAaaKKaaAAK.',
    },
    core: { 10: '...KgWLLWgK...' },
    trim: { base: { 0: '.YYY......YYY.', 11: '..KYyYYYYyYK..' } },
    glintRow: 11,
  },
  'prism-lance': {
    stripe: { 5: '..KKAAAAAAKK..' },
    heavy: {
      rows: [
        '..KK.........',
        '.KLAK........',
        'KLAAaKKKKKKK.',
        'KLAAAaGGGGGLK',
        'KLAAAagggggLK',
        'KLAAAaddddGLK',
        'KLAAAagggggLK',
        'KLAAAaGGGGGLK',
        'KLAAaKKKKKKK.',
        '.KLAK........',
        '..KK.........',
      ],
      pivot: { x: 2.5, y: 5.5 },
    },
    core: { 7: '.KAaKLWWLKaAK.' },
    headCore: { 5: '      LWWL   ' },
    trim: {
      base: { 0: '......YY......', 8: '..KYYyYYyYYK..' },
      head: { 2: 'KLAAaYYYYYYY.', 8: 'KLAAaYYYYYYY.' },
    },
    glintRow: 8,
  },
};

/** Overlay a patch on a sprite (same size). */
function patched(s: Sprite, patch: RowPatch): Sprite {
  return {
    pivot: s.pivot,
    rows: s.rows.map((row, y) => {
      const p = patch[y];
      if (p === undefined) return row;
      let out = '';
      for (let x = 0; x < row.length; x++) {
        const c = p[x] ?? ' ';
        out += c === ' ' ? row[x] : c;
      }
      return out;
    }),
  };
}

const isSprite = (x: Sprite | RowPatch): x is Sprite => 'rows' in x && 'pivot' in x;

/** Roman numeral for a Mark (1..5). */
export const markNumeral = (mark: number): string =>
  ['I', 'II', 'III', 'IV', 'V'][Math.max(1, Math.min(5, Math.round(mark))) - 1]!;

const MARK_CACHE = new Map<string, TypeLook>();

/** The look of a type at an Armory Mark (1..5). Mark I is LOOKS[type] itself. */
export function markLook(type: EmplacementTypeId, mark: number): TypeLook {
  const m = Math.max(1, Math.min(5, Math.round(mark)));
  const base0 = LOOKS[type];
  if (m === 1) return base0;
  const key = `${type}:${m}`;
  const hit = MARK_CACHE.get(key);
  if (hit) return hit;
  const art = MARK_ART[type];
  let base = patched(base0.base, art.stripe);
  let head = base0.head;
  if (m >= 3) {
    if (isSprite(art.heavy)) head = art.heavy;
    else base = patched(base, art.heavy);
  }
  if (m >= 4) {
    base = patched(base, art.core);
    if (head && art.headCore) head = patched(head, art.headCore);
  }
  if (m >= 5) {
    base = patched(base, art.trim.base);
    if (head && art.trim.head) head = patched(head, art.trim.head);
  }
  const look: TypeLook = { ...base0, base, head };
  MARK_CACHE.set(key, look);
  return look;
}

/** Base row (sprite px) the Mark V glint runs along. */
export const markGlintRow = (type: EmplacementTypeId): number => MARK_ART[type].glintRow;
