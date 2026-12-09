/**
 * Placeholder gem shape per cut. WP7's SVG generator replaces this; keep the
 * props (gem, silhouette, size) so the swap is one import.
 */
import type { Cut, GemDef } from '@facet/content';

const SHAPES: Record<Cut, string> = {
  round: '50,4 78,14 96,40 92,70 70,96 30,96 8,70 4,40 22,14',
  oval: '50,4 76,14 90,40 90,60 76,86 50,96 24,86 10,60 10,40 24,14',
  pear: '50,4 76,30 88,60 74,90 50,96 26,90 12,60 24,30',
  marquise: '50,4 82,30 94,50 82,70 50,96 18,70 6,50 18,30',
  emerald: '30,6 70,6 94,30 94,70 70,94 30,94 6,70 6,30',
  cushion: '26,6 74,6 94,26 94,74 74,94 26,94 6,74 6,26',
  trillion: '50,6 94,84 70,96 30,96 6,84',
  heart: '50,96 10,50 10,30 24,12 40,12 50,24 60,12 76,12 90,30 90,50',
};

export function GemGlyph({
  gem,
  silhouette = false,
  size = 40,
}: {
  gem: GemDef;
  silhouette?: boolean;
  size?: number;
}) {
  const gradId = `gem-grad-${gem.id}`;
  return (
    <svg
      class={`gem-glyph${silhouette ? ' gem-glyph--silhouette' : ''}`}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      {!silhouette && (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color={gem.colors[1]} />
            <stop offset="1" stop-color={gem.colors[0]} />
          </linearGradient>
        </defs>
      )}
      <polygon
        points={SHAPES[gem.cut]}
        fill={silhouette ? 'var(--silhouette-fill)' : `url(#${gradId})`}
        stroke={silhouette ? 'var(--silhouette-stroke)' : gem.colors[1]}
        stroke-width={silhouette ? 3 : 2}
        stroke-dasharray={silhouette ? '6 5' : undefined}
        stroke-linejoin="round"
      />
      {!silhouette && <polygon points="50,18 66,50 50,82 34,50" fill="#fff" opacity="0.28" />}
    </svg>
  );
}
