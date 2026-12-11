/**
 * One mark per realm (flame, drop, flake, leaf, dunes, nut), and the Sigil
 * medallion built around it. Inline SVG, currentColor strokes and fills.
 */
import type { RealmId } from '@facet/content';
import { REALM_LOOK } from './look';

const GLYPHS: Readonly<Record<RealmId, preact.JSX.Element>> = {
  fire: (
    <path d="M12 2.5c.9 3.6 5.6 5.7 5.6 11.2a5.6 5.6 0 0 1-11.2 0c0-2.8 1.6-4.6 2.7-5.6 0 1.9.9 3 2 3.2-.9-2.9-.2-6 .9-8.8z" />
  ),
  water: <path d="M12 2.5C9.2 7 5.6 10.6 5.6 14.9a6.4 6.4 0 0 0 12.8 0c0-4.3-3.6-7.9-6.4-12.4z" />,
  ice: (
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5" />
      <path d="M9.6 4.2 12 6.4l2.4-2.2M9.6 19.8 12 17.6l2.4 2.2M4.4 10.6l3.1-1-.7-3.1M19.6 13.4l-3.1 1 .7 3.1M4.4 13.4l3.1 1-.7 3.1M19.6 10.6l-3.1-1 .7-3.1" />
    </g>
  ),
  nature: (
    <g>
      <path d="M4.5 19.5C4.5 9.8 10.5 4 20 4c0 9.6-5.8 15.5-15.5 15.5z" />
      <path
        d="M4.5 19.5 14 10"
        fill="none"
        stroke="var(--glyph-ink, #0006)"
        stroke-width="1.6"
        stroke-linecap="round"
      />
    </g>
  ),
  sand: (
    <path d="M2 16.5c2.6-3.8 6.2-3.8 9 0s6.6 3.8 11 0V21H2zM3.5 11.2c2-2.8 4.8-2.8 6.8 0 1.6 2.2 4 2.4 6-.2" />
  ),
  metal: (
    <path
      fill-rule="evenodd"
      d="M12 2.2 20.5 7v10L12 21.8 3.5 17V7zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"
    />
  ),
};

export function RealmGlyph({ realm, size = 24 }: { realm: RealmId; size?: number }) {
  return (
    <svg
      class={`realm-glyph realm-glyph--${realm}`}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      {GLYPHS[realm]}
    </svg>
  );
}

/** The Sigil: a hex medallion in the realm's colours with its glyph struck in. */
export function SigilMedallion({ realm, size = 160 }: { realm: RealmId; size?: number }) {
  const l = REALM_LOOK[realm];
  const id = `sigil-${realm}`;
  return (
    <svg
      class="sigil-medallion"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      data-realm={realm}
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color={l.light} />
          <stop offset="0.45" stop-color={l.body} />
          <stop offset="1" stop-color={l.deep} />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stop-color={l.deep} />
          <stop offset="0.5" stop-color={l.light} />
          <stop offset="1" stop-color={l.body} />
        </linearGradient>
      </defs>
      <polygon points="50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5" fill={`url(#${id}-rim)`} />
      <polygon points="50,12 83,31 83,69 50,88 17,69 17,31" fill={`url(#${id}-body)`} />
      {/* Facet lines: the medallion is a cut gem seen from above. */}
      <g stroke="#fff" stroke-opacity="0.28" stroke-width="1">
        <path d="M50 12v20M83 31 66 41M83 69 66 59M50 88V68M17 69l17-10M17 31l17 10" />
      </g>
      <polygon points="50,12 83,31 50,40 17,31" fill="#fff" fill-opacity="0.16" />
      <g
        transform="translate(26 26) scale(2)"
        fill="currentColor"
        style={{ color: l.light, '--glyph-ink': l.deep }}
      >
        <g opacity="0.45" transform="translate(0.6 0.8)" style={{ color: l.deep }}>
          {GLYPHS[realm]}
        </g>
        {GLYPHS[realm]}
      </g>
    </svg>
  );
}
