/**
 * Pack illustrations, one per tier. Foil-envelope silhouette with a crimped
 * top, tier colouring and a tier emblem gem in the centre. Gradients use
 * useId so several packs can share a page. Five instances at most on screen,
 * so one gradient each is fine.
 */
import { useId } from 'preact/hooks';
import type { Cut, ElementalFamily, PackTier, RealmId } from '@facet/content';
import { REALM_FAMILY } from '@facet/content';
import { Gem } from './Gem';

export interface PackProps {
  tier: PackTier;
  /** Pixel width. Height is width * 4/3. Omit to let CSS size it. */
  width?: number | undefined;
  /**
   * Elemental tier only: the realm whose pack this is (the attuned realm). Each
   * realm has its own colours, motif and emblem on the shared Elemental frame.
   * Omit for the neutral Elemental pack (all six elements).
   */
  realm?: RealmId | undefined;
  class?: string | undefined;
}

interface TierArt {
  base: string;
  dark: string;
  light: string;
  gem: readonly [string, string];
  emblem: Cut;
  element?: ElementalFamily;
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
  // Elemental Realms: the neutral Elemental pack. REALM_PACK_ART holds each realm's.
  elemental: {
    base: '#3fa38f',
    dark: '#14463d',
    light: '#9fead8',
    gem: ['#20c9a6', '#c8fff1'],
    emblem: 'cushion',
  },
};

/** Elemental pack art per realm (E4): one shared frame, realm colours, motif and emblem. */
export const REALM_PACK_ART: Readonly<Record<RealmId, TierArt>> = {
  fire: {
    base: '#e2461b',
    dark: '#5c1004',
    light: '#ffc36b',
    gem: ['#ff4a12', '#ffe08a'],
    emblem: 'spire',
  },
  water: {
    base: '#1f7fd6',
    dark: '#0a2c5c',
    light: '#8fe3ff',
    gem: ['#1592ff', '#a8f0ff'],
    emblem: 'droplet',
  },
  ice: {
    base: '#7fc8e6',
    dark: '#24577a',
    light: '#f0fbff',
    gem: ['#8fdcf5', '#f4feff'],
    emblem: 'spire',
  },
  nature: {
    base: '#3c9c3a',
    dark: '#123d12',
    light: '#e8d860',
    gem: ['#2fa83a', '#f5dc4a'],
    emblem: 'pear',
  },
  sand: {
    base: '#cf9a52',
    dark: '#5e3a12',
    light: '#ffe3a8',
    gem: ['#d9a24e', '#ffd98a'],
    emblem: 'cushion',
  },
  metal: {
    base: '#8b97a6',
    dark: '#2c333d',
    light: '#ffd27a',
    gem: ['#a3afbd', '#f2c46e'],
    emblem: 'ingot',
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

export function Pack({ tier, width, realm, class: cls }: PackProps) {
  const id = useId();
  const r = tier === 'elemental' && realm ? realm : undefined;
  const a = r ? { ...REALM_PACK_ART[r], element: REALM_FAMILY[r] } : TIER_ART[tier];
  const gid = `pk-${id}`;
  const body = `${crimp(10, 6)} L110,150 L10,150 Z`;
  return (
    <svg
      viewBox="0 0 120 160"
      width={width}
      height={width !== undefined ? (width * 4) / 3 : undefined}
      class={`pack pack--${tier}${r ? ` pack--${r}` : ''}${cls ? ` ${cls}` : ''}`}
      data-tier={tier}
      data-realm={r}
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
      {tier === 'elemental' ? (
        <ElementalDecor realm={r} art={a} />
      ) : (
        <TierDecor tier={tier} art={a} />
      )}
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
          rarity={tier === 'relic' || tier === 'elemental' ? 'mythic' : undefined}
          element={a.element}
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

/**
 * The shared Elemental frame: a cut-corner border with six element pips, plus
 * the realm's motif top and bottom. Neutral (no realm): all six pips lit.
 */
function ElementalDecor({ realm, art }: { realm: RealmId | undefined; art: TierArt }) {
  return (
    <g>
      <path
        d="M22,20 L98,20 L106,28 L106,134 L98,142 L22,142 L14,134 L14,28 Z"
        fill="none"
        stroke={art.light}
        stroke-width="1.8"
        stroke-opacity="0.85"
      />
      <path
        d="M24,24 L96,24 L102,30 L102,132 L96,138 L24,138 L18,132 L18,30 Z"
        fill="none"
        stroke={art.dark}
        stroke-width="1"
        stroke-opacity="0.8"
      />
      {PIP_X.map((x, i) => (
        <path
          key={i}
          d={`M${x},113 l3,4 l-3,4 l-3,-4 Z`}
          fill={realm ? (REALMS_ORDER[i] === realm ? art.light : art.dark) : PIP_COLORS[i]}
          stroke={art.dark}
          stroke-width="0.6"
        />
      ))}
      {realm ? <RealmMotif realm={realm} art={art} /> : <NeutralMotif art={art} />}
    </g>
  );
}

const REALMS_ORDER: readonly RealmId[] = ['fire', 'water', 'ice', 'nature', 'sand', 'metal'];
const PIP_X = [40, 48, 56, 64, 72, 80];
const PIP_COLORS = ['#ff6a2a', '#3aa8ff', '#c8f4ff', '#59d05a', '#e8b25e', '#c8d0da'];

function NeutralMotif({ art }: { art: TierArt }) {
  return (
    <g fill={art.light}>
      <Spark x={60} y={34} s={1.1} />
      <Spark x={30} y={38} s={0.6} />
      <Spark x={90} y={38} s={0.6} />
      <path d="M36,128 L84,128" stroke={art.light} stroke-width="1.2" stroke-opacity="0.7" />
    </g>
  );
}

function RealmMotif({ realm, art }: { realm: RealmId; art: TierArt }) {
  switch (realm) {
    case 'fire':
      // A row of flame tongues along the foot, sparks above.
      return (
        <g>
          <path
            d="M18,134 C22,126 24,122 26,116 C28,124 32,124 34,118 C36,124 40,126 42,120 C44,126 48,126 50,116 C52,124 56,126 58,120 C60,126 64,126 66,114 C68,124 72,126 74,120 C76,126 80,124 82,118 C84,124 88,124 90,116 C92,122 96,126 102,134 Z"
            fill={art.light}
            fill-opacity="0.55"
          />
          <g fill={art.light}>
            <circle cx="30" cy="36" r="1.6" />
            <circle cx="88" cy="32" r="1.2" />
            <circle cx="78" cy="42" r="1" />
            <circle cx="40" cy="44" r="1" />
          </g>
        </g>
      );
    case 'water':
      return (
        <g fill="none" stroke={art.light} stroke-linecap="round">
          <path
            d="M22,36 q8,-6 16,0 t16,0 t16,0 t16,0 t12,0"
            stroke-width="1.6"
            stroke-opacity="0.8"
          />
          <path
            d="M22,128 q8,-6 16,0 t16,0 t16,0 t16,0 t12,0"
            stroke-width="1.6"
            stroke-opacity="0.8"
          />
          <path d="M28,133 q8,-5 16,0 t16,0 t16,0 t16,0" stroke-width="1.1" stroke-opacity="0.5" />
          <circle cx="92" cy="44" r="2.4" stroke-width="1" />
          <circle cx="28" cy="46" r="1.6" stroke-width="1" />
        </g>
      );
    case 'ice':
      return (
        <g>
          {/* Icicles hanging from the top frame. */}
          <path
            d="M24,24 L28,38 L32,24 L36,32 L40,24 L44,42 L48,24 L72,24 L76,34 L80,24 L84,44 L88,24 L92,32 L96,24 Z"
            fill={art.light}
            fill-opacity="0.85"
          />
          <Flake x={30} y={128} s={5} color={art.light} />
          <Flake x={90} y={128} s={5} color={art.light} />
        </g>
      );
    case 'nature':
      return (
        <g>
          <path
            d="M18,132 C36,120 50,136 64,126 C76,118 90,128 102,120"
            fill="none"
            stroke={art.light}
            stroke-width="1.6"
          />
          {[
            [30, 125, -30],
            [50, 130, 20],
            [72, 122, -20],
            [92, 123, 30],
          ].map(([x, y, rot], i) => (
            <path
              key={i}
              d="M0,0 C4,-6 10,-6 12,0 C10,6 4,6 0,0 Z"
              transform={`translate(${x} ${y}) rotate(${rot})`}
              fill={art.light}
              fill-opacity="0.85"
            />
          ))}
          <path
            d="M30,32 C40,26 50,38 60,32 C70,26 80,38 90,32"
            fill="none"
            stroke={art.light}
            stroke-width="1.2"
            stroke-opacity="0.6"
          />
        </g>
      );
    case 'sand':
      return (
        <g>
          <path
            d="M18,134 C34,120 50,122 66,130 C80,124 92,122 102,126 L102,134 Z"
            fill={art.light}
            fill-opacity="0.5"
          />
          <path
            d="M18,134 C40,126 60,128 102,132"
            fill="none"
            stroke={art.dark}
            stroke-width="0.8"
            stroke-opacity="0.6"
          />
          <g fill={art.light} fill-opacity="0.75">
            <circle cx="28" cy="34" r="1" />
            <circle cx="36" cy="40" r="0.8" />
            <circle cx="84" cy="32" r="1" />
            <circle cx="92" cy="40" r="0.8" />
            <circle cx="62" cy="30" r="0.8" />
          </g>
          <path
            d="M34,44 q6,-3 12,0 t12,0 M62,44 q6,-3 12,0 t12,0"
            fill="none"
            stroke={art.light}
            stroke-width="1"
            stroke-opacity="0.6"
          />
        </g>
      );
    case 'metal':
      return (
        <g>
          <rect x="18" y="30" width="84" height="6" fill={art.dark} fill-opacity="0.55" />
          <rect x="18" y="31.5" width="84" height="1.4" fill={art.light} fill-opacity="0.8" />
          <rect x="18" y="124" width="84" height="6" fill={art.dark} fill-opacity="0.55" />
          <rect x="18" y="125.5" width="84" height="1.4" fill="#d9804a" fill-opacity="0.9" />
          {[24, 96].flatMap((x) =>
            [26, 136].map((y) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r="2"
                fill={art.light}
                stroke={art.dark}
                stroke-width="0.8"
              />
            )),
          )}
        </g>
      );
  }
}

function Flake({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} stroke-width="1.1" stroke-linecap="round">
      {[0, 60, 120].map((d) => (
        <path key={d} d={`M0,${-s} L0,${s}`} transform={`rotate(${d})`} />
      ))}
    </g>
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
