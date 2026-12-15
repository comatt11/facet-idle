/**
 * Fixture catalog for the art gallery and for UI tests until WP1 lands the
 * real catalog. Covers every family x rarity at the launch counts (6/5/4/3/1/1),
 * every cut, and 12 relics. Not game content: do not import from @facet/content.
 */
import type { Cut, ElementalFamily, GemDef, Rarity, SurfaceFamily } from '@facet/content';
import { REALM_EMBLEM } from './realm-emblem';
import { fixtureElementalGems } from '@facet/engine';
import {
  REALMS,
  SURFACE_CUTS,
  SURFACE_FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
} from '@facet/content';

/** Hue per family; saturation/lightness vary with rarity and index. */
const FAMILY_HUE: Readonly<Record<SurfaceFamily, number>> = {
  ember: 8,
  tide: 205,
  verdant: 140,
  storm: 268,
  umbra: 250,
  lumen: 48,
};

const FAMILY_LABEL: Readonly<Record<SurfaceFamily, string>> = {
  ember: 'Ember',
  tide: 'Tide',
  verdant: 'Verdant',
  storm: 'Storm',
  umbra: 'Umbra',
  lumen: 'Lumen',
};

const RARITY_LABEL: Readonly<Record<Rarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%)`;
}

/** Colour pair: higher rarities get richer saturation and a brighter table. */
export function fixtureColors(
  family: SurfaceFamily | null,
  rarity: Rarity,
  index: number,
): readonly [string, string] {
  const ri = RARITIES.indexOf(rarity);
  if (family === null) {
    // Relics: rotate hue around the wheel, dark body, hot highlight.
    const h = (index * 137.5) % 360;
    return [hsl(h, 80, 40), hsl((h + 30) % 360, 100, 72)];
  }
  const base = FAMILY_HUE[family];
  const h = base + (index - 2) * 7;
  if (family === 'umbra') {
    // Dark family: inky violet body, electric highlight.
    return [hsl(h, 45 + ri * 6, 16 + index * 2), hsl(h + 20, 85, 62 + ri * 3)];
  }
  if (family === 'lumen') {
    // Bright family: warm white-gold body, near-white highlight.
    return [hsl(h, 70 + ri * 4, 58 + index * 2), hsl(h + 8, 100, 92)];
  }
  // Candy: high saturation body, brighter, hue-shifted highlight.
  return [hsl(h, 82 + ri * 3, 42 + index * 2), hsl(h + 14, 100, 70 + ri * 2)];
}

function buildGems(): GemDef[] {
  const gems: GemDef[] = [];
  let cutCursor = 0;
  for (const family of SURFACE_FAMILIES) {
    for (const rarity of RARITIES) {
      const n = GEMS_PER_FAMILY_BY_RARITY[rarity];
      for (let i = 0; i < n; i++) {
        const cut: Cut = SURFACE_CUTS[cutCursor++ % SURFACE_CUTS.length]!;
        gems.push({
          id: `${family}-${rarity}-${i + 1}`,
          name: `${FAMILY_LABEL[family]} ${RARITY_LABEL[rarity]} ${i + 1}`,
          family,
          rarity,
          cut,
          colors: fixtureColors(family, rarity, i),
          flavor: `Fixture gem: ${cut} cut.`,
        });
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const cut: Cut = SURFACE_CUTS[i % SURFACE_CUTS.length]!;
    gems.push({
      id: `relic-${i + 1}`,
      name: `Relic ${i + 1}`,
      family: null,
      rarity: 'mythic',
      cut,
      colors: fixtureColors(null, 'mythic', i),
      flavor: 'Fixture relic.',
      relicEffect: `relic-effect-${i + 1}`,
    });
  }
  return gems;
}

export const FIXTURE_GEMS: readonly GemDef[] = buildGems();

/**
 * Elemental palettes (E4; R8 gives each of the 36 realm families its own row).
 * Body and highlight hue, saturation and lightness per family; columns follow
 * the surface pairing (Ember, Tide, Verdant, Storm, Umbra, Lumen) inside the
 * realm's element. fixtureElementColors spreads a family across its 20 gems.
 * Content packages (R1-R6) can copy the outputs into GemDef.colors or pick their
 * own within these ranges. The Collection and Realms screens tint family dots,
 * bars and chips from `body` (elementalFamilyColor).
 */
export interface ElementPalette {
  body: readonly [number, number, number];
  hi: readonly [number, number, number];
  spread: number;
  /** Pale family: higher rarities get darker so the element layer still reads. */
  light?: true;
}

export const ELEMENT_PALETTES: Readonly<Record<ElementalFamily, ElementPalette>> = {
  // Fire. Magma reds into white-hot yellow (first build).
  blaze: { body: [10, 92, 44], hi: [46, 100, 74], spread: 5 },
  // Rosy vapour, white highlight.
  steam: { body: [8, 30, 74], hi: [30, 60, 94], spread: 4, light: true },
  // Charred wood with ember-orange highlight.
  charwood: { body: [22, 58, 30], hi: [28, 100, 62], spread: 4 },
  // Electric orange-gold.
  firebolt: { body: [36, 100, 50], hi: [54, 100, 76], spread: 4 },
  // Smoky violet glass, ember highlight.
  smokeglass: { body: [300, 22, 34], hi: [18, 90, 66], spread: 5 },
  // Gold sun, near-white highlight.
  sunfire: { body: [44, 100, 56], hi: [52, 100, 88], spread: 4 },
  // Water. Hot spring coral, warm highlight.
  geyser: { body: [14, 70, 60], hi: [190, 90, 84], spread: 5 },
  // Clear deep blue, aqua highlight (first build).
  torrent: { body: [206, 90, 44], hi: [188, 100, 78], spread: 6 },
  // Lagoon teal, sea-glass highlight.
  lagoon: { body: [172, 70, 38], hi: [160, 80, 74], spread: 5 },
  // Spout periwinkle, white highlight.
  waterspout: { body: [228, 64, 58], hi: [200, 100, 88], spread: 5 },
  // Abyssal navy, cyan highlight.
  fathom: { body: [236, 60, 26], hi: [190, 100, 64], spread: 4 },
  // Pale wave light.
  wavelight: { body: [186, 80, 72], hi: [176, 100, 92], spread: 4, light: true },
  // Ice. Blush thaw.
  thaw: { body: [350, 50, 72], hi: [196, 90, 92], spread: 4, light: true },
  // Snow white-blue.
  snowdrift: { body: [212, 40, 84], hi: [210, 100, 97], spread: 3, light: true },
  // Frozen moss green.
  permafrost: { body: [160, 34, 52], hi: [178, 70, 86], spread: 4 },
  // Steel-blue hail.
  hail: { body: [222, 34, 62], hi: [210, 80, 90], spread: 4 },
  // Polar night indigo, aurora highlight.
  polarnight: { body: [252, 50, 30], hi: [150, 90, 70], spread: 5 },
  // Pale cyan ice, near-white highlight (first build).
  rime: { body: [196, 72, 70], hi: [190, 100, 95], spread: 5, light: true },
  // Nature. Briar crimson, thorn-green highlight.
  briar: { body: [348, 58, 40], hi: [90, 70, 66], spread: 5 },
  // Marsh olive-teal.
  marsh: { body: [150, 38, 32], hi: [80, 60, 64], spread: 5 },
  // Leaf green, gold highlight (first build).
  bloom: { body: [125, 62, 38], hi: [52, 96, 64], spread: 8 },
  // Windseed lime.
  windseed: { body: [80, 58, 56], hi: [60, 90, 82], spread: 5 },
  // Spore mauve, lichen highlight.
  spore: { body: [290, 30, 40], hi: [70, 70, 70], spread: 5 },
  // Glowing petal yellow.
  lightbloom: { body: [58, 88, 68], hi: [50, 100, 92], spread: 4, light: true },
  // Sand. Scree rust.
  scree: { body: [16, 42, 44], hi: [30, 80, 70], spread: 4 },
  // River delta teal-sand.
  delta: { body: [188, 38, 46], hi: [42, 80, 76], spread: 4 },
  // Thistle lavender.
  thistle: { body: [276, 34, 58], hi: [300, 70, 84], spread: 5 },
  // Pale dust gust.
  gust: { body: [44, 30, 72], hi: [48, 70, 92], spread: 3, light: true },
  // Sandstone body, amber highlight (first build).
  mirage: { body: [34, 58, 54], hi: [40, 98, 70], spread: 4 },
  // Sun-bleached gold.
  sunsand: { body: [48, 88, 60], hi: [54, 100, 86], spread: 4 },
  // Metal. Glowing slag.
  slag: { body: [14, 62, 36], hi: [30, 100, 64], spread: 4 },
  // Liquid silver.
  mercury: { body: [200, 12, 74], hi: [200, 40, 96], spread: 3, light: true },
  // Verdigris.
  patina: { body: [166, 44, 44], hi: [150, 60, 78], spread: 4 },
  // Polished steel, copper-gold highlight (first build).
  alloy: { body: [212, 12, 56], hi: [34, 85, 68], spread: 4 },
  // Dark iron, rust highlight.
  iron: { body: [220, 10, 30], hi: [18, 60, 60], spread: 3 },
  // Gilt gold.
  gilt: { body: [44, 80, 52], hi: [50, 100, 82], spread: 4 },
};

/** A family's UI colour (dots, bars, chips): body hue at >= 58% lightness so it reads on dark panels. */
export function elementalFamilyColor(family: ElementalFamily): string {
  const [h, s, l] = ELEMENT_PALETTES[family].body;
  return `hsl(${h} ${s}% ${Math.max(58, l)}%)`;
}

export function fixtureElementColors(
  family: ElementalFamily,
  rarity: Rarity,
  index: number,
): readonly [string, string] {
  const p = ELEMENT_PALETTES[family];
  const ri = RARITIES.indexOf(rarity);
  const [bh, bs, bl] = p.body;
  const [hh, hs, hl] = p.hi;
  const h = bh + (index - 2) * p.spread;
  // Higher rarities: richer body, hotter highlight. Light families get darker at
  // higher rarity so the element layer still reads on top.
  const light = p.light ? bl - ri * 3 + index : bl + index * 2 - ri;
  return [
    hsl(h, Math.min(100, bs + ri * 2), light),
    hsl(hh + (index - 2) * 3, hs, Math.min(96, hl + ri * 2)),
  ];
}

function buildElementalGems(): GemDef[] {
  // One emblem family per realm: the realm looks, not all 720 (schema 8).
  return REALMS.map((r) => REALM_EMBLEM[r]).flatMap((family) => {
    const counter = new Map<Rarity, number>();
    return fixtureElementalGems(family).map((g) => {
      const i = counter.get(g.rarity) ?? 0;
      counter.set(g.rarity, i + 1);
      return { ...g, colors: fixtureElementColors(family, g.rarity, i) };
    });
  });
}

/** 120 placeholder elemental gems, one family per realm (engine fixture) in the E4 palettes. Gallery and labs only. */
export const FIXTURE_ELEMENTAL_GEMS: readonly GemDef[] = buildElementalGems();
