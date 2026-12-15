/**
 * Fixture catalog for the art gallery and for UI tests until WP1 lands the
 * real catalog. Covers every family x rarity at the launch counts (6/5/4/3/1/1),
 * every cut, and 12 relics. Not game content: do not import from @facet/content.
 */
import type { Cut, ElementalFamily, GemDef, Rarity, SurfaceFamily } from '@facet/content';
import { fixtureElementalGems } from '@facet/engine';
import {
  REALMS,
  REALM_FAMILY,
  SURFACE_CUTS,
  SURFACE_FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
  withRealmFamilies,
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
 * Elemental palettes (E4). Body and highlight hue, saturation and lightness per
 * family; fixtureElementColors spreads a family across its 20 gems. E1 can copy
 * the outputs into content (GemDef.colors) or pick its own within these ranges.
 */
export const ELEMENT_PALETTES: Readonly<
  Record<
    ElementalFamily,
    {
      body: readonly [number, number, number];
      hi: readonly [number, number, number];
      spread: number;
    }
  >
> = withRealmFamilies({
  // Magma reds into white-hot yellow.
  blaze: { body: [10, 92, 44], hi: [46, 100, 74], spread: 5 },
  // Clear deep blue, aqua highlight.
  torrent: { body: [206, 90, 44], hi: [188, 100, 78], spread: 6 },
  // Pale cyan ice, near-white highlight.
  rime: { body: [196, 72, 70], hi: [190, 100, 95], spread: 5 },
  // Leaf green, gold highlight.
  bloom: { body: [125, 62, 38], hi: [52, 96, 64], spread: 8 },
  // Sandstone body, amber highlight.
  mirage: { body: [34, 58, 54], hi: [40, 98, 70], spread: 4 },
  // Polished steel, copper-gold highlight.
  alloy: { body: [212, 12, 56], hi: [34, 85, 68], spread: 4 },
});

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
  const light = family === 'rime' ? bl - ri * 3 + index : bl + index * 2 - ri;
  return [
    hsl(h, Math.min(100, bs + ri * 2), light),
    hsl(hh + (index - 2) * 3, hs, Math.min(96, hl + ri * 2)),
  ];
}

function buildElementalGems(): GemDef[] {
  // The six first-build families (one per realm): the realm looks, not all 720 (schema 8).
  return REALMS.map((r) => REALM_FAMILY[r]).flatMap((family) => {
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
