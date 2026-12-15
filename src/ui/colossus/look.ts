/**
 * Colossus look: the family's colour and the gem art it borrows (the family's
 * top-rarity gem, cut drawn huge in the family colours), plus copy helpers.
 */
import type { Content, Cut, Family } from '@facet/content';
import { RARITIES, withRealmFamilies } from '@facet/content';
import { formatDuration, formatNumber } from '@facet/engine';

/** Matches the collection's --family-* tokens. */
export const FAMILY_COLOR: Record<Family, string> = {
  ember: '#ff7a3d',
  tide: '#2ec4b6',
  verdant: '#4ade80',
  storm: '#8b9cff',
  umbra: '#a855f7',
  lumen: '#ffd166',
  // Elemental Realms (placeholders; E4 sets the realm palettes).
  ...withRealmFamilies({
    fire: '#ff5a1f',
    water: '#1fa3ff',
    ice: '#9fe8ff',
    nature: '#4fc25a',
    sand: '#d9a45a',
    metal: '#a7b1bd',
  }),
};

/** Lit-face highlight per family (the body is FAMILY_COLOR). */
const FAMILY_LIGHT: Record<Family, string> = {
  ember: '#ffd2b8',
  tide: '#c4fff8',
  verdant: '#d4ffe2',
  storm: '#e2e7ff',
  umbra: '#ead6ff',
  lumen: '#fff6d6',
  ...withRealmFamilies({
    fire: '#ffd27a',
    water: '#9be7ff',
    ice: '#f0fbff',
    nature: '#f2d14a',
    sand: '#f5dfb0',
    metal: '#e2b36b',
  }),
};

export interface ColossusLook {
  family: Family;
  name: string;
  color: string;
  cut: Cut;
  colors: readonly [string, string];
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function colossusLook(content: Content, family: Family): ColossusLook {
  const gems = content.gems.filter((g) => g.family === family);
  const top = [...gems].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity))[0];
  return {
    family,
    name: `${cap(family)} Colossus`,
    color: FAMILY_COLOR[family],
    cut: top?.cut ?? 'trillion',
    // Family colours, not the gem's own: some top gems are near-black at this size.
    colors: [FAMILY_COLOR[family], FAMILY_LIGHT[family]],
  };
}

/** "3d 4h", "5h 12m", "40s". */
export function formatLong(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞';
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  // Late game the ETA can be millions of days: years read better ("~97,634y").
  if (d >= 365) return `${formatNumber(Math.floor(d / 365))}y`;
  if (d > 0) return `${d}d ${Math.floor((s % 86400) / 3600)}h`;
  return formatDuration(s);
}

/** Crack lines on a 100x100 box, one per 10% of HP lost (stage 1..9). */
export const CRACKS: readonly string[] = [
  'M50 8 L46 22 L52 30 L47 41',
  'M86 34 L74 38 L70 49',
  'M14 40 L27 44 L31 56 L24 63',
  'M60 92 L57 78 L64 70',
  'M47 41 L56 50 L70 49',
  'M24 63 L36 70 L41 84',
  'M78 66 L66 62 L64 70 L52 72',
  'M31 56 L44 58 L52 72 L56 50',
  'M30 18 L38 28 L46 22 M70 18 L62 27 L52 30',
];
