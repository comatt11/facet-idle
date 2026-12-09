/**
 * Placeholder gem silhouette per cut. WP7 replaces the SVG with the chunky
 * low-poly renderer; keep the props (gem, size) and the .gem-spin wrapper so the
 * reveal's spin-in and idle spin keep working after the swap.
 */
import type { Cut, GemDef } from '@facet/content';

const SHAPES: Record<Cut, string> = {
  round: 'M50 5 L85 25 L95 55 L75 90 L25 90 L5 55 L15 25 Z',
  oval: 'M50 5 L78 18 L92 50 L78 82 L50 95 L22 82 L8 50 L22 18 Z',
  pear: 'M50 5 L80 40 L88 65 L70 92 L30 92 L12 65 L20 40 Z',
  marquise: 'M50 5 L82 30 L92 50 L82 70 L50 95 L18 70 L8 50 L18 30 Z',
  emerald: 'M30 8 L70 8 L92 30 L92 70 L70 92 L30 92 L8 70 L8 30 Z',
  cushion: 'M35 6 L65 6 L94 35 L94 65 L65 94 L35 94 L6 65 L6 35 Z',
  trillion: 'M50 6 L92 76 L80 92 L20 92 L8 76 Z',
  heart: 'M50 92 L10 48 L14 22 L32 10 L50 24 L68 10 L86 22 L90 48 Z',
};

export function GemGlyph({ gem, size = 72 }: { gem: GemDef; size?: number }) {
  const [a, b] = gem.colors;
  const id = `g-${gem.id}`;
  return (
    <span class="gem-spin">
      <svg
        class="gem"
        width={size}
        height={size}
        viewBox="0 0 100 100"
        aria-hidden="true"
        style={{ '--gem-a': a, '--gem-b': b }}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color={b} />
            <stop offset="0.55" stop-color={a} />
            <stop offset="1" stop-color={b} stop-opacity="0.8" />
          </linearGradient>
        </defs>
        <path d={SHAPES[gem.cut]} fill={`url(#${id})`} stroke={b} stroke-width="2" />
        <path
          d={SHAPES[gem.cut]}
          fill="none"
          stroke="#fff"
          stroke-opacity="0.35"
          transform="translate(50 50) scale(0.55) translate(-50 -50)"
        />
        <path d="M50 10 L50 90 M10 50 L90 50" stroke="#fff" stroke-opacity="0.18" />
      </svg>
    </span>
  );
}
