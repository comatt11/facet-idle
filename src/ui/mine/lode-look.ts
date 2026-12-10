/**
 * How a lode is drawn: cut, colours, crack paths. Pure, no DOM, deterministic
 * per depth so a reload shows the same gem and the same cracks.
 */
import type { Content, Cut, Family, LodeTraitId } from '@facet/content';
import { cutGeometry, type Point } from '../art/cuts';

export interface LodeLook {
  cut: Cut;
  colors: readonly [string, string];
  boss: boolean;
  trait: LodeTraitId;
  /** Seed for cracks and trait decorations. */
  seed: number;
  /** Stable key: a new key means a new gem (drop-in, fresh cracks). */
  key: string;
}

/** Candy-saturated body / highlight pairs. Depth walks through them. */
export const LODE_PALETTE: readonly (readonly [string, string])[] = [
  ['#9b6bff', '#e6dbff'], // amethyst (the old Mine gem)
  ['#ff2e63', '#ffc2d1'], // ruby
  ['#12c96b', '#b9ffd9'], // emerald
  ['#2f6dff', '#c4d6ff'], // sapphire
  ['#7bd61f', '#e2ffb8'], // peridot (gold is Rich's)
  ['#00c4d9', '#bdfbff'], // aquamarine
  ['#ff6a1a', '#ffd3b0'], // fire opal
  ['#e83cff', '#f8c9ff'], // orchid
];
const LODE_CUTS: readonly Cut[] = [
  'trillion',
  'round',
  'cushion',
  'pear',
  'emerald',
  'oval',
  'heart',
  'marquise',
];
/** Bosses: dark core, hot rim. Used when no gem of the layer's family is owned yet. */
export const BOSS_COLORS: readonly [string, string] = ['#d0103a', '#ffd166'];

const familyLooks = new WeakMap<Content, Map<Family, readonly [string, string]>>();

/** A family's body / highlight pair: its first gem's colours (the Collection dot uses the same). */
export function familyLook(
  content: Content,
  family: Family,
): readonly [string, string] | undefined {
  let map = familyLooks.get(content);
  if (!map) {
    map = new Map();
    for (const g of content.gems)
      if (g.family !== null && !map.has(g.family)) map.set(g.family, g.colors);
    familyLooks.set(content, map);
  }
  return map.get(family);
}

export function lodeLook(
  o: {
    depth: number;
    trait: LodeTraitId;
    skin: string | null;
    boss: boolean;
    farming?: boolean;
    /** The layer's family: a lode with no skin still wears its colours. */
    family?: Family;
  },
  content?: Content,
): LodeLook {
  const depth = Math.max(1, o.depth);
  const seed = depth * 7919 + (o.farming ? 13 : 0);
  const skin = o.skin && content ? content.gems.find((g) => g.id === o.skin) : undefined;
  if (o.boss) {
    // A boss is the best owned gem of its layer's family, grown huge.
    return {
      cut: skin?.cut ?? 'trillion',
      colors: skin?.colors ?? BOSS_COLORS,
      boss: true,
      trait: o.trait,
      seed,
      key: `boss-${depth}`,
    };
  }
  const layer = o.family && content ? familyLook(content, o.family) : undefined;
  const cut = skin?.cut ?? LODE_CUTS[(depth - 1) % LODE_CUTS.length]!;
  let colors = skin?.colors ?? layer ?? LODE_PALETTE[(depth - 1) % LODE_PALETTE.length]!;
  if (o.trait === 'rich') colors = ['#ffb400', '#fff3c4'];
  return {
    cut,
    colors,
    boss: false,
    trait: o.trait,
    seed,
    key: `${depth}-${o.farming ? 'f' : 'n'}-${o.trait}`,
  };
}

/** Tiny deterministic PRNG (mulberry32): crack shapes only. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** A segment broken into a jagged line, as SVG path commands (no leading M). */
function jag(a: Point, b: Point, rnd: () => number, amp: number, parts = 3): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  let d = '';
  for (let i = 1; i <= parts; i++) {
    const p = lerp(a, b, i / parts);
    const off = i === parts ? 0 : (rnd() * 2 - 1) * amp;
    d += ` L${(p[0] + nx * off).toFixed(1)},${(p[1] + ny * off).toFixed(1)}`;
  }
  return d;
}

/**
 * Crack paths in the cut's 100x100 box. Index 0..2 are the cracks added at
 * stages 1..3 (75, 50, 25% HP); draw `paths.slice(0, stage)`. Each crack runs
 * along the gem's own facet seams (apex to table corner to rim) with a jagged
 * offset and a spur, so the gem splits where its facets meet.
 */
export function crackPaths(cut: Cut, seed: number): readonly string[] {
  const g = cutGeometry(cut);
  const rnd = prng(seed);
  const n = g.table.length;
  const used = new Set<number>();
  const pick = (): number => {
    for (let tries = 0; tries < 20; tries++) {
      const k = Math.floor(rnd() * n);
      if (!used.has(k)) {
        used.add(k);
        return k;
      }
    }
    return Math.floor(rnd() * n);
  };
  const out: string[] = [];
  for (let stage = 0; stage < 3; stage++) {
    let d = '';
    const count = stage === 2 ? 2 : 1;
    for (let c = 0; c < count; c++) {
      const k = pick();
      const t = g.table[k]!;
      const o = g.outline[k]!;
      // Stage 1 starts near the apex; later cracks start from the rim inward.
      const start: Point = stage === 0 ? lerp(g.apex, t, 0.15) : g.apex;
      d += ` M${start[0].toFixed(1)},${start[1].toFixed(1)}`;
      d += jag(start, t, rnd, 2.2);
      d += jag(t, o, rnd, 1.6, 2);
      // Spur off the middle of the inner run, toward the next seam.
      const mid = lerp(start, t, 0.5 + rnd() * 0.3);
      const next = g.table[(k + (rnd() < 0.5 ? 1 : n - 1)) % n]!;
      const spurEnd = lerp(mid, next, 0.35 + rnd() * 0.25);
      d += ` M${mid[0].toFixed(1)},${mid[1].toFixed(1)}` + jag(mid, spurEnd, rnd, 1.2, 2);
    }
    out.push(d.trim());
  }
  return out;
}

/** Facet nearest a point in the 100x100 box (hit flash). */
export function facetAt(cut: Cut, x: number, y: number): number {
  const g = cutGeometry(cut);
  let best = 0;
  let bestD = Infinity;
  g.facets.forEach((f, i) => {
    let cx = 0;
    let cy = 0;
    for (const [px, py] of f.points) {
      cx += px;
      cy += py;
    }
    cx /= f.points.length;
    cy /= f.points.length;
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Trait accents for chips and the preview strip. */
export const TRAIT_STYLE: Record<LodeTraitId, { color: string; icon: string; short: string }> = {
  plain: { color: '#a9a3c2', icon: '◆', short: 'Plain' },
  rich: { color: '#ffc233', icon: '✦', short: 'Rich' },
  shardbearing: { color: '#4fe3ff', icon: '▲', short: 'Shards' },
  brittle: { color: '#ffd8e4', icon: '⌇', short: 'Brittle' },
  armored: { color: '#9fb3c8', icon: '⛨', short: 'Armored' },
  geode: { color: '#c58cff', icon: '◉', short: 'Geode' },
};
