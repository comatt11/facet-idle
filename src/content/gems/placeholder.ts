import type { Cut, ElementalFamily, GemDef, Rarity, RealmId } from '../types';
import {
  CUTS,
  FAMILY_NAMES,
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
  SURFACE_FAMILIES,
  REALM_FAMILIES,
  realmOfFamily,
} from '../types';

const RARITY_NAME: Readonly<Record<Rarity, string>> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

/** Stand-in colours per realm, [primary, secondary]. Content packages pick real palettes. */
const REALM_COLORS: Readonly<Record<RealmId, readonly [string, string]>> = {
  fire: ['#ff7a33', '#7a2510'],
  water: ['#3aa6ff', '#0e3d73'],
  ice: ['#bdf2ff', '#4a7d96'],
  nature: ['#7fd34e', '#2f5c1a'],
  sand: ['#e6b86a', '#7a5524'],
  metal: ['#c9ced6', '#4b525c'],
};

/**
 * Schema 8 (R0): a realm family's 20 stand-in gems at the surface split
 * (6/5/4/3/1/1), flagged `placeholder`. Ids are final: `<family>-<rarity>-<n>`
 * (n from 1; also for the single Legendary and Mythic). R1-R6 replace each family
 * file with real gems that keep these ids.
 */
export function placeholderFamily(family: ElementalFamily): readonly GemDef[] {
  const realm = realmOfFamily(family)!;
  const column = REALM_FAMILIES[realm].indexOf(family);
  const name = FAMILY_NAMES[family];
  const colors = REALM_COLORS[realm];
  const out: GemDef[] = [];
  for (const rarity of RARITIES) {
    const n = GEMS_PER_FAMILY_BY_RARITY[rarity];
    for (let i = 1; i <= n; i++) {
      const cut: Cut = CUTS[(out.length + column) % CUTS.length]!;
      out.push({
        id: placeholderGemId(family, rarity, i),
        name: n === 1 ? `${name} ${RARITY_NAME[rarity]}` : `${name} ${RARITY_NAME[rarity]} ${i}`,
        family,
        rarity,
        cut,
        colors,
        flavor: `Placeholder ${name} gem (${SURFACE_FAMILIES[column]} column).`,
        placeholder: true,
      });
    }
  }
  return out;
}

/** The final id of a realm family's gem slot: `<family>-<rarity>-<n>`, n from 1 (the fixture ids too). */
export const placeholderGemId = (family: ElementalFamily, rarity: Rarity, n: number): string =>
  `${family}-${rarity}-${n}`;
