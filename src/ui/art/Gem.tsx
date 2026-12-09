/**
 * Inline SVG gem. Flat low-poly facets (no gradients, no filters, no defs), so
 * hundreds can sit on a mid-range Android screen without a paint cost spike.
 * Rarity glow and borders live on the card (CSS), not in the SVG.
 */
import type { Cut, Rarity } from '@facet/content';
import { cutGeometry, toPoints } from './cuts';

export interface GemProps {
  cut: Cut;
  /** [primary, secondary]. Secondary is the table and highlight tint. */
  colors: readonly [string, string];
  rarity?: Rarity | undefined;
  /** Pixel size (square). Omit to let CSS size the SVG. */
  size?: number | undefined;
  /** Unowned look: dark flat shape, no facets. */
  silhouette?: boolean | undefined;
  class?: string | undefined;
}

const SPARKLE = 'M0,-6 L1.4,-1.4 L6,0 L1.4,1.4 L0,6 L-1.4,1.4 L-6,0 L-1.4,-1.4 Z';

function sparkleCount(rarity: Rarity | undefined): number {
  switch (rarity) {
    case 'rare':
      return 1;
    case 'epic':
      return 2;
    case 'legendary':
      return 3;
    case 'mythic':
      return 4;
    default:
      return 0;
  }
}

export function Gem({ cut, colors, rarity, size, silhouette, class: cls }: GemProps) {
  const g = cutGeometry(cut);
  const [primary, secondary] = colors;
  const outline = toPoints(g.outline);
  const common = {
    viewBox: '0 0 100 100',
    class: `gem gem--${cut}${cls ? ` ${cls}` : ''}`,
    'data-cut': cut,
    'data-rarity': rarity,
    width: size,
    height: size,
    'aria-hidden': true,
  };

  if (silhouette) {
    return (
      <svg {...common} data-silhouette="">
        <polygon points={outline} class="gem__silhouette" />
      </svg>
    );
  }

  const sparkles = sparkleCount(rarity);
  const [cx, cy] = g.centroid;
  return (
    <svg {...common}>
      <polygon points={outline} fill={primary} />
      {g.facets.map((f, i) => (
        <polygon
          key={i}
          points={toPoints(f.points)}
          fill={f.shade >= 0 ? '#fff' : '#000'}
          fill-opacity={(Math.abs(f.shade) * (f.shade >= 0 ? 0.42 : 0.5)).toFixed(2)}
        />
      ))}
      <polygon points={toPoints(g.table)} fill={secondary} fill-opacity="0.9" />
      <polygon points={toPoints(g.table)} fill="#fff" fill-opacity="0.18" />
      {/* Girdle edge and a soft inner rim. */}
      <polygon
        points={outline}
        fill="none"
        stroke="#000"
        stroke-opacity="0.35"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <polygon
        points={outline}
        fill="none"
        stroke="#fff"
        stroke-opacity="0.25"
        stroke-width="1"
        stroke-linejoin="round"
        transform={`translate(${cx} ${cy}) scale(0.96) translate(${-cx} ${-cy})`}
      />
      {sparkles > 0 && (
        <g fill="#fff" class="gem__sparkles">
          {SPARKLE_SPOTS.slice(0, sparkles).map(([sx, sy, s], i) => (
            <path key={i} d={SPARKLE} transform={`translate(${sx} ${sy}) scale(${s})`} />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Sparkle positions in the 100x100 box: x, y, scale. */
const SPARKLE_SPOTS: readonly (readonly [number, number, number])[] = [
  [34, 30, 1.1],
  [66, 62, 0.7],
  [58, 28, 0.55],
  [38, 68, 0.5],
];
