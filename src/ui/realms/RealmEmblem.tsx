/**
 * One small SVG emblem per realm (flame, drop, snowflake, leaf, dunes, nut).
 * Colour comes from the realm's CSS custom property (--realm), set by [data-realm].
 */
import type { JSX } from 'preact';
import type { RealmId } from '@facet/content';

const SHAPES: Record<RealmId, JSX.Element> = {
  fire: <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3 0-3-1-5 1-8z" />,
  water: <path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13z" />,
  ice: (
    <path
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"
    />
  ),
  nature: (
    <>
      <path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15z" />
      <path d="M5 19l9-9" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.6" />
    </>
  ),
  sand: (
    <>
      <circle cx="16" cy="7" r="3" />
      <path d="M2 18c4-5 8-5 10-2s6 3 10-2v7H2z" />
    </>
  ),
  metal: (
    <>
      <path d="M12 2l8.7 5v10L12 22l-8.7-5V7z" />
      <circle cx="12" cy="12" r="3.6" fill="rgba(0,0,0,.4)" />
    </>
  ),
};

export function RealmEmblem({ realm, size = 24 }: { realm: RealmId; size?: number }) {
  return (
    <svg
      class="realm-emblem"
      data-realm={realm}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      {SHAPES[realm]}
    </svg>
  );
}
