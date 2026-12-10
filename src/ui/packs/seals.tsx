/**
 * Pack Seal art: a wax seal with a foil shimmer, drawn over pack art in the
 * queue conveyor and on the pack being opened. Colour and glyph per seal; a
 * Family seal takes its family's colour.
 */
import type { Content, Family, SealId } from '@facet/content';

export interface SealStyle {
  name: string;
  glyph: string;
  /** Wax colour (CSS). Family seals override it with the family colour. */
  wax: string;
  /** Short effect line for tooltips and the queue. */
  short: string;
}

export const SEAL_STYLE: Readonly<Record<SealId, SealStyle>> = {
  heavy: { name: 'Heavy', glyph: '+2', wax: '#9a5a2c', short: '+2 gems' },
  gilded: { name: 'Gilded', glyph: '▲', wax: '#d9a520', short: 'one slot +1 rarity' },
  family: { name: 'Family', glyph: '◆', wax: '#7a6cff', short: 'one family' },
  twin: { name: 'Twin', glyph: '×2', wax: '#2fa7a0', short: 'opens twice' },
  prismatic: {
    name: 'Prismatic',
    glyph: '✦',
    wax: 'conic-gradient(from 0deg, #ff5ab3, #ffc145, #5ad37a, #4aa3ff, #b05cff, #ff5ab3)',
    short: 'best slot Legendary',
  },
};

const familyColors = new WeakMap<Content, Map<Family, string>>();

/** A family's signature colour: its first gem's body colour. */
export function familyColor(content: Content, family: Family): string {
  let map = familyColors.get(content);
  if (!map) {
    map = new Map();
    for (const g of content.gems)
      if (g.family !== null && !map.has(g.family)) map.set(g.family, g.colors[0]);
    familyColors.set(content, map);
  }
  return map.get(family) ?? SEAL_STYLE.family.wax;
}

export const familyName = (f: Family) => f.charAt(0).toUpperCase() + f.slice(1);

/** Player-facing description of a seal on a given pack. */
export function sealText(seal: SealId, family: Family | null, tier?: string): string {
  if (seal === 'family' && family) return `Family seal: every gem is ${familyName(family)}.`;
  if (seal === 'prismatic')
    return tier === 'brilliant' || tier === 'royal'
      ? 'Prismatic seal: the best gem is Legendary.'
      : 'Prismatic seal: the best gem is Epic.';
  const s = SEAL_STYLE[seal];
  return `${s.name} seal: ${s.short}.`;
}

export interface SealBadgeProps {
  seal: SealId;
  family?: Family | null;
  content: Content;
  /** Diameter in px. */
  size?: number;
  class?: string;
}

export function SealBadge({ seal, family = null, content, size = 22, class: cls }: SealBadgeProps) {
  const st = SEAL_STYLE[seal];
  const wax = seal === 'family' && family ? familyColor(content, family) : st.wax;
  const label = sealText(seal, family);
  return (
    <span
      class={`seal seal--${seal}${cls ? ` ${cls}` : ''}`}
      data-seal={seal}
      data-testid="seal-badge"
      title={label}
      role="img"
      aria-label={label}
      style={{ '--seal-size': `${size}px`, '--seal-wax': wax }}
    >
      <span class="seal__wax" aria-hidden="true" />
      <span class="seal__glyph" aria-hidden="true">
        {st.glyph}
      </span>
      <span class="seal__foil" aria-hidden="true" />
    </span>
  );
}
