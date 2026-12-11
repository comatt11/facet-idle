/**
 * Inline SVG gem. Flat low-poly facets (no gradients, no filters, no defs), so
 * hundreds can sit on a mid-range Android screen without a paint cost spike.
 * Rarity glow and borders live on the card (CSS), not in the SVG.
 */
import type { Cut, ElementalFamily, Rarity } from '@facet/content';
import { cutGeometry, toPoints } from './cuts';
import { ElementLayer } from './element';

export interface GemProps {
  cut: Cut;
  /** [primary, secondary]. Secondary is the table and highlight tint. */
  colors: readonly [string, string];
  rarity?: Rarity | undefined;
  /** Pixel size (square). Omit to let CSS size the SVG. */
  size?: number | undefined;
  /** Unowned look: dark flat shape, no facets. */
  silhouette?: boolean | undefined;
  /** Radiant (Workshop): facets cycle through an iridescent palette, white rim. */
  radiant?: boolean | undefined;
  /**
   * Elemental Realms: the element the gem is made of (flame, water, frost, leaf,
   * sand, metal). Pass gemElement(gem). Omit for surface gems and relics.
   */
  element?: ElementalFamily | undefined;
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

export function Gem({
  cut,
  colors,
  rarity,
  size,
  silhouette,
  radiant,
  element,
  class: cls,
}: GemProps) {
  const g = cutGeometry(cut);
  const [primary, secondary] = colors;
  const outline = toPoints(g.outline);
  const common = {
    viewBox: '0 0 100 100',
    class: `gem gem--${cut}${radiant && !silhouette ? ' gem--radiant' : ''}${element && !silhouette ? ` gem--${element}` : ''}${cls ? ` ${cls}` : ''}`,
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
  const [ax, ay] = g.apex;
  return (
    <svg {...common}>
      <polygon points={outline} fill={primary} />
      {g.facets.map((f, i) =>
        f.shade >= 0 ? (
          // Lit faces take the secondary (candy highlight) colour.
          <polygon
            key={i}
            points={toPoints(f.points)}
            fill={secondary}
            fill-opacity={(0.25 + f.shade * 0.75).toFixed(2)}
            stroke="#000"
            stroke-opacity="0.18"
            stroke-width="0.6"
            stroke-linejoin="round"
          />
        ) : (
          <polygon
            key={i}
            points={toPoints(f.points)}
            fill="#000"
            fill-opacity={(-f.shade * 0.6).toFixed(2)}
            stroke="#fff"
            stroke-opacity="0.12"
            stroke-width="0.6"
            stroke-linejoin="round"
          />
        ),
      )}
      {/* Facet edges: thin light seams keep the low-poly read at 64 px. */}
      <polygon
        points={toPoints(g.table)}
        fill="none"
        stroke="#fff"
        stroke-opacity="0.35"
        stroke-width="0.8"
        stroke-linejoin="round"
      />
      {element && <ElementLayer element={element} geom={g} />}
      {/* Specular glint on the lit side of the peak. */}
      <polygon
        points={`${ax.toFixed(1)},${ay.toFixed(1)} ${(ax - 13).toFixed(1)},${(ay - 4).toFixed(1)} ${(ax - 7).toFixed(1)},${(ay - 12).toFixed(1)}`}
        fill="#fff"
        fill-opacity="0.85"
      />
      {radiant && (
        // Iridescent overlay: each facet steps through the Radiant palette on its
        // own phase (CSS), so the gem shimmers without filters or per-frame repaints.
        <g class="gem__radiant">
          {g.facets.map((f, i) => (
            <polygon
              key={i}
              points={toPoints(f.points)}
              style={{ animationDelay: `${-((i * 7) % 12) * 0.5}s` }}
            />
          ))}
        </g>
      )}
      {/* Chunky dark rim. */}
      <polygon
        points={outline}
        fill="none"
        stroke={radiant ? '#fff' : '#000'}
        stroke-opacity={radiant ? '0.85' : '0.55'}
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      {sparkles > 0 && (
        <g fill="#fff" class="gem__sparkles">
          {SPARKLE_SPOTS.slice(0, sparkles).map(([sx, sy, s], i) => (
            <path
              key={i}
              d={SPARKLE}
              transform={`translate(${sx} ${sy}) scale(${s})`}
              style={{ animationDelay: `${i * 0.45}s` }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Sparkle positions in the 100x100 box: x, y, scale. */
const SPARKLE_SPOTS: readonly (readonly [number, number, number])[] = [
  [26, 24, 1.1],
  [74, 70, 0.8],
  [70, 26, 0.6],
  [30, 74, 0.55],
];
