/**
 * Pack illustrations, one per tier. Foil-envelope silhouette with a crimped
 * top, tier colouring and a tier emblem gem in the centre. Gradients use
 * useId so several packs can share a page. Five instances at most on screen,
 * so one gradient each is fine.
 */
import { useId } from 'preact/hooks';
import type { PackTier } from '@facet/content';
import { Gem } from './Gem';

export interface PackProps {
  tier: PackTier;
  /** Pixel width. Height is width * 4/3. Omit to let CSS size it. */
  width?: number | undefined;
  class?: string | undefined;
}

interface TierArt {
  base: string;
  dark: string;
  light: string;
  gem: readonly [string, string];
  emblem: 'round' | 'oval' | 'cushion' | 'pear' | 'marquise';
}

const TIER_ART: Readonly<Record<PackTier, TierArt>> = {
  rough: {
    base: '#8a7d68',
    dark: '#4e4538',
    light: '#b3a58d',
    gem: ['#a8916a', '#f0dcb0'],
    emblem: 'cushion',
  },
  polished: {
    base: '#5f98b8',
    dark: '#2d5673',
    light: '#a9d6ea',
    gem: ['#1f9be0', '#8fe3ff'],
    emblem: 'oval',
  },
  brilliant: {
    base: '#6a74e8',
    dark: '#313a8c',
    light: '#b6bcff',
    gem: ['#4a52ff', '#b3b8ff'],
    emblem: 'round',
  },
  royal: {
    base: '#d9a63d',
    dark: '#7a5612',
    light: '#ffe49a',
    gem: ['#f0a800', '#fff08a'],
    emblem: 'pear',
  },
  relic: {
    base: '#c84f9b',
    dark: '#4e1540',
    light: '#ff9ad8',
    gem: ['#ff1f9a', '#ffb3e0'],
    emblem: 'marquise',
  },
  // Elemental Realms: E0 placeholder; E4 draws per-realm Elemental pack art.
  elemental: {
    base: '#3fa38f',
    dark: '#14463d',
    light: '#9fead8',
    gem: ['#20c9a6', '#c8fff1'],
    emblem: 'round',
  },
};

/** Crimped top edge: zigzag along y=12 between x=10 and x=110. */
function crimp(y: number, depth: number): string {
  const teeth = 10;
  const w = 100 / teeth;
  let d = `M10,${y + depth}`;
  for (let i = 0; i < teeth; i++) {
    d += ` L${(10 + w * i + w / 2).toFixed(1)},${y} L${(10 + w * (i + 1)).toFixed(1)},${y + depth}`;
  }
  return d;
}

export function Pack({ tier, width, class: cls }: PackProps) {
  const id = useId();
  const a = TIER_ART[tier];
  const gid = `pk-${id}`;
  const body = `${crimp(10, 6)} L110,150 L10,150 Z`;
  return (
    <svg
      viewBox="0 0 120 160"
      width={width}
      height={width !== undefined ? (width * 4) / 3 : undefined}
      class={`pack pack--${tier}${cls ? ` ${cls}` : ''}`}
      data-tier={tier}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color={a.light} />
          <stop offset="0.35" stop-color={a.base} />
          <stop offset="0.75" stop-color={a.dark} />
          <stop offset="1" stop-color={a.base} />
        </linearGradient>
      </defs>
      <path d={body} fill={`url(#${gid})`} />
      {/* Sheen stripe */}
      <path d="M22,150 L62,16 L78,16 L38,150 Z" fill="#fff" fill-opacity="0.12" />
      {/* Crimp seams top and bottom */}
      <path d={crimp(10, 6)} fill="none" stroke={a.dark} stroke-width="1.2" />
      <rect x="10" y="140" width="100" height="10" fill={a.dark} fill-opacity="0.45" />
      <TierDecor tier={tier} art={a} />
      {/* Emblem window */}
      <circle cx="60" cy="78" r="30" fill="#000" fill-opacity="0.32" />
      <circle
        cx="60"
        cy="78"
        r="30"
        fill="none"
        stroke={a.light}
        stroke-opacity="0.7"
        stroke-width="1.5"
      />
      <g transform="translate(36 54) scale(0.48)">
        <Gem
          cut={a.emblem}
          colors={a.gem}
          rarity={tier === 'relic' ? 'mythic' : undefined}
          size={100}
          class="pack__emblem"
        />
      </g>
      {/* Edge */}
      <path
        d={body}
        fill="none"
        stroke="#000"
        stroke-opacity="0.45"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function TierDecor({ tier, art }: { tier: PackTier; art: TierArt }) {
  switch (tier) {
    case 'rough':
      // Twine and a scuffed patch.
      return (
        <g>
          <path
            d="M10,34 L110,34 M10,38 L110,38"
            stroke={art.dark}
            stroke-width="1.2"
            stroke-opacity="0.8"
          />
          <path
            d="M18,120 l8,-6 l10,8 l6,-4"
            stroke={art.dark}
            stroke-width="1.5"
            fill="none"
            stroke-opacity="0.6"
          />
          <path
            d="M84,122 l10,4 l-4,8"
            stroke={art.dark}
            stroke-width="1.5"
            fill="none"
            stroke-opacity="0.6"
          />
        </g>
      );
    case 'polished':
      return (
        <g stroke={art.light} stroke-opacity="0.65" fill="none" stroke-width="1.5">
          <path d="M16,24 L104,24" />
          <path d="M16,136 L104,136" />
          <path d="M24,120 q36,12 72,0" />
        </g>
      );
    case 'brilliant':
      return (
        <g fill={art.light}>
          <Spark x={24} y={30} s={1.2} />
          <Spark x={96} y={40} s={0.9} />
          <Spark x={22} y={122} s={0.8} />
          <Spark x={98} y={128} s={1.1} />
          <path
            d="M14,20 L106,20 M14,142 L106,142"
            stroke={art.light}
            stroke-opacity="0.6"
            stroke-width="1.2"
          />
        </g>
      );
    case 'royal':
      return (
        <g>
          <rect
            x="16"
            y="22"
            width="88"
            height="118"
            fill="none"
            stroke={art.light}
            stroke-width="2"
            rx="4"
          />
          <rect
            x="20"
            y="26"
            width="80"
            height="110"
            fill="none"
            stroke={art.dark}
            stroke-width="1"
            rx="3"
          />
          {/* Crown */}
          <path
            d="M44,34 L50,24 L56,32 L60,20 L64,32 L70,24 L76,34 Z"
            fill={art.light}
            stroke={art.dark}
            stroke-width="1"
          />
          <path d="M44,34 L76,34 L76,38 L44,38 Z" fill={art.dark} />
          <path d="M40,124 L80,124 M44,129 L76,129" stroke={art.light} stroke-width="1.5" />
        </g>
      );
    case 'relic':
      return (
        <g>
          <rect
            x="14"
            y="20"
            width="92"
            height="124"
            fill="none"
            stroke={art.light}
            stroke-opacity="0.5"
            stroke-width="1"
            rx="2"
            stroke-dasharray="4 3"
          />
          {/* Keyhole */}
          <circle cx="60" cy="30" r="6" fill={art.dark} />
          <path d="M57,33 L54,44 L66,44 L63,33 Z" fill={art.dark} />
          <circle cx="60" cy="30" r="6" fill="none" stroke={art.light} stroke-width="1" />
          {/* Runes */}
          <g
            stroke={art.light}
            stroke-opacity="0.8"
            stroke-width="1.5"
            fill="none"
            transform="translate(0 12)"
          >
            <path d="M22,118 l6,-10 l6,10 M25,114 h6" />
            <path d="M44,108 v12 M40,114 h8" />
            <path d="M66,108 l8,12 M74,108 l-8,12" />
            <path d="M90,108 v12 l6,-6 l-6,-6" />
          </g>
        </g>
      );
  }
}

function Spark({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <path
      d="M0,-5 L1.2,-1.2 L5,0 L1.2,1.2 L0,5 L-1.2,1.2 L-5,0 L-1.2,-1.2 Z"
      transform={`translate(${x} ${y}) scale(${s})`}
    />
  );
}

export const PACK_TIER_COLORS: Readonly<Record<PackTier, readonly [string, string]>> = {
  rough: [TIER_ART.rough.base, TIER_ART.rough.light],
  polished: [TIER_ART.polished.base, TIER_ART.polished.light],
  brilliant: [TIER_ART.brilliant.base, TIER_ART.brilliant.light],
  royal: [TIER_ART.royal.base, TIER_ART.royal.light],
  relic: [TIER_ART.relic.base, TIER_ART.relic.light],
  elemental: [TIER_ART.elemental.base, TIER_ART.elemental.light],
};
