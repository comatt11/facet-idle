/**
 * Hardpoint turret sprites (3x pixel scale on the Mine stage), hardpoint
 * redesign (H2). Six designs that read apart by silhouette alone:
 * Gatling = six-barrel rotary on a brass ammo box, Railgun = long twin-rail
 * cannon with coils in the breech, Orbital = squat uplink dish on gold panels,
 * Smelter = crucible on a brick furnace with a chimney, Beacon = crystal
 * spire with side shards, Tesla Coil = copper coil under a crackling orb.
 * Only the Gatling and the Railgun have heads that turn toward the lode; the
 * other four are fixed and their motion is drawn live by ring-render.ts.
 *
 * Grid letters: K outline, G/g metal light/shade, d dark metal, R/r rock,
 * A/a type accent and its shade, L accent glow, W white-hot core, Y/y gold
 * trim and its shade (Mark V only). Each type may add its own letters
 * (TypeLook.extra): B/b brass, c unlit coil, C/c copper, O molten metal.
 * '.' is transparent.
 *
 * Armory Marks: markLook(type, mark) layers the Mark art on the Mark I
 * sprites, cumulatively: a stripe at II, a heavier head (or a bigger base
 * feature on the fixed types) at III, a lit core at IV, gold trim at V. Heavy
 * heads keep the Mark I width and pivot x, so mounts and muzzles never move.
 */
import type { EmplacementTypeId } from '@facet/content';

export interface Sprite {
  rows: readonly string[];
  /** Pivot in sprite pixels (base: where the head mounts or the live effect sits; head: rotation point). */
  pivot: { x: number; y: number };
}

export interface TypeLook {
  base: Sprite;
  /** Drawn rotated toward the gem (pointing right at angle 0). null = no head. */
  head: Sprite | null;
  /** Head muzzle x in head pixels (shots leave here). */
  muzzleX: number;
  /** Aim mode: at the gem, or fixed. */
  aim: 'gem' | 'none';
  accent: string;
  shade: string;
  glow: string;
  /** Extra palette letters for this type. */
  extra?: Record<string, string>;
  /** Short label. */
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

// --- Mark I sprites ------------------------------------------------------------

const GATLING_BASE: Sprite = {
  rows: [
    '...KKKKKKKK...',
    '..KgGGGGGGgK..',
    '..KGdLLLLdGK..',
    '.KKKKKKKKKKKK.',
    'KAAaKBbBbBKaAK',
    'KAaaKbBbBbKaaK',
    'KAAaKBbBbBKaAK',
    'KKKKKKKKKKKKKK',
    '.KddddddddddK.',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 2.5 },
};

/** Motor housing, then six barrels seen side on: three lit rows (G), shadow between (d), two brass clamps (B/b). */
const GATLING_HEAD: Sprite = {
  rows: [
    '......KK....KK...',
    'KKKKKKBbKKKKBbKKK',
    'KAAWAKBbGGGGBbGGK',
    'KAaaAKBbddddBbddK',
    'KALLAKBbGGGGBbGGK',
    'KAaaAKBbddddBbddK',
    'KAAAAKBbGGGGBbGGK',
    'KKKKKKBbKKKKBbKKK',
    '......KK....KK...',
  ],
  pivot: { x: 2.5, y: 4.5 },
};

const RAILGUN_BASE: Sprite = {
  rows: [
    '....KKKKKK....',
    '...KgGGGGgK...',
    '...KGdLLdGK...',
    '..KKKKKKKKKK..',
    '.KaAAKggKAAaK.',
    'KaAAAKddKAAAaK',
    'KaAAKKddKKAAaK',
    '.KKKKddddKKKK.',
    '.KKKKKKKKKKKK.',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 2.5 },
};

/** Two long rails with an open channel between them; coils (c) in the breech light up as the slug charges. */
const RAILGUN_HEAD: Sprite = {
  rows: [
    '..KKKKKKKKKKKKKKKK',
    '.KGGGGGGGGGGGGGGAK',
    'KgaKKKKKKKKKKKKKKK',
    'KaacKcKcKcK.......',
    'KaacKcKcKcK.......',
    'KgaKKKKKKKKKKKKKKK',
    '.KGGGGGGGGGGGGGGAK',
    '..KKKKKKKKKKKKKKKK',
  ],
  pivot: { x: 2.5, y: 4 },
};

/** Uplink dish on a gold-panelled bunker; the feed tip (pivot) sends the sky beam. */
const ORBITAL_BASE: Sprite = {
  rows: [
    '.......KK.......',
    '......KLLK......',
    '.......KK.......',
    '.KKKK..KK..KKKK.',
    '.KGGGKKKKKKGGGK.',
    '..KGGGGddGGGGK..',
    '..KgGGGddGGGgK..',
    '...KggGGGGggK...',
    '....KKKddKKK....',
    '.KKKKKKddKKKKKK.',
    'KAaAaAKddKAaAaAK',
    'KaAaAaKddKaAaAaK',
    'KKKKKKKKKKKKKKKK',
    'rRRRRRRRRRRRRRRr',
    '.rrrrrrrrrrrrrr.',
  ],
  pivot: { x: 8, y: 1.5 },
};

/** Crucible of molten metal (O) on a brick furnace with a glowing mouth; chimney at the back. */
const SMELTER_BASE: Sprite = {
  rows: [
    '..........KKK.',
    '..........KdK.',
    '..KKKKKK..KdK.',
    '.KLOLLOLK.KdK.',
    '.KaAAAAaK.KdK.',
    '..KaAAaK..KdK.',
    'KKKKKKKKKKKKKK',
    'KRrRKOOOOKRrRK',
    'KrRrKOLLOKrRrK',
    'KRrRKOOOOKRrRK',
    'KKKKKKKKKKKKKK',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 4.5, y: 3 },
};

/** Crystal spire with two side shards; the tip (pivot) sends the link pulses. */
const BEACON_BASE: Sprite = {
  rows: [
    '......KK......',
    '.....KLAK.....',
    '.....KLAK.....',
    '....KLAAaK....',
    '....KLAAaK....',
    '.K.KLAAAaaK.K.',
    'KLKKLAAAaaKKaK',
    'KLaKKAAAaKKaaK',
    '.KKgKKaaKKgKK.',
    '..KGGgKKgGGK..',
    '.KKKKKKKKKKKK.',
    '.KgGGGGGGGGgK.',
    'KKKKKKKKKKKKKK',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 1.5 },
};

/** Copper coil (C/c bands) under a torus, an orb on top (pivot) that crackles. */
const TESLA_BASE: Sprite = {
  rows: [
    '....KKKKKK....',
    '...KWLLAAaK...',
    '...KLAAAaaK...',
    '....KKaaKK....',
    '..KKgGGGGgKK..',
    '.KgGGLLLLGGgK.',
    '..KKggggggKK..',
    '....KCCCCK....',
    '....KccccK....',
    '....KCCCCK....',
    '...KAaAAaAK...',
    '.KKKKKKKKKKKK.',
    '.KaAAaKKaAAaK.',
    'KKKKKKKKKKKKKK',
    'rRRRRRRRRRRRRr',
    '.rrrrrrrrrrrr.',
  ],
  pivot: { x: 7, y: 1.5 },
};

export const LOOKS: Record<EmplacementTypeId, TypeLook> = {
  gatling: {
    base: GATLING_BASE,
    head: GATLING_HEAD,
    muzzleX: 17,
    aim: 'gem',
    accent: '#ff3b4e',
    shade: '#b01e35',
    glow: '#ffd0b0',
    extra: { B: '#ffcf4a', b: '#b5832a' },
    short: 'GAT',
  },
  railgun: {
    base: RAILGUN_BASE,
    head: RAILGUN_HEAD,
    muzzleX: 18,
    aim: 'gem',
    accent: '#3d8bff',
    shade: '#1f4fb5',
    glow: '#bfe4ff',
    extra: { c: '#26305e' },
    short: 'RLG',
  },
  orbital: {
    base: ORBITAL_BASE,
    head: null,
    muzzleX: 0,
    aim: 'none',
    accent: '#ffcc33',
    shade: '#c48a12',
    glow: '#fff3b0',
    short: 'ORB',
  },
  smelter: {
    base: SMELTER_BASE,
    head: null,
    muzzleX: 0,
    aim: 'none',
    accent: '#ff8a1f',
    shade: '#b8480f',
    glow: '#ffe08a',
    extra: { O: '#ff4d1a' },
    short: 'SML',
  },
  beacon: {
    base: BEACON_BASE,
    head: null,
    muzzleX: 0,
    aim: 'none',
    accent: '#3ee07a',
    shade: '#1e8f4a',
    glow: '#c8ffd8',
    short: 'BCN',
  },
  tesla: {
    base: TESLA_BASE,
    head: null,
    muzzleX: 0,
    aim: 'none',
    accent: '#a66bff',
    shade: '#6a3ad1',
    glow: '#f0e4ff',
    extra: { C: '#ff9a5a', c: '#b5532a' },
    short: 'TSL',
  },
};

export function paletteFor(look: TypeLook): Record<string, string> {
  return { ...SHARED, ...look.extra, A: look.accent, a: look.shade, L: look.glow };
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
  /** Mark III: a heavier head (same width and pivot x), or a base overlay for the fixed types. */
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
  gatling: {
    stripe: { 8: '.KAdAdAdAdAdK.' },
    heavy: {
      rows: [
        '......KK....KK...',
        'KKKKKKBbKKKKBbKKK',
        'KAAWAKBbGGGGBbGGK',
        'KAaaAKBbddddBbddK',
        'KAAAAKBbGGGGBbGGK',
        'KALLAKBbddddBbddK',
        'KAAAAKBbGGGGBbGGK',
        'KAaaAKBbddddBbddK',
        'KAAAAKBbGGGGBbGGK',
        'KKKKKKBbKKKKBbKKK',
        '......KK....KK...',
      ],
      pivot: { x: 2.5, y: 5.5 },
    },
    core: { 2: '..KGWLLLLWGK..' },
    headCore: { 5: '  WW' },
    trim: {
      base: { 0: '...YYYYYYYY...', 3: '.KYyYyYyYyYyK.' },
      head: { 0: '......YY....YY...', 10: '......YY....YY...' },
    },
    glintRow: 3,
  },
  railgun: {
    stripe: { 8: '.KaAAAAAAAAaK.' },
    heavy: {
      rows: [
        '..KKKKKKKKKKKKKKKK',
        '.KGGGGGGGGGGGGGGAK',
        '.KgggggggggggggaaK',
        'KgaKKKKKKKKKKKKKKK',
        'KaacKcKcKcKcK.....',
        'KaacKcKcKcKcK.....',
        'KgaKKKKKKKKKKKKKKK',
        '.KgggggggggggggaaK',
        '.KGGGGGGGGGGGGGGAK',
        '..KKKKKKKKKKKKKKKK',
      ],
      pivot: { x: 2.5, y: 5 },
    },
    core: { 5: '      WL', 6: '      LW' },
    headCore: { 4: '  W', 5: '  W' },
    trim: {
      base: { 3: '..KYYYYYYYYK..', 8: '.KYyYyYyYyYyK.' },
      head: { 0: '..KYYYYYYYYYYYYYYK', 9: '..KYYYYYYYYYYYYYYK' },
    },
    glintRow: 8,
  },
  orbital: {
    stripe: { 12: 'KaAAAAAAAAAAAAaK' },
    heavy: {
      2: '.KK....KK....KK.',
      3: 'KGGKK..KK..KKGGK',
      4: 'KgGGGKKKKKKGGGgK',
    },
    core: { 8: '       LL', 10: '       WL', 11: '       LW' },
    trim: { base: { 12: 'KYyYyYyYyYyYyYyK', 6: '  Y          Y' } },
    glintRow: 12,
  },
  smelter: {
    stripe: { 10: 'KaAAAAAAAAAAaK' },
    heavy: {
      0: '.........KKKKK',
      2: '.KKKKKKKK.KdK.',
      4: 'KKaAAAAaKKKdK.',
    },
    core: { 8: '      WW', 3: '   W  W' },
    trim: { base: { 6: 'KYyYyYyYyYyYyK', 0: '         YYYYY' } },
    glintRow: 6,
  },
  beacon: {
    stripe: { 11: '.KAAAAAAAAAAK.' },
    heavy: {
      3: '.K..KLAAaK..K.',
      4: 'KLK.KLAAaK.KaK',
      5: 'KLKKLAAAaaKKaK',
    },
    core: { 9: '     LWWL' },
    trim: { base: { 12: 'KYyYyYyYyYyYyK', 0: '......YY' } },
    glintRow: 12,
  },
  tesla: {
    stripe: { 13: 'KaAAAAAAAAAAaK' },
    heavy: {
      7: '...KCCCCCCK...',
      9: '...KCCCCCCK...',
    },
    core: { 12: '      WL', 5: '     WWWW' },
    trim: { base: { 11: '.KYyYyYyYyYyK.', 4: '  YY      YY' } },
    glintRow: 11,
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
