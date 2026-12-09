/**
 * Fixture catalog for the art gallery and for UI tests until WP1 lands the
 * real catalog. Covers every family x rarity at the launch counts (6/5/4/3/1/1),
 * every cut, and 12 relics. Not game content: do not import from @facet/content.
 */
import type { Cut, Family, GemDef, Rarity } from '@facet/content';
import { CUTS, FAMILIES, GEMS_PER_FAMILY_BY_RARITY, RARITIES } from '@facet/content';

/** Hue per family; saturation/lightness vary with rarity and index. */
const FAMILY_HUE: Readonly<Record<Family, number>> = {
  ember: 8,
  tide: 205,
  verdant: 140,
  storm: 268,
  umbra: 250,
  lumen: 48,
};

const FAMILY_LABEL: Readonly<Record<Family, string>> = {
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
  family: Family | null,
  rarity: Rarity,
  index: number,
): readonly [string, string] {
  const ri = RARITIES.indexOf(rarity);
  if (family === null) {
    // Relics: rotate hue around the wheel, dark body, hot highlight.
    const h = (index * 137.5) % 360;
    return [hsl(h, 55, 32), hsl((h + 30) % 360, 90, 72)];
  }
  const base = FAMILY_HUE[family];
  const h = base + (index - 2) * 6;
  if (family === 'umbra') {
    // Dark family: low lightness body, cool pale highlight.
    return [hsl(h, 18 + ri * 6, 14 + index * 2), hsl(h, 30, 55 + ri * 5)];
  }
  if (family === 'lumen') {
    // Bright family: pale body, warm highlight.
    return [hsl(h, 35 + ri * 8, 62 + index * 2), hsl(h, 60, 90)];
  }
  return [hsl(h, 55 + ri * 8, 36 + index * 3), hsl(h + 12, 80, 68 + ri * 3)];
}

function buildGems(): GemDef[] {
  const gems: GemDef[] = [];
  let cutCursor = 0;
  for (const family of FAMILIES) {
    for (const rarity of RARITIES) {
      const n = GEMS_PER_FAMILY_BY_RARITY[rarity];
      for (let i = 0; i < n; i++) {
        const cut: Cut = CUTS[cutCursor++ % CUTS.length]!;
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
    const cut: Cut = CUTS[i % CUTS.length]!;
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
